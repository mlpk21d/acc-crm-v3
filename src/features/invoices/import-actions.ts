"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/features/auth/session";
import { persistImportedInvoices } from "./data";
import { invoiceImportMaxBytes, parseInvoiceCsv } from "./import-csv";

export async function importInvoices(form: FormData) {
  const actor = await requireAdmin("invoices:write");
  const file = form.get("file");
  if (!(file instanceof File) || !/\.csv$/i.test(file.name) || !file.size || file.size > invoiceImportMaxBytes) {
    return { error: "Choose a nonempty CSV file, up to 5 MB." };
  }

  let rows;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    rows = parseInvoiceCsv(text);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unable to read the CSV file." };
  }

  let result;
  try {
    result = await persistImportedInvoices(rows, actor.id);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return { error: "A source ID belongs to a different invoice number. No invoices were added." };
    }
    return { error: "Unable to import the invoice file. No invoices were added." };
  }
  revalidatePath("/invoices");
  return result;
}
