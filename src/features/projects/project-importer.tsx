"use client";

import { useActionState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import { importProjects } from "./import-actions";

export function ProjectImporter() {
  const [result, action, pending] = useActionState(importProjects, null);
  return (
    <form action={action} className="content-card project-import-form">
      <p className="project-import-description">Import projects, rooms, and saved J&amp;K cabinets. Existing project IDs are skipped.</p>
      <label className="project-import-file">Project CSV
        <input type="file" name="file" accept=".csv,text/csv" required disabled={pending} />
        <small>CSV files up to 5 MB.</small>
      </label>
      {result && "error" in result && <p className="contact-form-error" role="alert">{result.error}</p>}
      {result && "imported" in result && (
        <div role="status" className="crm-jk-import-success">
          <p>{result.imported} projects imported, {result.rooms} rooms, {result.configurations} J&amp;K configurations, {result.skipped} existing projects skipped.</p>
          {!!result.statusesAdded && <p>New Project Status options added to Settings ({result.statusesAdded}).</p>}
          {!!result.unlinked && <p>{result.unlinked} projects kept the original contact details without a V3 contact link.</p>}
        </div>
      )}
      <div className="project-import-actions">
        <button className="project-list-button primary" type="submit" disabled={pending}>
          <ButtonIcon kind="upload" />{pending ? "Importing…" : "Import Projects"}
        </button>
      </div>
    </form>
  );
}
