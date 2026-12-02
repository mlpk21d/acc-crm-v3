"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can } from "@/features/auth/permissions";
import { requireAdmin } from "@/features/auth/session";
import { getDbPool } from "@/lib/db";
import { contactCsvMaxBytes, parseContactCsv } from "./import-csv";
import { importContactRows } from "./import-data";

type WebsiteWarning = { count: number; lines: number[] };

export async function importContacts(form: FormData): Promise<{
  error: string | null; count: number; websiteWarning?: WebsiteWarning;
}> {
  const user = await requireAdmin("settings:manage");
  if (!can(user, "contacts:write")) redirect("/forbidden");

  const file = form.get("file");
  if (!(file instanceof File) || !/\.csv$/i.test(file.name)) return { error: "Choose a CSV file.", count: 0 };
  if (!file.size || file.size > contactCsvMaxBytes) return { error: "Choose a nonempty CSV file, max 5MB.", count: 0 };

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return { error: "Unable to read the file. Choose a UTF-8 CSV.", count: 0 };
  }

  let rows;
  try {
    rows = parseContactCsv(text);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unable to parse the CSV.", count: 0 };
  }

  try {
    const client = await getDbPool().connect();
    try {
      await client.query("BEGIN");
      const result = await importContactRows(client, user.id, rows);
      if (result.conflictLine !== null) {
        await client.query("ROLLBACK");
        return { error: `CSV line ${result.conflictLine}: This ID belongs to a deleted contact. No contacts were imported.`, count: 0 };
      }
      if (result.count !== rows.length) throw new Error("Import row count mismatch.");
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch {
    return { error: "Unable to import contacts. No contacts were saved. Please try again.", count: 0 };
  }

  revalidatePath("/");
  revalidatePath("/settings");
  revalidatePath("/contacts", "layout");
  const skippedWebsites = rows.filter((row) => row.website === null);
  return {
    error: null,
    count: rows.length,
    ...(skippedWebsites.length > 0 && {
      websiteWarning: { count: skippedWebsites.length, lines: skippedWebsites.slice(0, 10).map(({ line }) => line) },
    }),
  };
}
