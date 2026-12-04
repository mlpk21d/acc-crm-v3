"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import type { VaultImage } from "./storage";
import styles from "./gallery.module.css";

type ViewerPage = { images: VaultImage[]; page: number; lastPage: number };
type ViewerPosition = ViewerPage & { index: number };

export function VaultImageViewer({ initial, projectId, unused, onClose }: {
  initial: ViewerPosition; projectId?: string; unused: boolean; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [position, setPosition] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [failedImage, setFailedImage] = useState<string>();
  const { images, index, page, lastPage } = position;
  const image = images[index];
  const hasPrevious = index > 0 || page > 1;
  const hasNext = index < images.length - 1 || page < lastPage;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function move(direction: -1 | 1) {
    if (loading || (direction === -1 ? !hasPrevious : !hasNext)) return;
    setError("");
    setFailedImage(undefined);
    const nextIndex = index + direction;
    if (nextIndex >= 0 && nextIndex < images.length) {
      setPosition({ ...position, index: nextIndex });
      return;
    }

    setLoading(true);
    try {
      const targetPage = page + direction;
      const query = new URLSearchParams({ page: String(targetPage) });
      if (projectId) query.set("projectId", projectId);
      if (unused) query.set("unused", "true");
      const response = await fetch(`/api/image-vault?${query}`);
      if (!response.ok) throw new Error();
      const next: ViewerPage = await response.json();
      if (next.page !== targetPage || !next.images.length) throw new Error();
      setPosition({ ...next, index: direction === 1 ? 0 : next.images.length - 1 });
    } catch {
      setError("Unable to load more images. Try again or reopen the viewer.");
    } finally {
      setLoading(false);
    }
  }

  return <dialog ref={dialog} className={styles.viewerDialog} aria-labelledby={titleId} onClose={onClose}
    onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    onKeyDown={(event) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        void move(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <header className={styles.dialogHeader}>
      <div className={styles.viewerTitle} aria-live="polite">
        <h2 id={titleId}>{image.name}</h2>
        {image.used && <small>Used</small>}
      </div>
      <button type="button" className={styles.button} onClick={() => dialog.current?.close()}>
        <ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Close
      </button>
    </header>
    <div className={styles.viewerImage}>
      {failedImage === image.id ? <p role="alert">Unable to display this image.</p> :
        <Image key={image.id} src={`/api/image-vault/${image.id}?view=1`} alt={image.name}
          fill unoptimized loading="eager" sizes="(max-width: 980px) 100vw, 960px"
          className={image.used ? styles.viewerUsed : undefined} onError={() => setFailedImage(image.id)} />}
    </div>
    <footer className={styles.viewerControls} aria-busy={loading}>
      <button type="button" className={styles.button} aria-disabled={loading || !hasPrevious} onClick={() => void move(-1)}>
        <ButtonIcon kind="arrow-left" style={{ marginInlineStart: 0 }} />Previous
      </button>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button type="button" className={styles.button} aria-disabled={loading || !hasNext} onClick={() => void move(1)}>
        Next<ButtonIcon kind="arrow-right" style={{ marginInlineStart: 0 }} />
      </button>
    </footer>
  </dialog>;
}
