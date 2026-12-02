import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import { contactCommentHtml } from "./comment-html.ts";
import type { ContactImportRow } from "./import-csv.ts";

// The caller owns the transaction so a conflict rolls back the entire file.
export async function importContactRows(client: PoolClient, actorId: string, rows: ContactImportRow[]) {
  const input = rows.map((row) => ({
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
      email = excluded.email, website = excluded.website, status = excluded.status,
      contacted = excluded.contacted, last_contacted_date = excluded.last_contacted_date,
      comment = excluded.comment, updated_by = excluded.updated_by, updated_at = now()
    WHERE existing.deleted_at IS NULL
    RETURNING id
  `, [JSON.stringify(input), actorId]);

  if (rowCount !== input.length) {
    const savedIds = new Set(written.map(({ id }) => id));
    const conflict = input.find(({ id }) => !savedIds.has(id));
    return { count: 0, conflictLine: conflict?.line ?? null };
  }
  return { count: input.length, conflictLine: null };
}
