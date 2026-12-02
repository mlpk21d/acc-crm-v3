import "server-only";

import type { PoolClient } from "pg";
import { getDbPool } from "@/lib/db";
import { amountDecimal, emptyParty, invoiceAmounts, type Invoice, type InvoiceBrand, type InvoiceDraft, type InvoiceSettings } from "./model";

import type { InvoiceImportRow } from "./import-csv";

export const invoicePageSize = 15;
export async function listInvoices(page: number) {
  const pool = getDbPool();
  const count = await pool.query<{ total: number }>("SELECT count(*)::integer AS total FROM public.invoices WHERE deleted_at IS NULL");
  const total = count.rows[0].total;
  const pages = Math.max(1, Math.ceil(total / invoicePageSize));
  const current = Math.min(page, pages);
  const { rows } = await pool.query<Pick<Invoice, "id" | "number" | "projectName" | "status" | "invoiceDate" | "updatedAt"> &
    { customer: string; total: string }>(`
    SELECT id, invoice_number AS number, project_name AS "projectName", status, invoice_date::text AS "invoiceDate",
      updated_at AS "updatedAt", bill_to->>'name' AS customer, invoice_total::text AS total
    FROM public.invoices WHERE deleted_at IS NULL
    ORDER BY invoice_date DESC, created_at DESC, id DESC LIMIT $1 OFFSET $2
  `, [invoicePageSize, (current - 1) * invoicePageSize]);
  return { rows, total, pages, page: current };
}

export async function getInvoice(id: string): Promise<Invoice | null> {
  const { rows } = await getDbPool().query<Invoice>(`
    SELECT i.id, i.revision, i.invoice_number AS number, i.project_name AS "projectName", i.status,
      i.invoice_date::text AS "invoiceDate", i.company, i.bill_to AS "billTo", i.logo_id AS "logoId",
      i.use_default_logo AS "useDefaultLogo", i.notes, i.updated_at AS "updatedAt",
      coalesce(i.manual_total::text, '') AS "manualTotal", coalesce(i.original_amount_due::text, '') AS "originalAmountDue",
      i.request_type AS "requestType", coalesce(i.request_percentage::text, '') AS percentage, i.amount_already_paid::text AS "alreadyPaid",
      coalesce((SELECT jsonb_agg(jsonb_build_object('description', l.description, 'amount', coalesce(l.amount::text, '')) ORDER BY l.sort_order)
        FROM public.invoice_line_items l WHERE l.invoice_id = i.id), '[]') AS items,
      coalesce((SELECT jsonb_agg(jsonb_build_object('date', coalesce(p.payment_date::text, ''), 'amount', p.amount::text, 'note', p.note) ORDER BY p.sort_order)
        FROM public.invoice_payments p WHERE p.invoice_id = i.id), '[]') AS payments
    FROM public.invoices i WHERE i.id = $1 AND i.deleted_at IS NULL
  `, [id]);
  return rows[0] ?? null;
}

export async function getInvoiceSettings(): Promise<InvoiceSettings> {
  const { rows: [settings] } = await getDbPool().query<InvoiceSettings>(`
    SELECT company, logo_id AS "logoId", use_default_logo AS "useDefaultLogo" FROM public.invoice_settings
  `);
  return { ...settings, company: { ...emptyParty, ...settings.company } };
}

function invoiceArgs(draft: InvoiceDraft, actorId: string) {
  const { itemized, total } = invoiceAmounts(draft);
  return [
    draft.id, draft.projectName, draft.status, draft.invoiceDate, JSON.stringify(draft.company), JSON.stringify(draft.billTo),
    draft.logoId, draft.useDefaultLogo, draft.notes, itemized ? null : draft.manualTotal, amountDecimal(total),
    draft.originalAmountDue || null, draft.requestType, draft.requestType === "percentage" ? draft.percentage : null,
    draft.alreadyPaid || "0", actorId,
  ];
}

function insertInvoice(client: PoolClient, args: ReturnType<typeof invoiceArgs>, source?: InvoiceImportRow) {
  return client.query(`
    INSERT INTO public.invoices (id, project_name, status, invoice_date, company, bill_to, logo_id, use_default_logo,
      notes, manual_total, invoice_total, original_amount_due, request_type, request_percentage,
      amount_already_paid, created_by, updated_by${source ? ", invoice_number, updated_at" : ""})
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16${source ? ",$17,$18::timestamptz" : ""})
    ON CONFLICT (${source ? "invoice_number" : "id"}) DO NOTHING
  `, source ? [...args, source.number, source.updatedDate + "T12:00:00Z"] : args);
}

async function writeInvoiceEntries(client: PoolClient, draft: InvoiceDraft) {
  await client.query(`
    INSERT INTO public.invoice_line_items (invoice_id, sort_order, description, amount)
    SELECT $1, ordinality - 1, value->>'description', nullif(value->>'amount','')::numeric
    FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY
  `, [draft.id, JSON.stringify(draft.items)]);
  await client.query(`
    INSERT INTO public.invoice_payments (invoice_id, sort_order, payment_date, amount, note)
    SELECT $1, ordinality - 1, nullif(value->>'date','')::date, (value->>'amount')::numeric, value->>'note'
    FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY
  `, [draft.id, JSON.stringify(draft.payments)]);
}

export async function persistImportedInvoices(invoices: InvoiceImportRow[], actorId: string) {
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    let imported = 0;
    for (const invoice of [...invoices].sort((a, b) => a.number.localeCompare(b.number))) {
      const { draft } = invoice;
      const inserted = await insertInvoice(client, invoiceArgs(draft, actorId), invoice);
      if (!inserted.rowCount) continue;
      await writeInvoiceEntries(client, draft);
      imported++;
    }
    await client.query("COMMIT");
    return { imported, skipped: invoices.length - imported };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function persistInvoice(draft: InvoiceDraft, actorId: string) {
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const args = invoiceArgs(draft, actorId);

    if (draft.revision === 0) {
      const inserted = await insertInvoice(client, args);
      if (!inserted.rowCount) {
        const retry = await client.query(
          "SELECT id FROM public.invoices WHERE id = $1 AND created_by = $2 AND deleted_at IS NULL",
          [draft.id, actorId],
        );
        await client.query("ROLLBACK");
        return retry.rowCount ? "saved" : "conflict";
      }
    } else {
      const updated = await client.query(`
        UPDATE public.invoices SET project_name=$2, status=$3, invoice_date=$4, company=$5, bill_to=$6,
          logo_id=$7, use_default_logo=$8, notes=$9, manual_total=$10, invoice_total=$11, original_amount_due=$12,
          request_type=$13, request_percentage=$14, amount_already_paid=$15, updated_by=$16, updated_at=now(), revision=revision+1
        WHERE id=$1 AND revision=$17 AND deleted_at IS NULL
      `, [...args, draft.revision]);
      if (!updated.rowCount) {
        await client.query("ROLLBACK");
        return "conflict";
      }
      await client.query("DELETE FROM public.invoice_line_items WHERE invoice_id=$1", [draft.id]);
      await client.query("DELETE FROM public.invoice_payments WHERE invoice_id=$1", [draft.id]);
    }

    await writeInvoiceEntries(client, draft);
    await client.query("COMMIT");
    return "saved";
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function persistInvoiceSettings(company: InvoiceSettings["company"], image: Buffer | null, removeLogo: boolean) {
  const { rows: [brand] } = await getDbPool().query<InvoiceBrand>(`
    WITH uploaded AS (
      INSERT INTO public.invoice_logos (image) SELECT $2::bytea WHERE $2 IS NOT NULL
      RETURNING id
    )
    UPDATE public.invoice_settings
    SET company = $1,
      logo_id = CASE WHEN $2 IS NOT NULL THEN (SELECT id FROM uploaded) WHEN $3 THEN NULL ELSE logo_id END,
      use_default_logo = CASE WHEN $2 IS NOT NULL OR $3 THEN false ELSE use_default_logo END
    RETURNING logo_id AS "logoId", use_default_logo AS "useDefaultLogo"
  `, [JSON.stringify(company), image, removeLogo]);
  return brand;
}
