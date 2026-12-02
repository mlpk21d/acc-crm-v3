import "server-only";
import { getDbPool } from "@/lib/db";
import type { ContactFilters } from "./filter-model";

export type Contact = {
  id: string; contact_type: "person" | "business"; first_name: string | null;
  last_name: string | null; company_name: string | null; email: string | null;
  phone: string | null;
  region: string | null; type: string | null; location: string | null;
  phone_2: string | null; website: string | null; status: string | null;
  contacted: boolean; last_contacted_date: string | null; comment: string | null;
};

const pageSize = 15;
const literalSearch = (value: string) => value.replace(/[\\%_]/g, "\\$&");

export async function listContacts(filters: ContactFilters, requestedPage: number) {
  const contacted = filters.contacted === "yes" ? true : filters.contacted === "no" ? false : null;
  const result = await getDbPool().query<Contact & {
    total: number; page: number; status_label: string | null; status_color: string | null;
  }>(
    `WITH matches AS (
       SELECT id, company_name FROM public.contacts WHERE deleted_at IS NULL
         AND ($1 = '' OR company_name ILIKE '%' || $1 || '%' OR first_name ILIKE '%' || $1 || '%'
           OR last_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
         AND ($2 = '' OR company_name ILIKE '%' || $2 || '%')
         AND ($3 = '' OR location ILIKE '%' || $3 || '%')
         AND ($4 = '' OR region = $4)
         AND ($5 = '' OR type = $5)
         AND ($6 = '' OR status = $6)
         AND ($7::boolean IS NULL OR contacted = $7)
         AND ($8::date IS NULL OR last_contacted_date >= ($8::date::timestamp AT TIME ZONE 'America/New_York'))
         AND ($9::date IS NULL OR last_contacted_date < (($9::date + 1)::timestamp AT TIME ZONE 'America/New_York'))
     ), stats AS (
       SELECT count(*)::integer AS total,
         LEAST($10::integer, GREATEST(1, CEIL(count(*)::numeric / $11::integer)::integer)) AS page
       FROM matches
     ), page_rows AS (
       SELECT id, company_name FROM matches
       ORDER BY company_name ASC NULLS LAST, id ASC
       LIMIT $11 OFFSET (SELECT (page - 1) * $11 FROM stats)
     )
     SELECT c.id, c.contact_type, c.first_name, c.last_name, c.company_name, c.email,
       c.phone, c.region, c.type, c.location, c.phone_2, c.website, c.status,
       c.contacted, c.last_contacted_date, c.comment, stats.total, stats.page,
       COALESCE(setting.label, c.status) AS status_label, setting.color AS status_color
     FROM stats LEFT JOIN page_rows p ON true LEFT JOIN public.contacts c ON c.id = p.id
     LEFT JOIN public.crm_settings_options setting ON setting.category = 'status' AND setting.value = c.status
     ORDER BY p.company_name ASC NULLS LAST, p.id ASC`,
    [literalSearch(filters.search), literalSearch(filters.company), literalSearch(filters.location),
      filters.region, filters.type, filters.status, contacted,
      filters.from || null, filters.to || null, requestedPage, pageSize],
  );
  const { total, page } = result.rows[0];
  return { rows: result.rows.filter((row) => row.id), total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getContactFilterOptions(): Promise<ContactDropdownOptions> {
  const [result, options] = await Promise.all([
    getDbPool().query<{ regions: string[]; types: string[]; statuses: string[] }>(`SELECT
      ARRAY(SELECT DISTINCT region FROM public.contacts WHERE deleted_at IS NULL AND nullif(region, '') IS NOT NULL ORDER BY region) AS regions,
      ARRAY(SELECT DISTINCT type FROM public.contacts WHERE deleted_at IS NULL AND nullif(type, '') IS NOT NULL ORDER BY type) AS types,
      ARRAY(SELECT DISTINCT status FROM public.contacts WHERE deleted_at IS NULL AND nullif(status, '') IS NOT NULL ORDER BY status) AS statuses`),
    getContactDropdownOptions(),
  ]);
  const { regions, types, statuses } = result.rows[0];
  const storedValues = { region: regions, type: types, status: statuses };
  for (const category of ["region", "type", "status"] as const) {
    const configured = new Set(options[category].map(({ value }) => value));
    options[category].push(...storedValues[category]
      .filter((value) => !configured.has(value))
      .map((value) => ({ value, label: value })));
  }
  return options;
}

export async function getContact(id: string): Promise<Contact | null> {
  const result = await getDbPool().query<Contact>(
    `SELECT id, contact_type, first_name, last_name, company_name, email,
       phone, region, type, location, phone_2, website, status,
       contacted, last_contacted_date, comment
     FROM public.contacts WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  return result.rows[0] ?? null;
}

export type ContactDropdownOptions = Record<"type" | "region" | "status", { value: string; label: string }[]>;

export async function getContactDropdownOptions(): Promise<ContactDropdownOptions> {
  const result = await getDbPool().query<{ category: "type" | "region" | "status"; value: string; label: string }>(
    "SELECT category, value, label FROM public.crm_settings_options WHERE category = ANY($1::text[]) AND active = true ORDER BY category, sort_order, label",
    [["type", "region", "status"]],
  );
  const options: ContactDropdownOptions = { type: [], region: [], status: [] };
  for (const row of result.rows) options[row.category].push({ value: row.value, label: row.label });
  return options;
}
