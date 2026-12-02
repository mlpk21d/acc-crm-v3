"use client";

import { useRef, useState, useTransition, type DragEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { importContacts } from "@/features/contacts/import-actions";
import { contactCsvHeaders, contactCsvMaxBytes } from "@/features/contacts/import-csv";

export function ContactImporter() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [count, setCount] = useState(0);
  const [websiteWarning, setWebsiteWarning] = useState<Awaited<ReturnType<typeof importContacts>>["websiteWarning"]>();
  const [pending, startTransition] = useTransition();

  function choose(files: FileList) {
    setFile(null);
    setError("");
    setCount(0);
    setWebsiteWarning(undefined);
    if (files.length !== 1) {
      setError("Choose one CSV file.");
      return;
    }
    const selected = files[0];
    if (!/\.csv$/i.test(selected.name) || !selected.size || selected.size > contactCsvMaxBytes) {
      setError("Choose a nonempty CSV file, max 5MB.");
      return;
    }
    setFile(selected);
  }

  function drop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragging(false);
    if (!pending) choose(event.dataTransfer.files);
  }

  function submit() {
    if (!file || pending) return;
    setError("");
    const form = new FormData();
    form.set("file", file);
    startTransition(async () => {
      try {
        const result = await importContacts(form);
        if (result.error) {
          setError(result.error);
          return;
        }
        setCount(result.count);
        setWebsiteWarning(result.websiteWarning);
        setFile(null);
      } catch {
        setError("Unable to import contacts. Please try again.");
      }
    });
  }

  return (
    <section className="crm-jk-importer" aria-label="Import Contacts" aria-busy={pending}>
      <div className="crm-jk-required-headers">
        <p>Required CSV headers:</p>
        <code>{contactCsvHeaders.join(", ")}</code>
        <p>Matching IDs update existing contacts. Blank or new IDs create contacts. Missing Types, Statuses, and Regions are added to Dropdown Options.</p>
      </div>
      <input ref={input} type="file" accept=".csv,text/csv" className="crm-jk-file-input" disabled={pending}
        onChange={(event) => {
          if (event.currentTarget.files?.length) choose(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <button type="button" className={`crm-jk-dropzone${dragging ? " dragging" : ""}`} disabled={pending}
        onClick={() => input.current?.click()}
        onDragOver={(event) => { event.preventDefault(); if (!pending) setDragging(true); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
        onDrop={drop}
      >
        <ButtonIcon kind="upload" />
        <span>Click to upload or drag and drop</span>
        <small>CSV files only, max 5MB</small>
      </button>
      {error && <p className="crm-jk-import-error" role="alert">{error}</p>}
      {count > 0 && (
        <div className="crm-jk-import-success" role="status">
          Imported {count.toLocaleString("en-US")} {count === 1 ? "contact" : "contacts"} successfully.
          {websiteWarning && (
            <div>
              Skipped {websiteWarning.count} invalid {websiteWarning.count === 1 ? "website" : "websites"} on CSV {websiteWarning.lines.length === 1 ? "line" : "lines"} {websiteWarning.lines.join(", ")}
              {websiteWarning.count > websiteWarning.lines.length ? ", and more" : ""}. Existing websites were kept.
            </div>
          )}
        </div>
      )}
      {file && (
        <div className="crm-contact-import-selection">
          <div className="crm-jk-import-preview-heading">
            <strong>{file.name}</strong>
            <button className="crm-jk-import-button" type="button" disabled={pending} onClick={() => {
              setFile(null);
              setError("");
            }}><ButtonIcon kind="close" />Remove file</button>
          </div>
          <button className="crm-jk-import-button primary" type="button" onClick={submit} disabled={pending}>
            <ButtonIcon kind="upload" />{pending ? "Importing contacts…" : "Import Contacts"}
          </button>
        </div>
      )}
    </section>
  );
}
