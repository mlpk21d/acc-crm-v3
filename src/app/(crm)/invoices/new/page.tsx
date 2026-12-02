import { randomUUID } from "node:crypto";

import { requirePermission } from "@/features/auth/session";
import { getInvoiceSettings } from "@/features/invoices/data";
import { InvoiceForm } from "@/features/invoices/invoice-form";
import { emptyParty, invoiceToday } from "@/features/invoices/model";

export default async function CreateInvoicePage() {
  await requirePermission("invoices:write");
  const settings = await getInvoiceSettings();
  return <InvoiceForm initial={{
    ...settings, id: randomUUID(), revision: 0, projectName: "", status: "draft", invoiceDate: invoiceToday(),
    billTo: emptyParty, items: [{ description: "", amount: "" }], payments: [], notes: "",
    manualTotal: "", originalAmountDue: "", requestType: "full", percentage: "", alreadyPaid: "0",
  }} />;
}
