"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import styles from "./gallery.module.css";
import { VaultDetailsFields } from "./catalog-dialog";
import { emptyVaultDetails, type VaultProjectChoice } from "./catalog-model";
import { saveCatalogChange } from "./catalog-request";
import { vaultUploadLimitLabel, vaultUploadMaxBytes } from "./upload-limit";

function uploadImage(file: File, onProgress: (loaded: number) => void) {
  return new Promise<string | null>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.open("POST", `/api/image-vault/upload?name=${encodeURIComponent(file.name)}`);
    request.setRequestHeader("X-Image-Vault", "1");
    request.responseType = "json";
    request.onload = () => {
      if (request.status === 201 && typeof request.response?.id === "string") resolve(request.response.id);
      else if (request.status === 200 && request.response?.reason === "duplicate_name") resolve(null);
      else reject(new Error(request.response?.error || `Upload failed (HTTP ${request.status}).`));
    };
    request.onerror = () => reject(new Error("The connection was interrupted."));
    request.send(file);
  });
}

export function VaultUpload({ page, projects, projectId }: { page: number; projects?: VaultProjectChoice[]; projectId?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const running = useRef(false);
  const router = useRouter();
  const titleId = useId();
  const progressId = useId();
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ message: string; percent: number } | null>(null);
  const [result, setResult] = useState("");
  const [skipNotice, setSkipNotice] = useState("");
  const [failures, setFailures] = useState<string[]>([]);
  const [details, setDetails] = useState(emptyVaultDetails);

  async function upload(files: File[]) {
    if (!files.length || running.current) return;
    setResult("");
    setFailures([]);
    const totalBytes = files.reduce((total, file) => total + file.size, 0);
    if (totalBytes > vaultUploadMaxBytes) {
      setFailures([`The selected images exceed the ${vaultUploadLimitLabel} bulk upload limit. Choose a smaller batch.`]);
      return;
    }

    running.current = true;
    let settledBytes = 0;
    let skipped = 0;
    const errors: string[] = [];
    const savedIds: string[] = [];
    for (const [index, file] of files.entries()) {
      const status = `image ${index + 1} of ${files.length}`;
      function updateProgress(loaded: number) {
        const fraction = totalBytes ? (settledBytes + Math.min(loaded, file.size)) / totalBytes : index / files.length;
        setProgress({
          message: loaded > 0 && loaded >= file.size ? `Saving ${status}…` : `Uploading ${status}…`,
          percent: Math.min(99, Math.floor(fraction * 100)),
        });
      }

      updateProgress(0);
      try {
        const id = await uploadImage(file, updateProgress);
        if (id) savedIds.push(id);
        else skipped++;
      } catch (error) {
        errors.push(`${file.name} — ${error instanceof Error ? error.message : "Upload failed."}`);
      }
      settledBytes += file.size;
    }

    if (projects && savedIds.length && Object.values(details).some(Boolean)) {
      setProgress({ message: "Saving project details…", percent: 99 });
      try {
        for (let start = 0; start < savedIds.length; start += 1000) {
          await saveCatalogChange({ action: "edit-details", ids: savedIds.slice(start, start + 1000), details });
        }
      } catch (error) {
        errors.push(`Images were saved. Project details could not be applied — ${error instanceof Error ? error.message : "Try using Edit Details."}`);
      }
    }
    running.current = false;
    setProgress(null);
    const saved = savedIds.length;
    const summary = `${saved} of ${files.length} ${files.length === 1 ? "image" : "images"} uploaded.`;
    const duplicates = skipped ? ` ${skipped} ${skipped === 1 ? "duplicate" : "duplicates"} skipped.` : "";
    if (errors.length) {
      setResult(summary + duplicates);
      setFailures(errors);
    } else {
      if (skipped) setSkipNotice((summary + duplicates).trim());
      dialog.current?.close();
    }
    if (saved && page > 1) {
      const query = new URLSearchParams(window.location.search);
      query.delete("page");
      router.replace(query.size ? `/image-vault?${query}` : "/image-vault");
    } else if (saved) router.refresh();
  }

  return <>
    <button type="button" className={`${styles.button} ${styles.primary}`} aria-haspopup="dialog"
      onClick={() => {
        setResult("");
        setSkipNotice("");
        setFailures([]);
        setDragging(false);
        setDetails({ ...emptyVaultDetails, projectId: projectId ?? null });
        dialog.current?.showModal();
      }}>
      <ButtonIcon kind="upload" style={{ marginInlineStart: 0 }} />Upload Images
    </button>
    <dialog ref={dialog} className={styles.compactDialog} aria-labelledby={titleId}
      onDragOver={(event) => event.preventDefault()} onDrop={(event) => event.preventDefault()}
      onCancel={(event) => { if (running.current) event.preventDefault(); }}>
      <header className={styles.dialogHeader}>
        <h2 id={titleId}>Upload Images</h2>
        <button type="button" className={styles.button} disabled={progress !== null}
          onClick={() => dialog.current?.close()}>
          <ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Close
        </button>
      </header>
      <div className={styles.dialogBody}>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple hidden ref={input}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void upload(files);
          }} />
        <div className={styles.dropZone} data-dragging={dragging}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = running.current ? "none" : "copy";
            if (!running.current) setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void upload(Array.from(event.dataTransfer.files));
          }}>
          {progress ? <div className={styles.progress}>
            <div className={styles.progressLabel}>
              <span id={progressId} role="status">{progress.message}</span>
              <span aria-hidden="true">{progress.percent}%</span>
            </div>
            <progress aria-labelledby={progressId} value={progress.percent} max={100} />
          </div> : <>
            <p>Drag and drop images here</p>
            <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => input.current?.click()}>
              <ButtonIcon kind="upload" style={{ marginInlineStart: 0 }} />Choose Files
            </button>
            <small>Up to {vaultUploadLimitLabel} per batch</small>
          </>}
        </div>
        {projects && !progress && <details className={styles.catalogFields}>
          <summary>Project and caption details for this upload</summary>
          <VaultDetailsFields projects={projects} details={details} onChange={setDetails} />
        </details>}
        {result && <p role="status">{result}</p>}
        {failures.length > 0 && <ul className={styles.uploadErrors} role="alert" aria-label="Upload errors">
          {failures.map((failure, index) => <li key={index}>{failure}</li>)}
        </ul>}
      </div>
    </dialog>
    {skipNotice && <output className={styles.uploadSummary}>{skipNotice}</output>}
  </>;
}
