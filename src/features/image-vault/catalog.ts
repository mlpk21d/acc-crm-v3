import "server-only";

import { randomUUID } from "node:crypto";
import { getDbPool } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { emptyVaultDetails, type CatalogChange, type VaultCatalogImage, type VaultDetails, type VaultProjectChoice } from "./catalog-model";
import { existingVaultIds, listVaultImages, prepareVaultJpeg } from "./storage";

type CatalogRow = VaultDetails & { id: string; projectName: string | null; publicToken: string | null };

function publicUrl(token: string | null): string | null {
  return token ? new URL(`/media/image-vault/${token}.jpg`, getServerEnv().APP_URL).href : null;
}

export async function listVaultCatalog(page: string | null | undefined, projectId?: string, unused?: boolean) {
  const db = getDbPool();
  let matching: Set<string> | undefined;
  if (projectId) {
    const { rows } = await db.query<{ image_id: string }>(
      `SELECT c.image_id FROM public.image_vault_catalog c
       JOIN public.projects p ON p.id = c.project_id AND p.deleted_at IS NULL
       WHERE c.project_id = $1`, [projectId],
    );
    matching = new Set(rows.map((row) => row.image_id));
  }

  const { images, ...pagination } = await listVaultImages(page, matching, unused);
  if (!images.length) return { ...pagination, images: [] as VaultCatalogImage[] };
  const { rows } = await db.query<CatalogRow>(
    `SELECT c.image_id AS id, p.id AS "projectId", p.name AS "projectName", c.builder,
            COALESCE(NULLIF(c.designer, ''), p.project_designer, '') AS designer, c.town, c.instagram_handles AS "instagramHandles",
            c.caption_notes AS "captionNotes", c.public_token AS "publicToken"
       FROM public.image_vault_catalog c
       LEFT JOIN public.projects p ON p.id = c.project_id AND p.deleted_at IS NULL
      WHERE c.image_id = ANY($1::text[])`, [images.map((image) => image.id)],
  );
  const byId = new Map(rows.map(({ id, publicToken, ...details }) => [id, { details, publicUrl: publicUrl(publicToken) }]));
  return {
    ...pagination,
    images: images.map((image) => ({
      ...image,
      ...(byId.get(image.id) ?? { details: { ...emptyVaultDetails, projectName: null }, publicUrl: null }),
    })),
  };
}

export async function listVaultProjects(all: boolean): Promise<VaultProjectChoice[]> {
  const { rows } = await getDbPool().query<VaultProjectChoice>(
    `SELECT p.id, p.name, CASE WHEN $1::boolean THEN p.project_designer END AS designer
       FROM public.projects p
      WHERE p.deleted_at IS NULL AND
            ($1 OR EXISTS (SELECT 1 FROM public.image_vault_catalog c WHERE c.project_id = p.id))
      ORDER BY lower(p.name), p.id`, [all],
  );
  return rows;
}

export async function updateVaultCatalog(change: CatalogChange) {
  const ids = await existingVaultIds(change.ids);
  const existing = new Set(ids);
  const missing = [...new Set(change.ids)].filter((id) => !existing.has(id));
  if (!ids.length) return { updated: 0, missing, links: [] };
  const db = getDbPool();

  if (change.action === "make-public") {
    const { rows: active } = await db.query<{ image_id: string }>(
      "SELECT image_id FROM public.image_vault_catalog WHERE image_id=ANY($1::text[]) AND public_token IS NOT NULL", [ids],
    );
    const activeIds = new Set(active.map(({ image_id }) => image_id));
    for (const id of ids) if (!activeIds.has(id)) await prepareVaultJpeg(id);
    const { rows } = await db.query<{ image_id: string; public_token: string }>(
      `INSERT INTO public.image_vault_catalog AS c (image_id, public_token)
       SELECT * FROM unnest($1::text[], $2::uuid[])
       ON CONFLICT (image_id) DO UPDATE SET public_token = COALESCE(c.public_token, EXCLUDED.public_token)
       RETURNING image_id, public_token`, [ids, ids.map(() => randomUUID())],
    );
    return { updated: rows.length, missing, links: rows.map((row) => ({ id: row.image_id, publicUrl: publicUrl(row.public_token) })) };
  }

  if (change.action === "make-private") {
    await db.query("UPDATE public.image_vault_catalog SET public_token = NULL WHERE image_id=ANY($1::text[])", [ids]);
  } else {
    const projectId = change.action === "assign-project" ? change.projectId : change.details.projectId;
    if (projectId) {
      const project = await db.query("SELECT 1 FROM public.projects WHERE id=$1 AND deleted_at IS NULL", [projectId]);
      if (!project.rowCount) return null;
    }
    if (change.action === "assign-project") {
      await db.query(
        `INSERT INTO public.image_vault_catalog (image_id, project_id)
         SELECT image_id, $2 FROM unnest($1::text[]) AS image_id
         ON CONFLICT (image_id) DO UPDATE SET project_id=EXCLUDED.project_id`, [ids, projectId],
      );
    } else {
      const { builder, designer, town, instagramHandles, captionNotes } = change.details;
      await db.query(
        `INSERT INTO public.image_vault_catalog (image_id, project_id, builder, designer, town, instagram_handles, caption_notes)
         SELECT image_id, $2, $3, $4, $5, $6, $7 FROM unnest($1::text[]) AS image_id
         ON CONFLICT (image_id) DO UPDATE SET project_id=EXCLUDED.project_id, builder=EXCLUDED.builder,
           designer=EXCLUDED.designer, town=EXCLUDED.town, instagram_handles=EXCLUDED.instagram_handles,
           caption_notes=EXCLUDED.caption_notes`, [ids, projectId, builder, designer, town, instagramHandles, captionNotes],
      );
    }
  }
  return { updated: ids.length, missing, links: [] };
}

export async function getPublicVaultImageId(token: string): Promise<string | null> {
  const { rows } = await getDbPool().query<{ image_id: string }>(
    "SELECT image_id FROM public.image_vault_catalog WHERE public_token=$1", [token],
  );
  return rows[0]?.image_id ?? null;
}
