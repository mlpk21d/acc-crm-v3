"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import styles from "./gallery.module.css";

export function VaultPublicLinksDialog({ url, onClose }: { url: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [status, setStatus] = useState("");
  const cropUrl = url.replace(/\.jpg$/, "-4x5.jpg");
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  async function copy(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setStatus(label + " link copied."); }
    catch { setStatus("Unable to copy automatically. Select and copy the link below."); }
  }
  return <dialog ref={dialog} className={styles.compactDialog} aria-labelledby={title} onClose={onClose}>
    <header className={styles.dialogHeader}><h2 id={title}>Public Image Links</h2></header>
    <div className={styles.dialogBody}>
      <p>Both versions are public while the full image is public.</p>
      <div className={styles.catalogFields}>
        <label>Full Image<input readOnly value={url} onFocus={event => event.currentTarget.select()} /></label>
        <button type="button" className={styles.button} onClick={() => void copy(url, "Full image")}><ButtonIcon kind="globe" style={{ marginInlineStart: 0 }} />Copy Full Image Link</button>
        <label>Cropped Image (4:5)<input readOnly value={cropUrl} onFocus={event => event.currentTarget.select()} /></label>
        <button type="button" className={styles.button} onClick={() => void copy(cropUrl, "Cropped image")}><ButtonIcon kind="globe" style={{ marginInlineStart: 0 }} />Copy Cropped Image Link</button>
      </div>
      {status && <p role="status">{status}</p>}
      <div className={styles.dialogActions}><button type="button" className={styles.button} onClick={() => dialog.current?.close()}><ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Close</button></div>
    </div>
  </dialog>;
}
