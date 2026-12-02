import { z } from "zod";

import { csvRecords } from "../../lib/csv-records.ts";
import { contactSchema, contactWebsiteSchema } from "./validation.ts";

const columns = {
  id: "ID",
  company_name: "Company Name",
  region: "Region",
  location: "Location",
  type: "Type",
  phone: "Phone",
  phone_2: "Phone 2",
  email: "Email",
  website: "Website",
  status: "Status",
  contacted: "Contacted",
  last_contacted_date: "Last Contacted Date",
  comment: "Comment",
} as const;

type CsvFields = Record<keyof typeof columns, string>;
export const contactCsvHeaders = Object.values(columns);
export const contactCsvMaxBytes = 5 * 1024 * 1024;

export type ContactImportRow = Omit<CsvFields, "contacted" | "website"> & { line: number; contacted: boolean; website: string | null };

const idSchema = z.uuid();
const dateSchema = z.iso.datetime({ offset: true });

export function parseContactCsv(text: string): ContactImportRow[] {
  const [header, ...records] = csvRecords(text, 20000, "contacts");
  if (!header) throw new Error("The CSV file is empty.");
  const headers = header.values.map((value) => value.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) throw new Error("CSV headers must not be repeated.");
  const missing = contactCsvHeaders.filter((name) => !headers.includes(name.toLowerCase()));
  if (missing.length) throw new Error(`Missing required CSV headers: ${missing.join(", ")}.`);
  if (!records.length) throw new Error("The CSV must contain at least one contact.");

  const positions = Object.entries(columns).map(([key, label]) => [key, headers.indexOf(label.toLowerCase())] as const);
  const seen = new Set<string>();
  return records.map(({ values, line }) => {
    const fail = (message: string): never => { throw new Error(`CSV line ${line}: ${message}`); };
    if (values.length !== headers.length) fail(`Expected ${headers.length} fields, received ${values.length}.`);
    if (values.some((value) => value.includes("\0"))) fail("Remove the invalid control character.");
    const row = Object.fromEntries(positions.map(([key, index]) => [key, values[index].trim()])) as CsvFields;
    row.id = row.id.toLowerCase();
    if (row.id) {
      if (!idSchema.safeParse(row.id).success) fail("ID must be a UUID or blank.");
      if (seen.has(row.id)) fail("ID is repeated in this file.");
      seen.add(row.id);
    }

    if (!row.company_name) fail("Company Name is required.");
    const candidate = row.website.replace(/^https?:\/\//i, (scheme) => scheme.toLowerCase());
    // A malformed web address is optional legacy data. Other URL schemes still fail validation.
    const website = /^https?:\/\//.test(candidate) && !contactWebsiteSchema.safeParse(candidate).success ? null : candidate;
    const contact = contactSchema.safeParse({ ...row, website: website ?? "", contact_type: "business", first_name: "", last_name: "" });
    if (!contact.success) {
      const field = contact.error.issues[0].path[0] as keyof typeof columns;
      fail(`Check the value in ${columns[field]}.`);
    }

    const contacted = row.contacted.toLowerCase();
    if (!["yes", "no", "true", "false"].includes(contacted)) fail("Contacted must be Yes or No.");
    if (row.last_contacted_date && !dateSchema.safeParse(row.last_contacted_date).success) {
      fail("Last Contacted Date must be an ISO timestamp with a time zone or blank.");
    }
    return { ...row, website, line, contacted: contacted === "yes" || contacted === "true" };
  });
}
