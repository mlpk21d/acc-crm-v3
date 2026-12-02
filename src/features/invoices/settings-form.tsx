"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { saveInvoiceSettings } from "./actions";
import { invoiceLogo, type InvoiceSettings } from "./model";
import { InvoiceLogo, InvoicePartyFields } from "./party-fields";

export function InvoiceSettingsForm({ initial }: { initial: InvoiceSettings }) {
  const [company, setCompany] = useState(initial.company);
  const [savedLogo, setSavedLogo] = useState(invoiceLogo(initial));
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [removeLogo, setRemoveLogo] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  }, [preview]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    if (file) data.set("logo", file);
    if (removeLogo) data.set("removeLogo", "yes");
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        const result = await saveInvoiceSettings(data);
        if (result.error) {
          setError(result.error);
        } else {
          setSavedLogo(result.logo ?? null);
          setFile(undefined);
          setPreview(undefined);
          setRemoveLogo(false);
          setMessage("Invoice settings saved.");
        }
      } catch {
        setError("Unable to save invoice settings. Try again.");
      }
    });
  }

  const shownLogo = removeLogo ? null : preview ?? savedLogo;
  return (
    <form onSubmit={submit} className="invoice-form invoice-settings">
      <fieldset disabled={pending} className="invoice-form-body">
        <section className="content-card invoice-panel">
          <h2>Company Logo</h2>
          <div className="invoice-logo-settings">
            <div className="invoice-logo-preview">{shownLogo ? <InvoiceLogo src={shownLogo} /> : <span>No logo</span>}</div>
            <div>
              <div className="invoice-toolbar">
                <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif" onChange={(event) => {
                  const chosen = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (!chosen) return;
                  setError("");
                  setMessage("");
                  if (chosen.size > 2 * 1024 * 1024) { setError("Choose a logo up to 2 MB."); return; }
                  setFile(chosen);
                  setPreview(URL.createObjectURL(chosen));
                  setRemoveLogo(false);
                }} />
                <button type="button" className="invoice-button" onClick={() => input.current?.click()}><ButtonIcon kind="upload" />Upload Logo</button>
                {shownLogo && <button type="button" className="invoice-button" onClick={() => {
                  setFile(undefined); setPreview(undefined); setRemoveLogo(true); setMessage("");
                }}><ButtonIcon kind="delete" />Remove</button>}
              </div>
              <small>PNG, JPG, SVG, WebP, or GIF. Max 2 MB. Displayed on saved invoices.</small>
            </div>
          </div>
        </section>
        <section className="content-card invoice-panel">
          <InvoicePartyFields values={company} onChange={setCompany} settings />
        </section>
      </fieldset>
      {error && <p role="alert" className="contact-form-error">{error}</p>}
      {message && <p role="status" className="crm-jk-import-success">{message}</p>}
      <div className="invoice-form-actions"><button type="submit" className="invoice-button primary" disabled={pending}>
        <ButtonIcon kind="save" />{pending ? "Saving…" : "Save Settings"}
      </button></div>
    </form>
  );
}
