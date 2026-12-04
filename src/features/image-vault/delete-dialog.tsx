"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import type { VaultImage } from "./storage";
import styles from "./gallery.module.css";

export function VaultDeleteDialog({ targets, onDeleted, onClose }: {
  targets: VaultImage[];
  onDeleted: (ids: string[]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();
  const progressId = useId();
  const [remaining, setRemaining] = useState(targets);
  const [completed, setCompleted] = useState<number | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const pending = completed !== null;
  const single = targets.length === 1;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function remove() {
    if (pending) return;
    setCompleted(0);
    setErrors([]);
    const deleted: string[] = [];
    const failed: VaultImage[] = [];
    const failures: string[] = [];

    for (const [index, image] of remaining.entries()) {
      try {
        const response = await fetch(`/api/image-vault/${image.id}`, {
          method: "DELETE", headers: { "X-Image-Vault": "1" },
        });
        if (!response.ok && response.status !== 404) {
          const failure = await response.json().catch(() => null);
          throw new Error(failure?.error || `Request failed (HTTP ${response.status}).`);
        }
        deleted.push(image.id);
      } catch (error) {
        failed.push(image);
        failures.push(`${image.name} — ${error instanceof Error ? error.message : "Unable to delete the image."}`);
      }
      setCompleted(index + 1);
    }

    if (failed.length) {
      setRemaining(failed);
      setErrors(failures);
      setCompleted(null);
    } else {
      dialog.current?.close();
    }
    if (deleted.length) onDeleted(deleted);
  }

  return <dialog ref={dialog} className={styles.compactDialog} aria-labelledby={title} aria-describedby={description}
    onClose={onClose} onCancel={(event) => { if (pending) event.preventDefault(); }}>
    <header className={styles.dialogHeader}>
      <h2 id={title}>{single ? "Delete image?" : "Delete selected images?"}</h2>
    </header>
    <div className={styles.dialogBody}>
      <p id={description} className={styles.deleteMessage}>
        Permanently delete <strong>{single ? remaining[0].name : `${remaining.length} selected ${remaining.length === 1 ? "image" : "images"}`}</strong> from Image Vault?
      </p>
      {pending && <div className={`${styles.progress} ${styles.deleteProgress}`}>
        <div id={progressId} role="status">{completed} of {remaining.length} processed</div>
        <progress aria-labelledby={progressId} value={completed} max={remaining.length} />
      </div>}
      {errors.length > 0 && <ul className={styles.uploadErrors} role="alert">
        {errors.map((message, index) => <li key={remaining[index].id}>{message}</li>)}
      </ul>}
      <div className={styles.dialogActions}>
        <button type="button" className={styles.button} disabled={pending} onClick={() => dialog.current?.close()}>
          <ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Cancel
        </button>
        <button type="button" className={`${styles.button} ${styles.deleteConfirm}`} disabled={pending}
          onClick={() => void remove()}>
          <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />
          {pending ? "Deleting…" : remaining.length === 1 ? "Delete Image" : "Delete Images"}
        </button>
      </div>
    </div>
  </dialog>;
}
