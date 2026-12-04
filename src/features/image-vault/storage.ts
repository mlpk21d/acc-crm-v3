import "server-only";

import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { access, mkdir, mkdtemp, open, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import sharp from "sharp";
import { getDbPool } from "@/lib/db";
import { vaultUploadMaxBytes } from "./upload-limit";
import { centerCrop, validCrop, type Crop, type CropInfo } from "./crop-model";
import type { PoolClient } from "pg";

const imageIdPattern = /^\d{13}-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const pageSize = 50;
const maxInputPixels = 100_000_000;
const maxFullEdge = 2400;
const sourceExtensions = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
  avif: "avif",
} as const;

type ImageMetadata = { name: string; mime: string };
export type VaultImage = ImageMetadata & { id: string; used: boolean };

export class InvalidVaultImage extends Error {}
export class VaultUploadTooLarge extends Error {}

function root() {
  const configured = process.env.IMAGE_VAULT_DIR;
  if (configured) {
    if (!isAbsolute(configured)) throw new Error("IMAGE_VAULT_DIR must be absolute.");
    return configured;
  }
  // Standalone releases start in <site>/releases/<release>. Use a sibling of releases.
  const cwd = process.cwd();
  return process.env.NODE_ENV === "production" && dirname(cwd).endsWith("/releases")
    ? resolve(cwd, "../../shared/image-vault")
    : resolve(cwd, ".data/image-vault");
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException)?.code === "ENOENT";
}

export function isVaultImageId(id: string): boolean {
  return imageIdPattern.test(id);
}

async function readImageMetadata(directory: string): Promise<ImageMetadata | null> {
  try {
    return JSON.parse(await readFile(join(directory, "metadata.json"), "utf8")) as ImageMetadata;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function readImage(directory: string, id: string): Promise<VaultImage | null> {
  try {
    const [metadata, files] = await Promise.all([
      readImageMetadata(directory),
      readdir(directory),
    ]);
    return metadata ? { ...metadata, id, used: files.includes("used") } : null;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function listVaultImages(value: string | null | undefined, matchingIds?: ReadonlySet<string>, unused?: boolean) {
  const directory = root();
  const ids = await readdir(directory).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  let sorted = ids.filter((id) => isVaultImageId(id) && (!matchingIds || matchingIds.has(id))).sort().reverse();
  if (unused) {
    const unusedIds: string[] = [];
    for (const id of sorted) {
      try {
        await access(join(directory, id, "used"));
      } catch (error) {
        if (!isMissing(error)) throw error;
        unusedIds.push(id);
      }
    }
    sorted = unusedIds;
  }
  const requested = Number(value);
  const lastPage = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Number.isSafeInteger(requested) ? Math.min(Math.max(requested, 1), lastPage) : 1;
  const start = (page - 1) * pageSize;
  const images = await Promise.all(sorted.slice(start, start + pageSize)
    .map((id) => readImage(join(directory, id), id)));
  return { images: images.filter((image) => image !== null), page, lastPage, total: sorted.length };
}

async function optimizeImage(source: string, fullImage: string) {
  const image = sharp(source, { limitInputPixels: maxInputPixels, failOn: "warning" }).autoOrient();
  try {
    const { format, compression } = await image.metadata();
    const key = format === "heif" && compression === "av1" ? "avif" : format;
    if (key !== "jpeg" && key !== "png" && key !== "webp" && key !== "gif" && key !== "avif") {
      throw new InvalidVaultImage("Choose a JPEG, PNG, WebP, GIF, or AVIF image.");
    }
    await image.clone().resize(maxFullEdge, maxFullEdge, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toFile(fullImage);
    const preview = await image.resize(480, 480, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
    return { sourceExtension: sourceExtensions[key], preview };
  } catch (error) {
    if (error instanceof InvalidVaultImage) throw error;
    throw new InvalidVaultImage("The image could not be read. Check the file and its dimensions (up to 100 megapixels).");
  }
}

async function* uploadChunks(body: NonNullable<Request["body"]>) {
  const reader = body.getReader();
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      bytes += value.byteLength;
      if (bytes > vaultUploadMaxBytes) throw new VaultUploadTooLarge();
      yield value;
    }
  } finally {
    // Leave the request stream open so Next.js can return a 413 response.
    reader.releaseLock();
  }
}

function filenameKey(name: string): string {
  return name.normalize("NFC").toLowerCase();
}

async function publishImage(directory: string, staging: string, id: string, name: string, signal: AbortSignal, crop: CropInfo | null) {
  const key = filenameKey(name);
  const client = await getDbPool().connect();
  let discardClient = false;
  try {
    await client.query("BEGIN");
    // Hold the name lock across the filesystem check and atomic publish, even across app workers.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('acc-crm:image-vault:filename'), hashtext($1))", [key]);
    signal.throwIfAborted();
    let duplicate = false;
    for (const entry of await readdir(directory)) {
      if (!isVaultImageId(entry)) continue;
      const existing = await readImageMetadata(join(directory, entry));
      if (existing && filenameKey(existing.name) === key) {
        duplicate = true;
        break;
      }
    }
    if (!duplicate) {
      signal.throwIfAborted();
      if (crop) await saveCropRecord(client, id, crop);
      await rename(staging, join(directory, id));
    }
    await client.query("COMMIT");
    return !duplicate;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}

export async function storeVaultImage(body: NonNullable<Request["body"]>, filename: string, signal: AbortSignal) {
  const directory = root();
  await mkdir(directory, { recursive: true, mode: 0o750 });
  const staging = await mkdtemp(join(directory, ".upload-"));
  const id = `${Date.now()}-${randomUUID()}`;
  try {
    const source = join(staging, ".incoming");
    const thumbnail = join(staging, "thumbnail.webp");
    await pipeline(uploadChunks(body), createWriteStream(source, { mode: 0o640 }), { signal });
    const { sourceExtension, preview } = await optimizeImage(source, join(staging, "full.jpg"));
    await rm(source);
    const stem = filename.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\.[^.]+$/, "").trim();
    const name = `${Array.from(stem || "image").slice(0, 160).join("")}.${sourceExtension}`;
    const metadata = { name, mime: "image/jpeg" };
    await writeFile(thumbnail, preview, { mode: 0o640 });
    await writeFile(join(staging, "metadata.json"), JSON.stringify(metadata), { mode: 0o640 });
    const full = join(staging, "full.jpg");
    const { width, height } = await cropDimensions(full);
    const selection = centerCrop(width, height);
    const crop = validCrop(selection, width, height) ? { width, height, crop: selection, version: randomUUID() } : null;
    if (crop) await writeCrop(full, join(staging, cropFilename(crop.version)), crop.crop);
    const published = await publishImage(directory, staging, id, name, signal, crop);
    return published ? { ...metadata, id, used: false } : null;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export async function openVaultImage(id: string, preview: boolean) {
  if (!isVaultImageId(id)) return null;
  const directory = join(root(), id);
  const image = await readImage(directory, id);
  if (!image) return null;
  try {
    const file = preview ? await open(join(directory, "thumbnail.webp"), "r")
      : await open(join(directory, "full.jpg"), "r").catch((error: unknown) => {
        if (isMissing(error)) return open(join(directory, "original"), "r");
        throw error;
      });
    try {
      const { size } = await file.stat();
      return { image, size, stream: Readable.toWeb(file.createReadStream()) as unknown as ReadableStream<Uint8Array> };
    } catch (error) {
      await file.close();
      throw error;
    }
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function setVaultImageUsed(id: string, used: boolean): Promise<boolean> {
  if (!isVaultImageId(id)) return false;
  const directory = join(root(), id);
  if (!await readImage(directory, id)) return false;
  try {
    const marker = join(directory, "used");
    if (used) await (await open(marker, "a", 0o640)).close();
    else await rm(marker, { force: true });
    return true;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

export async function deleteVaultImage(id: string): Promise<boolean> {
  if (!isVaultImageId(id)) return false;
  const directory = root();
  const trash = join(directory, `.delete-${id}`);
  try {
    await rename(join(directory, id), trash);
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
  await rm(trash, { recursive: true, force: true });
  return true;
}

export async function existingVaultIds(ids: string[]): Promise<string[]> {
  const entries = new Set(await readdir(root()).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  }));
  return [...new Set(ids)].filter((id) => isVaultImageId(id) && entries.has(id));
}

export async function prepareVaultJpeg(id: string) {
  if (!isVaultImageId(id)) throw new Error("Invalid image ID.");
  const directory = join(root(), id);
  // Legacy images may have an original in a different format or with EXIF metadata.
  const optimized = await open(join(directory, "full.jpg"), "r").catch((error: unknown) => {
    if (isMissing(error)) return null;
    throw error;
  });
  if (optimized) {
    await optimized.close();
    return;
  }
  const staging = join(directory, `.public-${randomUUID()}.jpg`);
  try {
    await sharp(join(directory, "original"), { limitInputPixels: maxInputPixels }).autoOrient()
      .resize(maxFullEdge, maxFullEdge, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toFile(staging);
    await rename(staging, join(directory, "public.jpg"));
  } finally {
    await rm(staging, { force: true });
  }
}

export async function openPublicVaultJpeg(id: string, head: boolean) {
  if (!isVaultImageId(id)) return null;
  const directory = join(root(), id);
  try {
    const file = await open(join(directory, "full.jpg"), "r").catch((error: unknown) => {
      if (isMissing(error)) return open(join(directory, "public.jpg"), "r");
      throw error;
    });
    try {
      const { size } = await file.stat();
      if (head) {
        await file.close();
        return { size, stream: null };
      }
      return { size, stream: Readable.toWeb(file.createReadStream()) as unknown as ReadableStream<Uint8Array> };
    } catch (error) {
      await file.close();
      throw error;
    }
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export class VaultCropConflict extends Error {}
export class InvalidVaultCrop extends Error {}
const cropFilename = (version: string) => `crop-4x5-${version}.jpg`;

async function cropSource(directory: string) {
  const full = join(directory, "full.jpg");
  try { await access(full); return full; }
  catch (error) { if (!isMissing(error)) throw error; }
  const legacy = join(directory, "crop-source.jpg");
  try { await access(legacy); return legacy; }
  catch (error) { if (!isMissing(error)) throw error; }
  const temp = join(directory, `.crop-source-${randomUUID()}.jpg`);
  try {
    await sharp(join(directory, "original"), { limitInputPixels: maxInputPixels }).autoOrient()
      .resize(maxFullEdge, maxFullEdge, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toFile(temp);
    await rename(temp, legacy);
    return legacy;
  } finally { await rm(temp, { force: true }); }
}
async function cropDimensions(source: string) {
  const { width, height } = await sharp(source).metadata();
  if (!width || !height) throw new InvalidVaultCrop("Invalid image dimensions.");
  return { width, height };
}
async function writeCrop(source: string, target: string, crop: Crop) {
  const units = Math.min(crop.units, 270);
  await sharp(source).extract({ left: crop.left, top: crop.top, width: 4 * crop.units, height: 5 * crop.units })
    .resize(4 * units, 5 * units).jpeg({ quality: 90, mozjpeg: true }).toFile(target);
}
async function saveCropRecord(client: PoolClient, id: string, info: CropInfo) {
  await client.query(`INSERT INTO public.image_vault_catalog (image_id, crop_left, crop_top, crop_units, crop_version)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT (image_id) DO UPDATE SET crop_left=EXCLUDED.crop_left,
    crop_top=EXCLUDED.crop_top,crop_units=EXCLUDED.crop_units,crop_version=EXCLUDED.crop_version`,
    [id, info.crop.left, info.crop.top, info.crop.units, info.version]);
}
export async function vaultCrop(id: string, action: "info" | "image" | "source" | "save" | "head", requested?: Crop & { version: string }) {
  if (!isVaultImageId(id)) return null;
  const directory = join(root(), id);
  const client = await getDbPool().connect();
  let discard = false;
  let committed = false;
  let opened: Awaited<ReturnType<typeof open>> | undefined;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('acc-crm:image-vault:crop'), hashtext($1))", [id]);
    const image = await readImage(directory, id);
    if (!image) { await client.query("COMMIT"); committed = true; return null; }
    const source = await cropSource(directory);
    const { width, height } = await cropDimensions(source);
    const { rows } = await client.query<{ left: number; top: number; units: number; version: string }>(
      'SELECT crop_left AS "left", crop_top AS "top", crop_units AS units, crop_version AS version FROM public.image_vault_catalog WHERE image_id=$1 AND crop_version IS NOT NULL', [id]);
    const prior = rows[0];
    let info: CropInfo = { width, height, crop: prior ? { left: prior.left, top: prior.top, units: prior.units } : centerCrop(width, height), version: prior?.version ?? randomUUID() };
    if (action === "save") {
      if (!requested || requested.version !== prior?.version) throw new VaultCropConflict("Crop changed. Reopen the editor and try again.");
      if (!validCrop(requested, width, height)) throw new InvalidVaultCrop("Crop must fit the image at a 4:5 ratio.");
      info = { width, height, crop: { left: requested.left, top: requested.top, units: requested.units }, version: randomUUID() };
    }
    if (!validCrop(info.crop, width, height)) throw new InvalidVaultCrop("Image is too small or crop is invalid.");
    const target = join(directory, cropFilename(info.version));
    let exists = false;
    try { await access(target); exists = true; } catch (error) { if (!isMissing(error)) throw error; }
    if (!exists) {
      const temp = join(directory, `.crop-${randomUUID()}.jpg`);
      try { await writeCrop(source, temp, info.crop); await rename(temp, target); }
      finally { await rm(temp, { force: true }); }
    }
    if (!prior || action === "save") await saveCropRecord(client, id, info);
    if (action === "image" || action === "source" || action === "head") opened = await open(action === "source" ? source : target, "r");
    const size = opened ? (await opened.stat()).size : 0;
    await client.query("COMMIT");
    committed = true;
    if (action === "save" && prior) await rm(join(directory, cropFilename(prior.version)), { force: true }).catch(console.error);
    if (action === "head" && opened) { await opened.close(); opened = undefined; }
    const stream = opened ? Readable.toWeb(opened.createReadStream()) as unknown as ReadableStream<Uint8Array> : null;
    opened = undefined;
    return { info, image, size, stream };
  } catch (error) {
    if (!committed) {
      try { await client.query("ROLLBACK"); } catch { discard = true; }
    }
    if (opened) await opened.close().catch(() => {});
    throw error;
  } finally { client.release(discard); }
}
