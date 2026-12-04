"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import type { VaultImage } from "./storage";
import styles from "./gallery.module.css";
import { VaultImageViewer } from "./image-viewer";

const mutationHeaders = { "X-Image-Vault": "1" };

async function requestChange(url: string, method: string) {
  const response = await fetch(url, { method, headers: mutationHeaders });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error || `Request failed (HTTP ${response.status}).`);
  }
}

export function VaultGallery({ images, canDelete, page, lastPage }: {
  images: VaultImage[];
  canDelete: boolean;
  page: number;
  lastPage: number;
}) {
  const [selection, setSelection] = useState<{ images: VaultImage[]; index: number } | null>(null);

  return <>
    <div className={styles.grid}>
      {images.map((image, index) => <VaultCard key={`${image.id}:${image.used}`} image={image} canDelete={canDelete}
        onView={(used) => {
          const selectedImages = [...images];
          selectedImages[index] = { ...image, used };
          setSelection({ images: selectedImages, index });
        }} />)}
    </div>
    {selection && <VaultImageViewer initial={{ ...selection, page, lastPage }} onClose={() => setSelection(null)} />}
  </>;
}

function VaultCard({ image, canDelete, onView }: { image: VaultImage; canDelete: boolean; onView: (used: boolean) => void }) {
  const router = useRouter();
  const url = `/api/image-vault/${image.id}`;
  const [used, setUsed] = useState(image.used);
  const [pending, setPending] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteTitle = useId();
  const deleteDescription = useId();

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
    if (pending) return;
    setPending(true);
    setDeleteError("");
    try {
      await requestChange(url, "DELETE");
      deleteDialog.current?.close();
      setDeleted(true);
      router.refresh();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Unable to delete the image.");
    } finally {
      setPending(false);
    }
  }

  if (deleted) return null;
  return <article className={styles.card}>
    <div className={styles.thumbnail}>
      <button type="button" className={styles.thumbnailButton} aria-haspopup="dialog" aria-label={`View ${image.name}`}
        onClick={() => onView(used)}>
        <Image src={`${url}?preview=1`} alt={image.name} width={480} height={480} unoptimized
          className={used ? styles.usedImage : undefined} />
      </button>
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
          aria-label={`Delete ${image.name}`} aria-haspopup="dialog" onClick={() => {
            setDeleteError("");
            deleteDialog.current?.showModal();
          }}>
          <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />Delete
        </button>}
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
    {canDelete && <dialog ref={deleteDialog} className={styles.compactDialog}
      aria-labelledby={deleteTitle} aria-describedby={deleteDescription}
      onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <header className={styles.dialogHeader}><h2 id={deleteTitle}>Delete image?</h2></header>
      <div className={styles.dialogBody}>
        <p id={deleteDescription} className={styles.deleteMessage}>
          Permanently delete <strong>{image.name}</strong> from Image Vault?
        </p>
        {deleteError && <p className={styles.error} role="alert">{deleteError}</p>}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.button} disabled={pending} onClick={() => deleteDialog.current?.close()}>
            <ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Cancel
          </button>
          <button type="button" className={`${styles.button} ${styles.deleteConfirm}`} disabled={pending}
            onClick={() => void remove()}>
            <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />{pending ? "Deleting…" : "Delete Image"}
          </button>
        </div>
      </div>
    </dialog>}
  </article>;
}
