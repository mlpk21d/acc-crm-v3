import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { requireAdmin } from "@/features/auth/session";
import { InvoiceImporter } from "@/features/invoices/invoice-importer";

export default async function InvoiceImportPage() {
  await requireAdmin("invoices:write");
  return (
    <section className="invoice-page">
      <Link href="/invoices" className="invoice-back"><ButtonIcon kind="arrow-left" />Back to Invoices</Link>
      <div className="page-heading"><div><h1>Import Invoices</h1><p>Import a legacy ACC CRM invoice CSV.</p></div></div>
      <InvoiceImporter />
    </section>
  );
}
