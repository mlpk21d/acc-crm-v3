import "server-only";

import { getDbPool } from "@/lib/db";

export async function getContactMetrics() {
  const { rows } = await getDbPool().query<{
    total: number;
    contacted: number;
    interested: number;
    followUp: number;
    voicemail: number;
    clients: number;
  }>(`
    SELECT count(*)::integer AS total,
      (count(*) FILTER (WHERE contacted))::integer AS contacted,
      (count(*) FILTER (WHERE status = 'interested'))::integer AS interested,
      (count(*) FILTER (WHERE status = 'follow up'))::integer AS "followUp",
      (count(*) FILTER (WHERE status = 'voicemail'))::integer AS voicemail,
      (count(*) FILTER (WHERE status = 'client'))::integer AS clients
    FROM (
      SELECT c.contacted, lower(translate(trim(COALESCE(s.label, c.status)), '_-', '  ')) AS status
      FROM public.contacts c
      LEFT JOIN public.crm_settings_options s ON s.category = 'status' AND s.value = c.status
      WHERE c.deleted_at IS NULL
    ) contacts
  `);
  return rows[0];
}

export async function getProjectWidgets() {
  const db = getDbPool();
  const [count, featured] = await Promise.all([
    db.query<{ total: number }>("SELECT count(*)::integer AS total FROM public.projects WHERE deleted_at IS NULL"),
    db.query<{
      id: string;
      name: string;
      status_label: string;
      status_color: string | null;
      next_step: string | null;
      updated_at: Date;
    }>(`
      SELECT p.id, p.name, COALESCE(s.label, p.status) AS status_label, s.color AS status_color,
        COALESCE(next.label, p.next_step) AS next_step, p.updated_at
      FROM public.projects p
      LEFT JOIN public.crm_settings_options s ON s.category = 'project_status' AND s.value = p.status
      LEFT JOIN public.crm_settings_options next ON next.category = 'project_status' AND next.value = p.next_step
      WHERE p.deleted_at IS NULL AND p.featured
      ORDER BY p.updated_at DESC, p.id DESC
      LIMIT 10
    `),
  ]);
  return { total: count.rows[0].total, featured: featured.rows };
}
