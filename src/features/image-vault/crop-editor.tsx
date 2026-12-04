"use client";
import Image from "next/image";
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { ButtonIcon } from "@/components/button-icon";
import { centerCrop, clampCrop, maxCropUnits, type Crop, type CropInfo } from "./crop-model";
import styles from "./gallery.module.css";

export function VaultCropEditor({ id, onCancel, onSaved }: { id: string; onCancel: () => void; onSaved: (version: string) => void }) {
  const [info, setInfo] = useState<CropInfo | null>(null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const confirmation = useRef<HTMLDialogElement>(null);
  const title = useId();
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop; scale: number; resize: boolean } | null>(null);
  const url = `/api/image-vault/${id}/crop`;
  useEffect(() => {
    const controller = new AbortController();
    fetch(url + "?info=1", { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "Unable to load crop.");
      const next: CropInfo = await response.json(); setInfo(next); setCrop(next.crop);
    }).catch(error => { if (!controller.signal.aborted) setError(String(error.message)); });
    return () => controller.abort();
  }, [url]);
  useEffect(() => { if (confirm && !confirmation.current?.open) confirmation.current?.showModal(); }, [confirm]);
  function update(next: Crop) { if (info) setCrop(clampCrop(next, info.width, info.height)); }
  function start(event: PointerEvent<HTMLDivElement>, resize: boolean) {
    if (!crop || !info || !stage.current || pending || event.button !== 0) return;
    event.stopPropagation(); event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, crop, scale: info.width / stage.current.getBoundingClientRect().width, resize };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !info) return;
    const dx = (event.clientX - d.x) * d.scale, dy = (event.clientY - d.y) * d.scale;
    if (d.resize) {
      const limit = Math.floor(Math.min((info.width - d.crop.left) / 4, (info.height - d.crop.top) / 5));
      update({ ...d.crop, units: Math.max(1, Math.min(limit, d.crop.units + (4 * dx + 5 * dy) / 41)) });
    } else update({ ...d.crop, left: d.crop.left + dx, top: d.crop.top + dy });
  }
  async function save() {
    if (!info || !crop || pending) return;
    setPending(true); setError("");
    try {
      const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json", "X-Image-Vault": "1" }, body: JSON.stringify({ ...crop, version: info.version }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save crop.");
      confirmation.current?.close(); onSaved(result.version);
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to save crop."); }
    finally { setPending(false); }
  }
  return <>
    <div className={styles.cropWorkspace}>
      {info && crop ? <div ref={stage} className={styles.cropStage} style={{ width: `min(100%, ${60 * info.width / info.height}dvh)`, aspectRatio: `${info.width}/${info.height}` }}>
        <Image src={url + "?source=1"} alt="Full image for cropping" fill unoptimized draggable={false} sizes="100vw" onError={() => setError("Unable to display full image.")} />
        <div className={styles.cropSelection} style={{ left: `${100 * crop.left / info.width}%`, top: `${100 * crop.top / info.height}%`,
          width: `${400 * crop.units / info.width}%`, height: `${500 * crop.units / info.height}%` }}
          tabIndex={0} role="group" aria-label="Crop area; arrow keys move selection" onKeyDown={event => {
            const step = event.shiftKey ? 10 : 1;
            const deltas: Record<string, number[]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
            const delta = deltas[event.key];
            if (delta) { event.preventDefault(); event.stopPropagation(); update({ ...crop, left: crop.left + delta[0], top: crop.top + delta[1] }); }
          }} onPointerDown={event => start(event, false)} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
          <div className={styles.cropHandle} aria-hidden="true" onPointerDown={event => start(event, true)} />
        </div>
      </div> : <p>{error || "Loading crop…"}</p>}
    </div>
    {info && crop && <div className={styles.cropRange}><label>Crop size (4:5) <input type="range" min={1} max={maxCropUnits(info.width, info.height)} value={crop.units}
      onChange={event => { const units = Number(event.currentTarget.value); update({ units, left: crop.left + 2 * (crop.units - units), top: crop.top + 2.5 * (crop.units - units) }); }} /></label><small>Drag to move or resize from the bottom-right corner.</small></div>}
    <footer className={styles.viewerControls}>
      <button type="button" className={styles.button} disabled={!info || pending} onClick={() => info && setCrop(centerCrop(info.width, info.height))}><ButtonIcon kind="reset" style={{ marginInlineStart: 0 }} />Reset to Center</button>
      <div className={styles.actions}>
        <button type="button" className={styles.button} disabled={pending} onClick={onCancel}><ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Cancel</button>
        <button type="button" className={styles.button} disabled={!crop || pending} onClick={() => { setError(""); setConfirm(true); }}><ButtonIcon kind="save" style={{ marginInlineStart: 0 }} />Save Crop</button>
      </div>
    </footer>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {confirm && <dialog ref={confirmation} className={styles.compactDialog} aria-labelledby={title} onClick={event => event.stopPropagation()} onClose={event => { event.stopPropagation(); setConfirm(false); }} onCancel={event => { event.stopPropagation(); if (pending) event.preventDefault(); }}>
      <header className={styles.dialogHeader}><h2 id={title}>Replace cropped image?</h2></header>
      <div className={styles.dialogBody}><p>Overwrite the existing 4:5 crop? The full image will not change.</p>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.button} disabled={pending} onClick={() => confirmation.current?.close()}><ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Cancel</button>
          <button type="button" className={styles.button} disabled={pending} onClick={() => void save()}><ButtonIcon kind="check" style={{ marginInlineStart: 0 }} />{pending ? "Saving…" : "Replace Crop"}</button>
        </div>
      </div>
    </dialog>}
  </>;
}
