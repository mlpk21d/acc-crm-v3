"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import type { VaultImage } from "./storage";
import type { CatalogChange, VaultCatalogImage, VaultProjectChoice } from "./catalog-model";
import { VaultCatalogDialog } from "./catalog-dialog";
import { VaultDownloadDialog } from "./download-dialog";
import { VaultDeleteDialog } from "./delete-dialog";
import styles from "./gallery.module.css";
import { VaultImageViewer } from "./image-viewer";
import { VaultUpload } from "./upload-dialog";

type View = "grid" | "list";

export function VaultGallery({ images, canDelete, canEdit, canPublish, projects, filterProjects, projectId, unused, page, lastPage, total }: {
  images: VaultCatalogImage[];
  canDelete: boolean;
  canEdit: boolean;
  canPublish: boolean;
  projects: VaultProjectChoice[];
  filterProjects: VaultProjectChoice[];
  projectId?: string;
  unused: boolean;
  page: number;
  lastPage: number;
  total: number;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("grid");
  const [selection, setSelection] = useState(new Map<string, VaultCatalogImage>());
  const [removed, setRemoved] = useState(new Set<string>());
  const [deleteTargets, setDeleteTargets] = useState<VaultImage[] | null>(null);
  const [viewer, setViewer] = useState<{ images: VaultImage[]; index: number } | null>(null);
  const [change, setChange] = useState<{ action: CatalogChange["action"]; images: VaultCatalogImage[] } | null>(null);
  const [notice, setNotice] = useState("");
  const [downloadId, setDownloadId] = useState<string | null>(null);
  const canSelect = canDelete || canEdit || canPublish;
  const visible = images.filter(({ id }) => !removed.has(id));
  const list = view === "list";
  const selectedOnPage = visible.filter(({ id }) => selection.has(id)).length;
  const allOnPageSelected = visible.length > 0 && selectedOnPage === visible.length;

  function select(targets: VaultCatalogImage[], checked: boolean) {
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

  function filter(nextProject: string, onlyUnused: boolean) {
    const query = new URLSearchParams();
    if (nextProject) query.set("projectId", nextProject);
    if (onlyUnused) query.set("unused", "true");
    setSelection(new Map());
    setNotice("");
    router.push(query.size ? `/image-vault?${query}` : "/image-vault");
  }

  const items = visible.map((image, index) =>
    <VaultItem key={`${image.id}:${image.used}`} image={image} view={view} canDelete={canDelete} canEdit={canEdit} canPublish={canPublish} canSelect={canSelect}
      selected={selection.has(image.id)} onSelect={(checked) => select([image], checked)}
      onDelete={() => setDeleteTargets([image])} onDownload={() => setDownloadId(image.id)}
      onCatalogAction={(action) => setChange({ action, images: [image] })}
      onView={(used) => {
        const selectedImages = [...visible];
        selectedImages[index] = { ...image, used };
        setViewer({ images: selectedImages, index });
      }} />);

  return <>
    <div className="page-heading">
      <div>
        <h1>Image Vault</h1>
        <p className={styles.headingDetails}>
          <span>{total} {total === 1 ? "image" : "images"}</span>
          <label className={styles.selectColumn}>
            <input type="checkbox" checked={unused} onChange={(event) => filter(projectId ?? "", event.currentTarget.checked)} />
            Unused only
          </label>
        </p>
      </div>
      <div className={styles.toolbar}>
        {list && selection.size > 0 && <>
          {canEdit && <button type="button" className={styles.button} aria-haspopup="dialog"
            onClick={() => setChange({ action: "assign-project", images: [...selection.values()] })}>
            <ButtonIcon kind="project-folder" style={{ marginInlineStart: 0 }} />Assign Project
          </button>}
          {canPublish && <>
            <button type="button" className={styles.button} aria-haspopup="dialog"
              onClick={() => setChange({ action: "make-public", images: [...selection.values()] })}>
              <ButtonIcon kind="globe" style={{ marginInlineStart: 0 }} />Make Public
            </button>
            <button type="button" className={styles.button} aria-haspopup="dialog"
              onClick={() => setChange({ action: "make-private", images: [...selection.values()] })}>
              <ButtonIcon kind="shield" style={{ marginInlineStart: 0 }} />Make Private
            </button>
          </>}
        </>}
        {canDelete && list && selection.size > 1 &&
          <button type="button" className={`${styles.button} ${styles.delete}`} aria-haspopup="dialog"
            onClick={() => setDeleteTargets([...selection.values()])}>
            <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />Delete All
          </button>}
        {filterProjects.length > 0 && <select aria-label="Filter by project" className={styles.viewSelect}
          value={projectId ?? ""} onChange={(event) => filter(event.currentTarget.value, unused)}>
          <option value="">All projects</option>
          {filterProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>}
        <select aria-label="Gallery view" className={styles.viewSelect} value={view}
          onChange={(event) => setView(event.currentTarget.value === "list" ? "list" : "grid")}>
          <option value="grid">Grid</option>
          <option value="list">List</option>
        </select>
        {canDelete && <VaultUpload page={page} projects={canEdit ? projects : undefined} projectId={projectId} />}
      </div>
    </div>
    {notice && <p className={styles.catalogNotice} role="status">{notice}</p>}
    {!visible.length ? <div className="content-card"><p className={styles.empty}>
      {projectId || unused ? "No images match the filters." : "No images in the vault yet."}
    </p></div>
      : list ? <div className={styles.listPanel}>
        <table className={styles.list} aria-label="Image Vault images">
          <thead><tr>
            {canSelect && <th scope="col">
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
            {canEdit && <th scope="col">Details</th>}
            {canDelete && <th scope="col">Delete</th>}
          </tr></thead>
          <tbody>{items}</tbody>
        </table>
      </div> : <div className={styles.grid}>{items}</div>}
    {viewer && <VaultImageViewer initial={{ ...viewer, page, lastPage }} projectId={projectId} unused={unused} canEdit={canEdit} onClose={() => setViewer(null)} />}
    {downloadId && <VaultDownloadDialog id={downloadId} onClose={() => setDownloadId(null)} />}
    {change && <VaultCatalogDialog action={change.action} images={change.images} projects={projects}
      onClose={() => setChange(null)} onSaved={(message) => {
        setNotice(message);
        router.refresh();
      }} />}
    {canDelete && deleteTargets &&
      <VaultDeleteDialog targets={deleteTargets} onDeleted={afterDelete} onClose={() => setDeleteTargets(null)} />}
  </>;
}

function VaultItem({ image, view, canDelete, canEdit, canPublish, canSelect, selected, onSelect, onDelete, onDownload, onCatalogAction, onView }: {
  image: VaultCatalogImage;
  view: View;
  canDelete: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canSelect: boolean;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onDelete: () => void;
  onDownload: () => void;
  onCatalogAction: (action: CatalogChange["action"]) => void;
  onView: (used: boolean) => void;
}) {
  const router = useRouter();
  const url = `/api/image-vault/${image.id}`;
  const [used, setUsed] = useState(image.used);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [linkStatus, setLinkStatus] = useState("");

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
  const download = <button type="button" className={styles.button} aria-label={`Download ${image.name}`} aria-haspopup="dialog" onClick={onDownload}>
    <ButtonIcon kind="download" style={{ marginInlineStart: 0 }} />Download
  </button>;
  const remove = canDelete && <button type="button" className={`${styles.button} ${styles.delete}`} disabled={pending}
    aria-label={`Delete ${image.name}`} aria-haspopup="dialog" onClick={onDelete}>
    <ButtonIcon kind="delete" style={{ marginInlineStart: 0 }} />Delete
  </button>;
  const edit = canEdit && <button type="button" className={styles.button} aria-label={`Edit details for ${image.name}`}
    aria-haspopup="dialog" onClick={() => onCatalogAction("edit-details")}>
    <ButtonIcon kind="edit" style={{ marginInlineStart: 0 }} />Edit Details
  </button>;
  async function copyPublicLink() {
    if (!image.publicUrl) return;
    try {
      await navigator.clipboard.writeText(image.publicUrl);
      setLinkStatus("Public link copied.");
    } catch {
      setLinkStatus(image.publicUrl);
    }
  }

  const publicBadge = image.publicUrl && <button type="button" className={styles.publicBadge}
    onClick={() => void copyPublicLink()} aria-label={`${image.name} is public. Copy public JPEG link`}
    title="Public image. Copy JPEG link.">
    <ButtonIcon kind="globe" style={{ marginInlineStart: 0 }} />
  </button>;
  const linkMessage = linkStatus && <small className={styles.projectName} role="status">{linkStatus}</small>;
  const projectName = image.details.projectName && <small className={styles.projectName}>{image.details.projectName}</small>;
  const errorMessage = error && <p className={styles.error} role="alert">{error}</p>;

  if (view === "list") return <tr>
    {canSelect && <td><input type="checkbox" checked={selected} aria-label={`Select ${image.name}`}
      onChange={(event) => onSelect(event.currentTarget.checked)} /></td>}
    <th scope="row"><span className={styles.listName}>{publicBadge}{image.name}</span>{projectName}{linkMessage}{errorMessage}</th>
    <td>{usedCheckbox}</td>
    <td>{download}</td>
    {canEdit && <td>{edit}</td>}
    {canDelete && <td>{remove}</td>}
  </tr>;

  return <article className={styles.card}>
    <div className={styles.thumbnail}>
      <button type="button" className={styles.thumbnailButton} aria-haspopup="dialog" aria-label={`View ${image.name}`}
        onClick={() => onView(used)}>
        <Image src={`${url}?preview=1`} alt={image.name} width={480} height={480} unoptimized
          className={used ? styles.usedImage : undefined} />
      </button>
      {publicBadge && <div className={styles.gridPublicBadge}>{publicBadge}</div>}
      <label className={styles.usedToggle}>{usedCheckbox}Used</label>
    </div>
    <div className={styles.details}>
      <div className={styles.filename} title={image.name}>{image.name}</div>
      {projectName}{linkMessage}
      <div className={styles.actions}>
        {download}{edit}
        {canEdit && <button type="button" className={styles.button} aria-label={`Assign project to ${image.name}`}
          aria-haspopup="dialog" onClick={() => onCatalogAction("assign-project")}>
          <ButtonIcon kind="project-folder" style={{ marginInlineStart: 0 }} />Assign Project
        </button>}
        {canPublish && <button type="button" className={styles.button}
          aria-label={`Make ${image.name} ${image.publicUrl ? "private" : "public"}`}
          aria-haspopup="dialog" onClick={() => onCatalogAction(image.publicUrl ? "make-private" : "make-public")}>
          <ButtonIcon kind={image.publicUrl ? "shield" : "globe"} style={{ marginInlineStart: 0 }} />
          {image.publicUrl ? "Make Private" : "Make Public"}
        </button>}
        {remove}
      </div>
      {errorMessage}
    </div>
  </article>;
}
