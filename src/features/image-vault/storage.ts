import "server-only";

import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, open, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import sharp from "sharp";
import { vaultUploadMaxBytes } from "./upload-limit";

const imageIdPattern = /^\d{13}-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const pageSize = 24;
const maxInputPixels = 100_000_000;
const formats = {
  jpeg: { mime: "image/jpeg", extension: "jpg" },
  png: { mime: "image/png", extension: "png" },
  webp: { mime: "image/webp", extension: "webp" },
  gif: { mime: "image/gif", extension: "gif" },
  avif: { mime: "image/avif", extension: "avif" },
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

async function readImage(directory: string, id: string): Promise<VaultImage | null> {
  try {
    const [metadata, files] = await Promise.all([
      readFile(join(directory, "metadata.json"), "utf8"),
      readdir(directory),
    ]);
    return { ...(JSON.parse(metadata) as ImageMetadata), id, used: files.includes("used") };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function listVaultImages(value: string | null | undefined) {
  const directory = root();
  const ids = await readdir(directory).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  const sorted = ids.filter(isVaultImageId).sort().reverse();
  const requested = Number(value);
  const lastPage = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Number.isSafeInteger(requested) ? Math.min(Math.max(requested, 1), lastPage) : 1;
  const start = (page - 1) * pageSize;
  const images = await Promise.all(sorted.slice(start, start + pageSize)
    .map((id) => readImage(join(directory, id), id)));
  return { images: images.filter((image) => image !== null), page, lastPage, total: sorted.length };
}

async function createPreview(original: string) {
  const image = sharp(original, { limitInputPixels: maxInputPixels, failOn: "warning" });
  try {
    const { format, compression } = await image.metadata();
    const key = format === "heif" && compression === "av1" ? "avif" : format;
    if (key !== "jpeg" && key !== "png" && key !== "webp" && key !== "gif" && key !== "avif") {
      throw new InvalidVaultImage("Choose a JPEG, PNG, WebP, GIF, or AVIF image.");
    }
    // Keep the optimized preview in memory. Its output is bounded to a 480px square.
    const preview = await image.autoOrient().resize(480, 480, { fit: "cover" })
      .webp({ quality: 82 }).toBuffer();
    return { format: formats[key], preview };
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

export async function storeVaultImage(body: NonNullable<Request["body"]>, filename: string, signal: AbortSignal) {
  const directory = root();
  await mkdir(directory, { recursive: true, mode: 0o750 });
  const staging = await mkdtemp(join(directory, ".upload-"));
  const id = `${Date.now()}-${randomUUID()}`;
  try {
    const original = join(staging, "original");
    const thumbnail = join(staging, "thumbnail.webp");
    await pipeline(uploadChunks(body), createWriteStream(original, { mode: 0o640 }), { signal });
    const { format, preview } = await createPreview(original);
    const stem = filename.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\.[^.]+$/, "").trim();
    const name = `${Array.from(stem || "image").slice(0, 160).join("")}.${format.extension}`;
    const metadata = { name, mime: format.mime };
    await writeFile(thumbnail, preview, { mode: 0o640 });
    await writeFile(join(staging, "metadata.json"), JSON.stringify(metadata), { mode: 0o640 });
    signal.throwIfAborted();
    await rename(staging, join(directory, id));
    return { ...metadata, id, used: false };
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
    const file = await open(join(directory, preview ? "thumbnail.webp" : "original"), "r");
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
