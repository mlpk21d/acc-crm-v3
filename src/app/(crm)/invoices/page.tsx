import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { can, isAdministrator } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { deleteInvoice } from "@/features/invoices/actions";
import { listInvoices } from "@/features/invoices/data";
import { formatInvoiceDate, formatInvoiceUpdated, invoiceMoney, invoiceStatusLabels } from "@/features/invoices/model";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requirePermission("invoices:read");
  const requested = Math.max(1, Math.min(10000, Number.parseInt((await searchParams).page ?? "1", 10) || 1));
  const { rows, total, pages, page } = await listInvoices(requested);
  const editable = can(user, "invoices:write");

  return (
    <section className="invoice-page">
      <div className="page-heading">
        <div><h1>Invoices</h1><p>{total} total {total === 1 ? "invoice" : "invoices"}</p></div>
        {editable && <div className="invoice-toolbar">
          {isAdministrator(user.role) && <Link href="/invoices/import" className="invoice-button"><ButtonIcon kind="upload" />Import Invoices</Link>}
          <Link href="/invoices/settings" className="invoice-button"><ButtonIcon kind="settings" />Invoice Settings</Link>
          <Link href="/invoices/new" className="invoice-button primary"><ButtonIcon kind="add" />New Invoice</Link>
        </div>}
      </div>
      <div className="content-card invoice-list-card">
        <table className="contact-table invoice-list-table">
          <thead><tr><th>Invoice #</th><th>Date</th><th>Bill To</th><th>Project</th><th>Status</th><th className="invoice-number-cell">Total</th><th>Updated</th><th className="invoice-number-cell">Actions</th></tr></thead>
          <tbody>
            {rows.map((invoice) => {
              const href = `/invoices/${invoice.id}`;
              return (
                <tr key={invoice.id}>
                  <td><Link href={href}>{invoice.number}</Link></td>
                  <td>{formatInvoiceDate(invoice.invoiceDate)}</td>
                  <td>{invoice.customer}</td>
                  <td>{invoice.projectName}</td>
                  <td><span className={`invoice-badge ${invoice.status}`}>{invoiceStatusLabels[invoice.status]}</span></td>
                  <td className="invoice-number-cell">{invoiceMoney(invoice.total)}</td>
                  <td>{formatInvoiceUpdated(invoice.updatedAt)}</td>
                  <td><div className="invoice-row-actions">
                    <Link href={href} className="invoice-row-action" title="View" aria-label={`View invoice ${invoice.number}`}><ButtonIcon kind="eye" /></Link>
                    {editable && <Link href={href + "/edit"} className="invoice-row-action" title="Edit" aria-label={`Edit invoice ${invoice.number}`}><ButtonIcon kind="edit" /></Link>}
                    {editable && isAdministrator(user.role) && <DeleteRecordButton id={invoice.id} label={`Delete invoice ${invoice.number}`} iconOnly
                      confirmation={`Delete invoice #${invoice.number}?`} action={deleteInvoice} returnTo={page === 1 ? "/invoices" : `/invoices?page=${page}`} />}
                  </div></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={8} className="invoice-empty">No invoices found.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > 0 && <nav aria-label="Invoice pagination" className="invoice-pagination">
        <span>Page {page} of {pages} · {total} {total === 1 ? "invoice" : "invoices"}</span>
        <div className="invoice-toolbar">
          {page > 1 ? <Link className="invoice-button" href={`/invoices?page=${page - 1}`}><ButtonIcon kind="arrow-left" />Previous</Link>
            : <button className="invoice-button" type="button" disabled><ButtonIcon kind="arrow-left" />Previous</button>}
          {page < pages ? <Link className="invoice-button" href={`/invoices?page=${page + 1}`}>Next<ButtonIcon kind="arrow-right" /></Link>
            : <button className="invoice-button" type="button" disabled>Next<ButtonIcon kind="arrow-right" /></button>}
        </div>
      </nav>}
    </section>
  );
}
