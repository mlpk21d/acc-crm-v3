"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import type { VaultImage } from "./storage";
import { VaultDeleteDialog } from "./delete-dialog";
import styles from "./gallery.module.css";
import { VaultImageViewer } from "./image-viewer";
import { VaultUpload } from "./upload-dialog";

type View = "grid" | "list";

export function VaultGallery({ images, canDelete, page, lastPage, total }: {
  images: VaultImage[];
  canDelete: boolean;
  page: number;
  lastPage: number;
  total: number;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("grid");
  const [selection, setSelection] = useState(new Map<string, VaultImage>());
  const [removed, setRemoved] = useState(new Set<string>());
  const [deleteTargets, setDeleteTargets] = useState<VaultImage[] | null>(null);
  const [viewer, setViewer] = useState<{ images: VaultImage[]; index: number } | null>(null);
  const visible = images.filter(({ id }) => !removed.has(id));
  const list = view === "list";
  const selectedOnPage = visible.filter(({ id }) => selection.has(id)).length;
  const allOnPageSelected = visible.length > 0 && selectedOnPage === visible.length;

  function select(targets: VaultImage[], checked: boolean) {
    setSelection((previous) => {
      const next = new Map(previous);
      for (const image of targets) {
        if (checked) next.set(image.id, image);
        else next.delete(image.id);
      }
      return next;
    });
  }

  function afterDelete(ids: string[]) {
    setRemoved((previous) => new Set([...previous, ...ids]));
    setSelection((previous) => {
      const next = new Map(previous);
      for (const id of ids) next.delete(id);
      return next;
    });
    router.refresh();
  }

  const items = visible.map((image, index) =>
    <VaultItem key={`${image.id}:${image.used}`} image={image} view={view} canDelete={canDelete}
      selected={selection.has(image.id)} onSelect={(checked) => select([image], checked)}
      onDelete={() => setDeleteTargets([image])}
      onView={(used) => {
        const selectedImages = [...visible];
        selectedImages[index] = { ...image, used };
        setViewer({ images: selectedImages, index });
      }} />);

  return <>
    <div className="page-heading">
      <div><h1>Image Vault</h1><p>{total} {total === 1 ? "image" : "images"}</p></div>
      <div className={styles.toolbar}>
        {canDelete && list && selection.size > 1 &&
          <button type="button" className={`${styles.button} ${styles.delete}`} aria-haspopup="dialog"
            onClick={() => setDeleteTargets([...selection.values()])}>
            <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />Delete All
          </button>}
        <select aria-label="Gallery view" className={styles.viewSelect} value={view}
          onChange={(event) => setView(event.currentTarget.value === "list" ? "list" : "grid")}>
          <option value="grid">Grid</option>
          <option value="list">List</option>
        </select>
        {canDelete && <VaultUpload page={page} />}
      </div>
    </div>
    {!visible.length ? <div className="content-card"><p className={styles.empty}>No images in the vault yet.</p></div>
      : list ? <div className={styles.listPanel}>
        <table className={styles.list} aria-label="Image Vault images">
          <thead><tr>
            {canDelete && <th scope="col">
              <label className={styles.selectColumn}>
                <input type="checkbox" aria-label="Select all images on this page" checked={allOnPageSelected}
                  ref={(input) => { if (input) input.indeterminate = selectedOnPage > 0 && !allOnPageSelected; }}
                  onChange={(event) => select(visible, event.currentTarget.checked)} />
                Select
              </label>
            </th>}
            <th scope="col">File name</th>
            <th scope="col">Used</th>
            <th scope="col">Download</th>
            {canDelete && <th scope="col">Delete</th>}
          </tr></thead>
          <tbody>{items}</tbody>
        </table>
      </div> : <div className={styles.grid}>{items}</div>}
    {viewer && <VaultImageViewer initial={{ ...viewer, page, lastPage }} onClose={() => setViewer(null)} />}
    {canDelete && deleteTargets &&
      <VaultDeleteDialog targets={deleteTargets} onDeleted={afterDelete} onClose={() => setDeleteTargets(null)} />}
  </>;
}

function VaultItem({ image, view, canDelete, selected, onSelect, onDelete, onView }: {
  image: VaultImage;
  view: View;
  canDelete: boolean;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onDelete: () => void;
  onView: (used: boolean) => void;
}) {
  const router = useRouter();
  const url = `/api/image-vault/${image.id}`;
  const [used, setUsed] = useState(image.used);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function updateUsed(next: boolean) {
    setPending(true);
    setError("");
    setUsed(next);
    try {
      const response = await fetch(`${url}?used=${next}`, { method: "PATCH", headers: { "X-Image-Vault": "1" } });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || `Request failed (HTTP ${response.status}).`);
      }
      router.refresh();
    } catch (error) {
      setUsed(!next);
      setError(error instanceof Error ? error.message : "Unable to update used status.");
    } finally {
      setPending(false);
    }
  }

  const usedCheckbox = <input type="checkbox" checked={used} disabled={pending} aria-label={`Mark ${image.name} as used`}
    onChange={(event) => void updateUsed(event.currentTarget.checked)} />;
  const download = <a href={url} download className={styles.button} aria-label={`Download ${image.name}`}>
    <ButtonIcon kind="download" style={{ marginInlineStart: 0 }} />Download
  </a>;
  const remove = canDelete && <button type="button" className={`${styles.button} ${styles.delete}`} disabled={pending}
    aria-label={`Delete ${image.name}`} aria-haspopup="dialog" onClick={onDelete}>
    <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />Delete
  </button>;
  const errorMessage = error && <p className={styles.error} role="alert">{error}</p>;

  if (view === "list") return <tr>
    {canDelete && <td><input type="checkbox" checked={selected} aria-label={`Select ${image.name}`}
      onChange={(event) => onSelect(event.currentTarget.checked)} /></td>}
    <th scope="row">{image.name}{errorMessage}</th>
    <td>{usedCheckbox}</td>
    <td>{download}</td>
    {canDelete && <td>{remove}</td>}
  </tr>;

  return <article className={styles.card}>
    <div className={styles.thumbnail}>
      <button type="button" className={styles.thumbnailButton} aria-haspopup="dialog" aria-label={`View ${image.name}`}
        onClick={() => onView(used)}>
        <Image src={`${url}?preview=1`} alt={image.name} width={480} height={480} unoptimized
          className={used ? styles.usedImage : undefined} />
      </button>
      <label className={styles.usedToggle}>{usedCheckbox}Used</label>
    </div>
    <div className={styles.details}>
      <div className={styles.filename} title={image.name}>{image.name}</div>
      <div className={styles.actions}>{download}{remove}</div>
      {errorMessage}
    </div>
  </article>;
}
