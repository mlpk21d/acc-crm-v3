import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import { contactCommentHtml } from "./comment-html.ts";
import type { ContactImportRow } from "./import-csv.ts";

const optionCategories = ["type", "status", "region"] as const;
type OptionCategory = (typeof optionCategories)[number];
type ContactOption = { category: OptionCategory; value: string; label: string; sort_order: number };
const optionKey = (category: OptionCategory, value: string) => `${category}:${value}`;

async function resolveContactOptions(client: PoolClient, rows: ContactImportRow[]) {
  // Keep option lookup and insertion consistent with other imports and Settings edits.
  await client.query("LOCK TABLE public.crm_settings_options IN SHARE ROW EXCLUSIVE MODE");
  const { rows: options } = await client.query<ContactOption>(`
    SELECT category, value, label, sort_order
    FROM public.crm_settings_options
    WHERE category = ANY($1::text[])
    ORDER BY active DESC, sort_order, value
  `, [optionCategories]);
  const exactValues = new Set<string>();
  const values = new Map<string, string>();
  const labels = new Map<string, string>();
  const sortOrders = new Map<OptionCategory, number>();

  for (const option of options) {
    exactValues.add(optionKey(option.category, option.value));
    const valueKey = optionKey(option.category, option.value.toLowerCase());
    const labelKey = optionKey(option.category, option.label.toLowerCase());
    if (!values.has(valueKey)) values.set(valueKey, option.value);
    if (!labels.has(labelKey)) labels.set(labelKey, option.value);
    sortOrders.set(option.category, Math.max(sortOrders.get(option.category) ?? option.sort_order, option.sort_order));
  }

  const missing: ContactOption[] = [];
  const resolved = rows.map((row) => {
    const updated = { ...row };
    for (const category of optionCategories) {
      const name = row[category];
      if (!name || exactValues.has(optionKey(category, name))) continue;

      const key = optionKey(category, name.toLowerCase());
      const existing = values.get(key) ?? labels.get(key);
      if (existing !== undefined) {
        updated[category] = existing;
        continue;
      }

      const sortOrder = (sortOrders.get(category) ?? 0) + 1;
      sortOrders.set(category, sortOrder);
      missing.push({ category, value: name, label: name, sort_order: sortOrder });
      values.set(key, name);
    }
    return updated;
  });

  if (missing.length) {
    await client.query(`
      INSERT INTO public.crm_settings_options (category, value, label, color, sort_order)
      SELECT category, value, label, CASE WHEN category = 'status' THEN '#e5e7eb' END, sort_order
      FROM jsonb_to_recordset($1::jsonb) AS options(category text, value text, label text, sort_order integer)
    `, [JSON.stringify(missing)]);
  }
  return resolved;
}

// The caller owns the transaction so a conflict rolls back the entire file.
export async function importContactRows(client: PoolClient, actorId: string, rows: ContactImportRow[]) {
  const resolved = await resolveContactOptions(client, rows);
  const input = resolved.map((row) => ({
    ...row,
    id: row.id || randomUUID(),
    comment: contactCommentHtml(row.comment),
  }));
  const { rowCount, rows: written } = await client.query<{ id: string }>(`
    INSERT INTO public.contacts AS existing (
      id, contact_type, company_name, region, location, type, phone, phone_2, email, website,
      status, contacted, last_contacted_date, comment, created_by, updated_by
    )
    SELECT id, 'business', company_name, nullif(region, ''), nullif(location, ''), nullif(type, ''),
      nullif(phone, ''), nullif(phone_2, ''), nullif(email, ''), nullif(website, ''),
      nullif(status, ''), contacted, nullif(last_contacted_date, '')::timestamptz, nullif(comment, ''), $2, $2
    FROM jsonb_to_recordset($1::jsonb) AS incoming (
      id uuid, company_name text, region text, location text, type text, phone text, phone_2 text,
      email text, website text, status text, contacted boolean, last_contacted_date text, comment text
    )
    ORDER BY id
    ON CONFLICT (id) DO UPDATE SET
      company_name = excluded.company_name, region = excluded.region, location = excluded.location,
      type = excluded.type, phone = excluded.phone, phone_2 = excluded.phone_2,
      email = excluded.email,
      website = CASE WHEN existing.id = ANY($3::uuid[]) THEN existing.website ELSE excluded.website END,
      status = excluded.status,
      contacted = excluded.contacted, last_contacted_date = excluded.last_contacted_date,
      comment = excluded.comment, updated_by = excluded.updated_by, updated_at = now()
    WHERE existing.deleted_at IS NULL
    RETURNING id
  `, [JSON.stringify(input), actorId, input.filter((row) => row.website === null).map(({ id }) => id)]);

  if (rowCount !== input.length) {
    const savedIds = new Set(written.map(({ id }) => id));
    const conflict = input.find(({ id }) => !savedIds.has(id));
    return { count: 0, conflictLine: conflict?.line ?? null };
  }
  return { count: input.length, conflictLine: null };
}
