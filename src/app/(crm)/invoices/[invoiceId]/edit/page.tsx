import { notFound } from "next/navigation";
import { z } from "zod";

import { requirePermission } from "@/features/auth/session";
import { getInvoice } from "@/features/invoices/data";
import { InvoiceForm } from "@/features/invoices/invoice-form";

export default async function EditInvoicePage({ params }: { params: Promise<{ invoiceId: string }> }) {
  await requirePermission("invoices:write");
  const { invoiceId } = await params;
  if (!z.uuid().safeParse(invoiceId).success) notFound();
  const invoice = await getInvoice(invoiceId);
  if (!invoice) notFound();
  return <InvoiceForm initial={invoice} number={invoice.number} />;
}
