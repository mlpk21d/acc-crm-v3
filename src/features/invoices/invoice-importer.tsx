"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { importInvoices } from "./import-actions";

export function InvoiceImporter() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || pending) return;
    const form = new FormData();
    form.set("file", file);
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        const result = await importInvoices(form);
        if ("imported" in result) {
          setMessage(`${result.imported} imported · ${result.skipped} skipped because the invoice number already exists`);
          setFile(undefined);
          if (input.current) input.current.value = "";
        } else {
          setError(result.error ?? "Unable to import invoices.");
        }
      } catch {
        setError("Unable to import invoices. Try again.");
      }
    });
  }

  return (
    <form className="invoice-form content-card invoice-panel" onSubmit={submit}>
      <p className="invoice-import-description">Invoice numbers, dates, line items, and payments are preserved. Existing invoice numbers are skipped.</p>
      <label className="invoice-import-file">Invoice CSV
        <input ref={input} type="file" accept=".csv,text/csv" disabled={pending} onChange={(event) => {
          setFile(event.currentTarget.files?.[0]);
          setMessage("");
          setError("");
        }} />
        <small>CSV files up to 5 MB.</small>
      </label>
      {message && <p className="crm-jk-import-success" role="status">{message}</p>}
      {error && <p className="contact-form-error" role="alert">{error}</p>}
      <div className="invoice-form-actions">
        <button className="invoice-button primary" type="submit" disabled={!file || pending}>
          <ButtonIcon kind="upload" />{pending ? "Importing…" : "Import Invoices"}
        </button>
      </div>
    </form>
  );
}
