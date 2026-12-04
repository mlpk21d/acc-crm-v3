"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ButtonIcon } from "@/components/button-icon";
import { emptyVaultDetails, type CatalogChange, type VaultCatalogImage, type VaultDetails, type VaultProjectChoice } from "./catalog-model";
import { saveCatalogChange } from "./catalog-request";
import styles from "./gallery.module.css";

export function VaultProjectSelect({ projects, value, onChange }: {
  projects: VaultProjectChoice[];
  value: string | null;
  onChange: (projectId: string | null) => void;
}) {
  return <label>Project
    <select aria-label="Project" value={value ?? ""} onChange={(event) => onChange(event.currentTarget.value || null)}>
      <option value="">No project</option>
      {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
    </select>
  </label>;
}

export function VaultDetailsFields({ projects, details, onChange }: {
  projects: VaultProjectChoice[];
  details: VaultDetails;
  onChange: (value: VaultDetails) => void;
}) {
  return <div className={styles.catalogFields}>
    <VaultProjectSelect projects={projects} value={details.projectId} onChange={(projectId) => {
      const project = projects.find(({ id }) => id === projectId);
      onChange({ ...details, projectId, designer: details.designer || project?.designer || "" });
    }} />
    <label>Builder<input value={details.builder} maxLength={180}
      onChange={(event) => onChange({ ...details, builder: event.currentTarget.value })} /></label>
    <label>Designer<input value={details.designer} maxLength={180}
      onChange={(event) => onChange({ ...details, designer: event.currentTarget.value })} /></label>
    <label>Town<input value={details.town} maxLength={180}
      onChange={(event) => onChange({ ...details, town: event.currentTarget.value })} /></label>
    <label>Instagram handles<input value={details.instagramHandles} maxLength={500}
      onChange={(event) => onChange({ ...details, instagramHandles: event.currentTarget.value })} /></label>
    <label>Caption notes<textarea value={details.captionNotes} maxLength={2000} rows={3}
      onChange={(event) => onChange({ ...details, captionNotes: event.currentTarget.value })} /></label>
  </div>;
}

const actions = {
  "make-public": { title: "Make Public", icon: "globe" },
  "make-private": { title: "Make Private", icon: "shield" },
  "assign-project": { title: "Assign Project", icon: "project-folder" },
  "edit-details": { title: "Edit Details", icon: "edit" },
} as const;

export function VaultCatalogDialog({ action, images, projects, onClose, onSaved }: {
  action: CatalogChange["action"];
  images: VaultCatalogImage[];
  projects: VaultProjectChoice[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [details, setDetails] = useState(
    action === "edit-details" || (action === "assign-project" && images.length === 1)
      ? images[0].details : emptyVaultDetails,
  );
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const { title, icon } = actions[action];
  const target = images.length === 1 ? images[0].name : `${images.length} images`;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const ids = images.map(({ id }) => id);
    const request: CatalogChange = action === "edit-details" ? { action, ids, details }
      : action === "assign-project" ? { action, ids, projectId: details.projectId }
      : { action, ids };
    setPending(true);
    setError("");
    try {
      const { updated, missing } = await saveCatalogChange(request);
      const summary = action === "make-public" ? "now public" : action === "make-private" ? "now private" : "updated";
      onSaved(`${updated} ${updated === 1 ? "image" : "images"} ${summary}.${missing.length ? ` ${missing.length} no longer available.` : ""}`);
      dialog.current?.close();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to update the selected images.");
    } finally {
      setPending(false);
    }
  }

  return <dialog ref={dialog} className={styles.compactDialog} aria-labelledby={titleId}
    onClose={onClose} onCancel={(event) => { if (pending) event.preventDefault(); }}>
    <div className={styles.dialogHeader}><h2 id={titleId}>{title}</h2></div>
    <form className={styles.dialogBody} onSubmit={(event) => void save(event)}>
      <p className={styles.deleteMessage}>{action === "edit-details" ? target
        : action === "make-public" ? `Publish ${target}? Anyone with a link can view the full image or its 4:5 crop.`
        : action === "make-private" ? `Make ${target} private and revoke public access to both full and cropped images?`
        : `Apply the project to ${target}.`}</p>
      {action === "assign-project" && <div className={styles.catalogFields}>
        <VaultProjectSelect projects={projects} value={details.projectId}
          onChange={(projectId) => setDetails({ ...details, projectId })} />
      </div>}
      {action === "edit-details" && <VaultDetailsFields projects={projects} details={details} onChange={setDetails} />}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.dialogActions}>
        <button type="button" className={styles.button} disabled={pending} onClick={() => dialog.current?.close()}>
          <ButtonIcon kind="close" style={{ marginInlineStart: 0 }} />Cancel
        </button>
        <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={pending}>
          <ButtonIcon kind={icon} style={{ marginInlineStart: 0 }} />{pending ? "Saving…" : action === "edit-details" ? "Save Details" : title}
        </button>
      </div>
    </form>
  </dialog>;
}
