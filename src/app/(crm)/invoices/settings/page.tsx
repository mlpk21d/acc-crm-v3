import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { requirePermission } from "@/features/auth/session";
import { getInvoiceSettings } from "@/features/invoices/data";
import { InvoiceSettingsForm } from "@/features/invoices/settings-form";

export default async function SettingsPage() {
  await requirePermission("invoices:write");
  const settings = await getInvoiceSettings();
  return (
    <section className="invoice-page">
      <Link href="/invoices" className="invoice-back"><ButtonIcon kind="arrow-left" />Back to Invoices</Link>
      <div className="page-heading"><div><h1>Invoice Settings</h1><p>Default company information for new invoices</p></div></div>
      <InvoiceSettingsForm initial={settings} />
    </section>
  );
}
