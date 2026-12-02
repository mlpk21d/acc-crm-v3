import "server-only";

import type { PoolClient } from "pg";
import { getDbPool } from "@/lib/db";
import { checklistFields } from "./data";
import type { ProjectImportRow } from "./import-csv";

type Room = ProjectImportRow["rooms"][number];

async function resolveContact(client: PoolClient, row: ProjectImportRow, canReadContacts: boolean) {
  if (!row.contact_linked || !canReadContacts) return null;
  const { rows } = await client.query<{ id: string }>(`
    SELECT id FROM public.contacts
    WHERE deleted_at IS NULL
      AND (lower(trim(company_name)) = lower($1)
           OR lower(trim(concat_ws(' ', first_name, last_name))) = lower($1))
      AND ($2 = '' OR $2 IN (regexp_replace(phone, '[^0-9]', '', 'g'),
        regexp_replace(phone_2, '[^0-9]', '', 'g')))
    LIMIT 2 FOR SHARE
  `, [row.project_contact_name, row.project_contact_phone.replace(/\D/g, "")]);
  return rows.length === 1 ? rows[0].id : null;
}

async function insertRoom(client: PoolClient, projectId: string, room: Room, position: number) {
  const { rows: [saved] } = await client.query<{ id: string }>(`
    INSERT INTO public.project_rooms
      (project_id, room_name, enabled, sort_order, door_style, drawer_style, species, finish, construction, manufacturer)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING id
  `, [projectId, room.room_name, room.enabled, position, room.door_style || null, room.drawer_style || null,
    room.species || null, room.finish || null, room.construction || null, room.manufacturer || null]);
  await client.query(`
    INSERT INTO public.project_room_financials (room_id, room_cost, manufacturer_discount) VALUES ($1, $2, $3)
  `, [saved.id, room.room_cost, room.manufacturer_discount]);

  if (room.jk) {
    await client.query(`
      INSERT INTO public.jk_room_configs (room_id, assembly_count, locked) VALUES ($1, $2, $3)
    `, [saved.id, room.jk.assembly_count, room.jk.locked]);
    for (const [index, item] of room.jk.items.entries()) {
      await client.query(`
        INSERT INTO public.jk_room_cabinet_items (room_id, item, description, hinge_direction,
          unit_price, discounted_price, quantity, custom, sort_order, legacy_discount_basis_points)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [saved.id, item.item, item.description || null, item.hinge_direction, item.unit_price,
        item.discounted_price, item.quantity, item.custom, index + 1, room.jk.discount_basis_points]);
    }
  }
}

function projectStatus(status: string) {
  return /^cancell?ed$/i.test(status) ? "Cancelled" : status;
}

async function resolveProjectStatuses(client: PoolClient, rows: ProjectImportRow[]) {
  // Serialize the lookup and append with other imports and Settings writes.
  await client.query("LOCK TABLE public.crm_settings_options IN SHARE ROW EXCLUSIVE MODE");
  const { rows: options } = await client.query<{ value: string; label: string; sort_order: number }>(`
    SELECT value, label, sort_order FROM public.crm_settings_options
    WHERE category = 'project_status'
    ORDER BY active DESC, sort_order, value
  `);
  const exactValues = new Set(options.map(({ value }) => value));
  const values = new Map<string, string>();
  const labels = new Map<string, string>();
  let sortOrder = 0;
  for (const option of options) {
    const valueKey = option.value.toLowerCase();
    const labelKey = option.label.toLowerCase();
    if (!values.has(valueKey)) values.set(valueKey, option.value);
    if (!labels.has(labelKey)) labels.set(labelKey, option.value);
    sortOrder = Math.max(sortOrder, option.sort_order);
  }

  const missing: { value: string; sort_order: number }[] = [];
  function resolve(input: string) {
    const name = projectStatus(input);
    if (!name || exactValues.has(name)) return name;
    const key = name.toLowerCase();
    const existing = values.get(key) ?? labels.get(key);
    if (existing !== undefined) return existing;
    missing.push({ value: name, sort_order: ++sortOrder });
    values.set(key, name);
    return name;
  }

  const resolved = rows.map((row) => ({ ...row, status: resolve(row.status), next_step: resolve(row.next_step) }));
  if (missing.length) {
    await client.query(`
      INSERT INTO public.crm_settings_options (category, value, label, color, sort_order)
      SELECT 'project_status', value, value, '#e5e7eb', sort_order
      FROM jsonb_to_recordset($1::jsonb) AS options(value text, sort_order integer)
    `, [JSON.stringify(missing)]);
  }
  return { resolved, statusesAdded: missing.length };
}

export async function persistImportedProjects(rows: ProjectImportRow[], actorId: string, canReadContacts: boolean) {
  const result = { imported: 0, skipped: 0, rooms: 0, configurations: 0, unlinked: 0 };
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const { resolved, statusesAdded } = await resolveProjectStatuses(client, rows);
    // Consistent lock order for concurrent files with overlapping source IDs.
    const ordered = resolved.sort((a, b) => a.source_id.localeCompare(b.source_id));
    for (const row of ordered) {
      const id = row.source_id;
      const inserted = await client.query(`
        INSERT INTO public.projects (id, name, status, next_step, project_address, project_designer,
          project_contact_name, project_contact_phone, sample_signoff_status, order_by_date,
          official_start_date, install_date, notes, featured, created_by, updated_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15)
        ON CONFLICT (id) DO NOTHING
      `, [id, row.name, row.status, row.next_step || null, row.project_address || null,
        row.project_designer || null, row.project_contact_name || null, row.project_contact_phone || null,
        row.sample_signoff_status || null, row.order_by_date || null, row.official_start_date || null,
        row.install_date || null, row.notes || null, row.featured, actorId]);
      if (!inserted.rowCount) {
        result.skipped++;
        continue;
      }

      const contactId = await resolveContact(client, row, canReadContacts);
      if (contactId) await client.query("UPDATE public.projects SET contact_id = $2 WHERE id = $1", [id, contactId]);
      if (row.contact_linked && !contactId) result.unlinked++;

      await client.query(`
        INSERT INTO public.project_checklist
          (project_id, drawing_approved, appliance_specs, ceiling_height, floor_thickness, hardware, door_styles, finishes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [id, ...checklistFields.map((key) => row.checklist[key])]);
      await client.query(`
        INSERT INTO public.project_financials
          (project_id, install_cost, misc_cost, drawing_cost, freight, doors_pulls, margin_type, custom_margin)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric / 100)
      `, [id, row.install_cost, row.misc_cost, row.drawing_cost, row.freight,
        row.doors_pulls, row.margin_type, row.margin_type === "other" ? row.custom_margin_percent : "0"]);
      for (const [index, room] of row.rooms.entries()) {
        await insertRoom(client, id, room, index + 1);
        result.rooms++;
        if (room.jk) result.configurations++;
      }
      // The legacy UI exposes dates without times. Apply them after the child triggers.
      await client.query(`
        UPDATE public.projects SET
          created_at = $2::date::timestamp AT TIME ZONE 'America/New_York',
          updated_at = $3::date::timestamp AT TIME ZONE 'America/New_York'
        WHERE id = $1
      `, [id, row.created_date, row.updated_date]);
      result.imported++;
    }
    await client.query("COMMIT");
    return { ...result, statusesAdded };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
