import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { Metadata } from "next";
import { cache } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { can, isAdministrator } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { deleteInvoice } from "@/features/invoices/actions";
import { getInvoice } from "@/features/invoices/data";
import { InvoiceDocument } from "@/features/invoices/invoice-document";
import { InvoicePrintButton } from "@/features/invoices/print-button";
import { invoicePdfTitle } from "@/features/invoices/model";

const getPrintableInvoice = cache(async (invoiceId: string) => {
  await requirePermission("invoices:read");
  if (!z.uuid().safeParse(invoiceId).success) notFound();
  const invoice = await getInvoice(invoiceId);
  if (!invoice) notFound();
  return invoice;
});

export async function generateMetadata({ params }: { params: Promise<{ invoiceId: string }> }): Promise<Metadata> {
  const { invoiceId } = await params;
  const invoice = await getPrintableInvoice(invoiceId);
  return { title: { absolute: invoicePdfTitle(invoice.projectName, invoice.number) } };
}

export default async function InvoiceDetailPage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const user = await requirePermission("invoices:read");
  const { invoiceId } = await params;
  const invoice = await getPrintableInvoice(invoiceId);
  const editable = can(user, "invoices:write");

  return (
    <section className="invoice-page invoice-print-page">
      <div className="invoice-detail-bar">
        <Link href="/invoices" className="invoice-back"><ButtonIcon kind="arrow-left" />Back to Invoices</Link>
        <div className="invoice-toolbar">
          <InvoicePrintButton />
          {editable && <Link href={`/invoices/${invoice.id}/edit`} className="invoice-button"><ButtonIcon kind="edit" />Edit</Link>}
          {editable && isAdministrator(user.role) && <DeleteRecordButton id={invoice.id} label="Delete" action={deleteInvoice}
            confirmation={`Delete invoice #${invoice.number}?`} returnTo="/invoices" />}
        </div>
      </div>
      <InvoiceDocument invoice={invoice} />
    </section>
  );
}
