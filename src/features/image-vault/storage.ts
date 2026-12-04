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

async function publishImage(directory: string, staging: string, id: string, name: string, signal: AbortSignal) {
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
    const published = await publishImage(directory, staging, id, name, signal);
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
