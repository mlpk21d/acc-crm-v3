import type { Pool } from "pg";

import type { CrmRole, ManagedModule, ManagedRole } from "@/features/auth/permissions";

export type ManagedUser = {
  id: string;
  display_name: string;
  username: string | null;
  email: string;
  role: CrmRole;
  created_at: Date;
  perm_contacts: boolean | null;
  perm_projects: boolean | null;
};

export type UserChange =
  | { action: "role"; role: ManagedRole }
  | { action: "permission"; module: ManagedModule; enabled: boolean }
  | { action: "delete" };

export async function listManagedUsers(pool: Pool): Promise<ManagedUser[]> {
  const { rows } = await pool.query<ManagedUser>(`
    SELECT id, display_name, username, email, role, created_at, perm_contacts, perm_projects
    FROM public.crm_users WHERE deleted_at IS NULL
    ORDER BY created_at DESC, id DESC
  `);
  return rows;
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
      case "role":
        // Carry forward the displayed module settings across a role change.
        if (change.role !== target.role) {
          await client.query(`
            UPDATE public.crm_users
            SET role = $2, updated_at = now(),
                perm_contacts = COALESCE(perm_contacts, role <> 'authenticated'),
                perm_projects = COALESCE(perm_projects, role <> 'authenticated')
            WHERE id = $1
          `, [userId, change.role]);
        }
        break;
      case "permission": {
        const column = change.module === "contacts" ? "perm_contacts" : "perm_projects";
        await client.query(
          `UPDATE public.crm_users SET ${column} = $2, updated_at = now() WHERE id = $1`,
          [userId, change.enabled],
        );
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
