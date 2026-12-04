"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import type { VaultImage } from "./storage";
import { vaultUploadLimitLabel, vaultUploadMaxBytes } from "./upload-limit";
import styles from "./gallery.module.css";

const mutationHeaders = { "X-Image-Vault": "1" };

async function requestChange(url: string, method: string, body?: File) {
  const response = await fetch(url, { method, headers: mutationHeaders, body });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error || `Request failed (HTTP ${response.status}).`);
  }
}

export function VaultUpload({ page }: { page: number }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState("");
  const [failures, setFailures] = useState<string[]>([]);

  async function upload(files: File[]) {
    if (!files.length) return;
    setFailures([]);
    if (files.reduce((total, file) => total + file.size, 0) > vaultUploadMaxBytes) {
      setProgress(`The selected images exceed the ${vaultUploadLimitLabel} bulk upload limit. Choose a smaller batch.`);
      return;
    }
    setUploading(true);
    const errors: string[] = [];

    for (const [index, file] of files.entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}…`);
      try {
        await requestChange(`/api/image-vault/upload?name=${encodeURIComponent(file.name)}`, "POST", file);
      } catch (error) {
        errors.push(`${file.name} — ${error instanceof Error ? error.message : "Upload failed."}`);
      }
    }
    const saved = files.length - errors.length;
    setProgress(`${saved} of ${files.length} ${files.length === 1 ? "image" : "images"} uploaded.`);
    setFailures(errors);
    setUploading(false);
    if (saved && page > 1) router.replace("/image-vault");
    else if (saved) router.refresh();
  }

  return <>
    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
      multiple hidden ref={input} onChange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        void upload(files);
      }} />
    <button type="button" className={`${styles.button} ${styles.primary}`}
      title={`Up to ${vaultUploadLimitLabel} per batch`} disabled={uploading} onClick={() => input.current?.click()}>
      <ButtonIcon kind="upload" style={{ marginInlineStart: 0 }} />Upload Images
    </button>
    <div className={styles.uploadStatus} hidden={!progress && !failures.length}>
      <div role="status">{progress}</div>
      {failures.length > 0 && <ul aria-label="Upload errors">{failures.map((failure, index) =>
        <li key={index}>{failure}</li>)}</ul>}
    </div>
  </>;
}

export function VaultCard({ image, canDelete }: { image: VaultImage; canDelete: boolean }) {
  const router = useRouter();
  const url = `/api/image-vault/${image.id}`;
  const [used, setUsed] = useState(image.used);
  const [pending, setPending] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState("");

  async function updateUsed(next: boolean) {
    setPending(true);
    setError("");
    setUsed(next);
    try {
      await requestChange(`${url}?used=${next}`, "PATCH");
      router.refresh();
    } catch (error) {
      setUsed(!next);
      setError(error instanceof Error ? error.message : "Unable to update used status.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${image.name} from Image Vault?`)) return;
    setPending(true);
    setError("");
    try {
      await requestChange(url, "DELETE");
      setDeleted(true);
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to delete the image.");
      setPending(false);
    }
  }

  if (deleted) return null;
  return <article className={styles.card}>
    <div className={styles.thumbnail}>
      <Image src={`${url}?preview=1`} alt={image.name} width={480} height={480} unoptimized
        className={used ? styles.usedImage : undefined} />
      <label className={styles.usedToggle}>
        <input type="checkbox" checked={used} disabled={pending} aria-label={`Mark ${image.name} as used`}
          onChange={(event) => void updateUsed(event.currentTarget.checked)} />
        Used
      </label>
    </div>
    <div className={styles.details}>
      <div className={styles.filename} title={image.name}>{image.name}</div>
      <div className={styles.actions}>
        <a href={url} download className={styles.button} aria-label={`Download ${image.name}`}>
          <ButtonIcon kind="download" style={{ marginInlineStart: 0 }} />Download
        </a>
        {canDelete && <button type="button" className={`${styles.button} ${styles.delete}`} disabled={pending}
          aria-label={`Delete ${image.name}`} onClick={() => void remove()}>
          <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />Delete
        </button>}
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  </article>;
}
