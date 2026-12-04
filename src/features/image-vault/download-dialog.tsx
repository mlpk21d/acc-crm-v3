"use client";
import { useEffect, useId, useRef } from "react";
import { ButtonIcon } from "@/components/button-icon";
import styles from "./gallery.module.css";
export function VaultDownloadDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  const url = `/api/image-vault/${id}`;
  return <dialog ref={dialog} className={styles.compactDialog} aria-labelledby={title} onClose={event => { event.stopPropagation(); onClose(); }} onClick={event => event.stopPropagation()}>
    <header className={styles.dialogHeader}><h2 id={title}>Download Image</h2></header>
    <div className={styles.dialogBody}><p>Select the version to download.</p>
      <div className={styles.dialogActions}>
        <a className={styles.button} href={url} download><ButtonIcon kind="download" style={{ marginInlineStart: 0 }} />Full Image</a>
        <a className={styles.button} href={url + "/crop?download=1"} download><ButtonIcon kind="download" style={{ marginInlineStart: 0 }} />Cropped Image</a>
        <button type="button" className={styles.button} onClick={() => dialog.current?.close()}><ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Close</button>
      </div>
    </div>
  </dialog>;
}
