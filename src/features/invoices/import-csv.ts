import { z } from "zod";
import { csvRecords } from "../../lib/csv-records.ts";
import { amountDecimal, invoiceAmounts, moneyPattern, type InvoiceDraft } from "./model.ts";
import { invoiceSchema } from "./validation.ts";

const headers = [
  "invoice_number", "source_id", "invoice_date", "updated_date", "status", "project_name",
  "invoice_total", "manual_total", "original_amount_due", "request_type", "request_percentage",
  "amount_already_paid", "company_json", "bill_to_json", "items_json", "payments_json", "notes_json", "logo",
] as const;
export const invoiceImportMaxBytes = 5 * 1024 * 1024;
export type InvoiceImportRow = { number: string; updatedDate: string; draft: InvoiceDraft };

export function parseInvoiceCsv(csv: string): InvoiceImportRow[] {
  const [header, ...records] = csvRecords(csv, 1000, "invoices");
  if (!header || !records.length) throw new Error("Choose a CSV containing at least one invoice.");
  const columns = header.values.map((value) => value.trim().toLowerCase());
  const missing = headers.filter((name) => !columns.includes(name));
  if (missing.length) throw new Error(`Missing required columns: ${missing.join(", ")}.`);
  if (new Set(columns).size !== columns.length) throw new Error("CSV headers must not be repeated.");

  const positions = Object.fromEntries(headers.map((name) => [name, columns.indexOf(name)])) as Record<(typeof headers)[number], number>;
  const ids = new Set<string>();
  const numbers = new Set<string>();
  return records.map(({ line, values }) => {
    const fail = (message: string): never => { throw new Error(`CSV line ${line}: ${message}`); };
    if (values.length !== columns.length) fail(`Expected ${columns.length} columns, received ${values.length}.`);
    const get = (name: (typeof headers)[number]) => values[positions[name]].trim();
    const json = (name: "company_json" | "bill_to_json" | "items_json" | "payments_json" | "notes_json"): unknown => {
      try { return JSON.parse(get(name)); } catch { return fail(`Invalid JSON in ${name}.`); }
    };
    const number = get("invoice_number");
    if (!/^\d{1,24}$/.test(number)) fail("Invoice number must contain 1–24 digits.");
    if (numbers.has(number)) fail("Invoice number is repeated in this file.");
    numbers.add(number);
    const updatedDate = get("updated_date");
    if (!z.iso.date().safeParse(updatedDate).success) fail("Invalid updated date.");
    const logo = get("logo");
    if (logo !== "default" && logo !== "none") fail("Logo must be default or none.");
    const parsed = invoiceSchema.safeParse({
      id: get("source_id").toLowerCase(), revision: 0,
      projectName: get("project_name"), status: get("status"), invoiceDate: get("invoice_date"),
      company: json("company_json"), billTo: json("bill_to_json"), items: json("items_json"),
      payments: json("payments_json"), notes: json("notes_json"), logoId: null, useDefaultLogo: logo === "default",
      manualTotal: get("manual_total"), originalAmountDue: get("original_amount_due"),
      requestType: get("request_type"), percentage: get("request_percentage"), alreadyPaid: get("amount_already_paid"),
    });
    if (!parsed.success) {
      const [issue] = parsed.error.issues;
      return fail(`${issue.path.join(" / ")} — ${issue.message}`);
    }
    if (ids.has(parsed.data.id)) fail("Source ID is repeated in this file.");
    ids.add(parsed.data.id);
    const total = get("invoice_total");
    if (!moneyPattern.test(total) || Number(amountDecimal(invoiceAmounts(parsed.data).total)) !== Number(total)) {
      fail("Invoice total does not match its line items or manual total.");
    }
    if (JSON.stringify(parsed.data).includes("\\u0000")) fail("Remove the invalid control character.");
    return { number, updatedDate, draft: parsed.data };
  });
}
