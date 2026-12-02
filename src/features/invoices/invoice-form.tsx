"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { saveInvoice } from "./actions";
import { formatMoney, invoiceAmounts, invoiceLogo, invoiceStatuses, invoiceStatusLabels, type InvoiceDraft } from "./model";
import { InvoiceLogo, InvoicePartyFields } from "./party-fields";

export function InvoiceForm({ initial, number }: { initial: InvoiceDraft; number?: string }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const back = number ? `/invoices/${draft.id}` : "/invoices";
  const { itemized, total, due, alreadyPaid } = invoiceAmounts(draft);
  const percentage = draft.requestType === "percentage";

  function set<K extends keyof InvoiceDraft>(key: K, value: InvoiceDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await saveInvoice(draft);
        if (result.error) setError(result.error);
        else router.push(`/invoices/${draft.id}`);
      } catch {
        setError("Unable to save the invoice. Try again.");
      }
    });
  }

  return (
    <section className="invoice-page">
      <Link href={back} className="invoice-back"><ButtonIcon kind="arrow-left" />Back</Link>
      <div className="page-heading"><div><h1>{number ? "Edit Invoice" : "Create Invoice"}</h1>{number && <p>Invoice #{number}</p>}</div></div>
      <form onSubmit={submit} className="invoice-form">
        <fieldset disabled={pending} className="invoice-form-body">
          <div className="content-card invoice-panel invoice-grid-four">
            <label><span>Project Name <b>*</b></span><input required maxLength={200} value={draft.projectName} onChange={(e) => set("projectName", e.currentTarget.value)} /></label>
            <label>Status<select value={draft.status} onChange={(e) => set("status", e.currentTarget.value as InvoiceDraft["status"])}>{invoiceStatuses.map((status) => <option key={status} value={status}>{invoiceStatusLabels[status]}</option>)}</select></label>
            <label>Invoice Number<input value={number ?? "Auto on save"} readOnly className="invoice-readonly" /></label>
            <label><span>Invoice Date <b>*</b></span><input type="date" required value={draft.invoiceDate} onChange={(e) => set("invoiceDate", e.currentTarget.value)} /></label>
          </div>

          <div className="invoice-grid-two">
            <section className="content-card invoice-panel">
              <h2 className="invoice-from-heading"><InvoiceLogo src={invoiceLogo(draft)} />Company Information (From)</h2>
              <InvoicePartyFields values={draft.company} onChange={(company) => set("company", company)} />
            </section>
            <section className="content-card invoice-panel">
              <h2>Bill To</h2>
              <InvoicePartyFields values={draft.billTo} onChange={(billTo) => set("billTo", billTo)} billing />
            </section>
          </div>

          <div className="invoice-items-and-notes">
            <section className="content-card invoice-panel">
              <header className="invoice-panel-header">
                <h2>Line Items</h2>
                <button type="button" className="invoice-button" disabled={draft.items.length >= 200} onClick={() => set("items", [...draft.items, { description: "", amount: "" }])}><ButtonIcon kind="add" />Add Item</button>
              </header>
              <div className="invoice-adjustments">
                {draft.items.map((item, index) => (
                  <div className="invoice-item-row" key={index}>
                    <span className="invoice-item-number">{index + 1}</span>
                    <input required maxLength={1000} placeholder="Description" aria-label={`Item ${index + 1} description`} value={item.description}
                      onChange={(e) => set("items", draft.items.map((row, i) => i === index ? { ...row, description: e.target.value } : row))} />
                    <input type="number" min="0" step="0.01" placeholder="Amount" aria-label={`Item ${index + 1} amount`} value={item.amount}
                      onChange={(e) => set("items", draft.items.map((row, i) => i === index ? { ...row, amount: e.target.value } : row))} />
                    <button className="invoice-remove" type="button" disabled={draft.items.length === 1} aria-label="Remove item" title="Remove item"
                      onClick={() => set("items", draft.items.filter((_, i) => i !== index))}><ButtonIcon kind="close" /></button>
                  </div>
                ))}
              </div>
              {!itemized && <label className="invoice-manual">Manual Total<input type="number" min="0.01" step="0.01" required value={draft.manualTotal} onChange={(e) => set("manualTotal", e.currentTarget.value)} />
                <small>No itemized amounts entered. Enter the total being invoiced.</small>
              </label>}
              <div className="invoice-subtotal"><span>Total</span><strong>{formatMoney(total)}</strong></div>
            </section>
            <section className="content-card invoice-panel">
              <label><span className="invoice-label-heading">Additional Message / Notes</span>
                <textarea rows={4} maxLength={5000} value={draft.notes} onChange={(e) => set("notes", e.currentTarget.value)} /></label>
            </section>
          </div>

          <section className="content-card invoice-panel">
            <label><span className="invoice-label-heading">Original Amount Due</span>
              <small>Optional. For display only. This does not affect the amount due.</small>
              <input type="number" min="0" step="0.01" value={draft.originalAmountDue} onChange={(e) => set("originalAmountDue", e.currentTarget.value)} />
            </label>
          </section>

          <section className="content-card invoice-panel">
            <header className="invoice-panel-header">
              <div><h2>Payments</h2><small>Record payments made by the client. These are displayed on the invoice.</small></div>
              <button type="button" className="invoice-button" disabled={draft.payments.length >= 200}
                onClick={() => set("payments", [...draft.payments, { date: "", amount: "", note: "" }])}><ButtonIcon kind="add" />Add Payment</button>
            </header>
            {!draft.payments.length && <small>No payments recorded.</small>}
            <div className="invoice-adjustments">
              {draft.payments.map((payment, index) => (
                <div className="invoice-payment-row" key={index}>
                  <input type="date" aria-label={`Payment ${index + 1} date`} value={payment.date}
                    onChange={(e) => set("payments", draft.payments.map((row, i) => i === index ? { ...row, date: e.target.value } : row))} />
                  <input type="number" min="0" step="0.01" required placeholder="Amount" aria-label={`Payment ${index + 1} amount`} value={payment.amount}
                    onChange={(e) => set("payments", draft.payments.map((row, i) => i === index ? { ...row, amount: e.target.value } : row))} />
                  <input aria-label={`Payment ${index + 1} note`} maxLength={1000} placeholder="Note" value={payment.note}
                    onChange={(e) => set("payments", draft.payments.map((row, i) => i === index ? { ...row, note: e.target.value } : row))} />
                  <button type="button" className="invoice-remove" aria-label="Remove payment" title="Remove payment"
                    onClick={() => set("payments", draft.payments.filter((_, i) => i !== index))}><ButtonIcon kind="close" /></button>
                </div>
              ))}
            </div>
          </section>

          <section className="content-card invoice-panel">
            <h2>Payment Request</h2>
            <div className="invoice-grid-three">
              <label>Payment Request Type<select value={draft.requestType} onChange={(e) => set("requestType", e.currentTarget.value as InvoiceDraft["requestType"])}>
                <option value="full">Full Amount</option><option value="percentage">Percentage of Total</option>
              </select></label>
              {percentage && <label>Payment Percentage (%)<input type="number" min="0.01" max="100" step="0.01" required value={draft.percentage}
                onChange={(e) => set("percentage", e.currentTarget.value)} /></label>}
              <label>Amount Already Paid<input type="number" min="0" step="0.01" value={draft.alreadyPaid}
                onChange={(e) => set("alreadyPaid", e.currentTarget.value)} /></label>
            </div>
            <div className="invoice-grid-three invoice-estimates">
              <div><small>Invoice Total</small><strong>{formatMoney(total)}</strong></div>
              <div><small>Amount Already Paid</small><strong>{formatMoney(alreadyPaid)}</strong></div>
              <div><small>{percentage ? `Payment Requested (${Number(draft.percentage)}%)` : "Amount Due"}</small><strong>{formatMoney(due)}</strong></div>
            </div>
          </section>
        </fieldset>
        {error && <p role="alert" className="contact-form-error">{error}</p>}
        <div className="invoice-form-actions">
          <Link href={back} className="invoice-button"><ButtonIcon kind="close" />Cancel</Link>
          <button type="submit" className="invoice-button primary" disabled={pending}><ButtonIcon kind="save" />
            {pending ? "Saving…" : number ? "Save Changes" : "Create Invoice"}
          </button>
        </div>
      </form>
    </section>
  );
}
