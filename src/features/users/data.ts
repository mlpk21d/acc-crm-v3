import type { Pool } from "pg";

import type { CrmRole, ManagedModule } from "@/features/auth/permissions";

export type ManagedUserSummary = {
  id: string;
  display_name: string;
  username: string | null;
  email: string;
  role: CrmRole;
  created_at: Date;
};

export type ManagedUser = ManagedUserSummary & {
  perm_contacts: boolean | null;
  perm_projects: boolean | null;
};

export type UserChange =
  | { action: "access"; role: CrmRole; permissions: Record<ManagedModule, boolean> }
  | { action: "delete" };

export async function listManagedUsers(pool: Pool): Promise<ManagedUserSummary[]> {
  const { rows } = await pool.query<ManagedUserSummary>(`
    SELECT id, display_name, username, email, role, created_at
    FROM public.crm_users WHERE deleted_at IS NULL
    ORDER BY created_at DESC, id DESC
  `);
  return rows;
}

export async function getManagedUser(pool: Pool, id: string): Promise<ManagedUser | null> {
  const { rows } = await pool.query<ManagedUser>(`
    SELECT id, display_name, username, email, role, created_at, perm_contacts, perm_projects
    FROM public.crm_users WHERE id = $1 AND deleted_at IS NULL
  `, [id]);
  return rows[0] ?? null;
}

export async function updateManagedUser(pool: Pool, actorId: string, userId: string, change: UserChange) {
  if (actorId === userId) return "self";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Lock both rows in a consistent order so reciprocal admin edits cannot race.
    const { rows } = await client.query<{
      id: string;
      role: CrmRole;
      is_active: boolean;
      auth_user_id: string | null;
    }>(`
      SELECT id, role, is_active, auth_user_id
      FROM public.crm_users
      WHERE id IN ($1, $2) AND deleted_at IS NULL
      ORDER BY id FOR UPDATE
    `, [actorId, userId]);
    const actor = rows.find((row) => row.id === actorId);
    const target = rows.find((row) => row.id === userId);
    if (actor?.role !== "admin" || !actor.is_active) {
      await client.query("ROLLBACK");
      return "forbidden";
    }
    if (!target) {
      await client.query("ROLLBACK");
      return "missing";
    }

    switch (change.action) {
      case "access": {
        if ((change.role === "staff" || change.role === "manager") && change.role !== target.role) {
          await client.query("ROLLBACK");
          return "invalid_role";
        }
        // Keep inherited permissions when a same-role save leaves the checkbox unchanged.
        await client.query(`
          UPDATE public.crm_users SET role = $2, updated_at = now(),
            perm_contacts = CASE WHEN role = $2 AND $3 = COALESCE(perm_contacts, role <> 'authenticated')
              THEN perm_contacts ELSE $3 END,
            perm_projects = CASE WHEN role = $2 AND $4 = COALESCE(perm_projects, role <> 'authenticated')
              THEN perm_projects ELSE $4 END
          WHERE id = $1
        `, [userId, change.role, change.permissions.contacts, change.permissions.projects]);
        break;
      }
      case "delete":
        await client.query(`
          UPDATE public.crm_users SET is_active = false, deleted_at = now(), updated_at = now()
          WHERE id = $1
        `, [userId]);
        if (target.auth_user_id) {
          await client.query('DELETE FROM public."session" WHERE "userId" = $1', [target.auth_user_id]);
        }
    }

    await client.query("COMMIT");
    return "updated";
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
