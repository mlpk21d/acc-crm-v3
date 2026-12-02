import type { Pool } from "pg";

import { can, canAssignModule, canChangeUserRole, canEditUserModule, isAdministrator, managedModules, modulePermissionEnabled, type CrmAccess, type CrmRole, type ManagedModule } from "../auth/permissions.ts";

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
  module_permissions: CrmAccess["moduleAccess"];
};

export type UserChange =
  | { action: "access"; role: CrmRole; permissions?: Partial<Record<ManagedModule, boolean>> }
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
    SELECT id, display_name, username, email, role, created_at, perm_contacts, perm_projects, module_permissions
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
      perm_contacts: boolean | null;
      perm_projects: boolean | null;
      module_permissions: CrmAccess["moduleAccess"];
    }>(`
      SELECT id, role, is_active, auth_user_id, perm_contacts, perm_projects, module_permissions
      FROM public.crm_users
      WHERE id IN ($1, $2) AND deleted_at IS NULL
      ORDER BY id FOR UPDATE
    `, [actorId, userId]);
    const actor = rows.find((row) => row.id === actorId);
    const target = rows.find((row) => row.id === userId);
    if (!actor?.is_active || !isAdministrator(actor.role)) {
      await client.query("ROLLBACK");
      return "forbidden";
    }
    if (!target) {
      await client.query("ROLLBACK");
      return "missing";
    }

    if (target.role === "super_admin") {
      await client.query("ROLLBACK");
      return "protected";
    }

    switch (change.action) {
      case "access": {
        if (!canChangeUserRole(actor.role, target.role, change.role)) {
          await client.query("ROLLBACK");
          return "invalid_role";
        }
        if (change.permissions && !can({ role: actor.role, moduleAccess: actor.module_permissions }, "permissions:manage")) {
          await client.query("ROLLBACK");
          return "permissions_forbidden";
        }

        const previous = { ...target.module_permissions, contacts: target.perm_contacts, projects: target.perm_projects };
        const access = { role: target.role, moduleAccess: previous };
        const overrides = { ...previous };
        for (const permissionModule of managedModules) {
          if (!canAssignModule(change.role, permissionModule)) {
            delete overrides[permissionModule];
            continue;
          }
          if (!canEditUserModule(actor.role, change.role, permissionModule)) continue;

          const enabled = change.permissions?.[permissionModule];
          if (enabled !== undefined && (change.role !== target.role || enabled !== modulePermissionEnabled(access, permissionModule))) {
            overrides[permissionModule] = enabled;
          }
        }
        const { contacts, projects, ...otherModules } = overrides;
        await client.query(`
          UPDATE public.crm_users
          SET role=$2, perm_contacts=$3, perm_projects=$4, module_permissions=$5, updated_at=now()
          WHERE id=$1
        `, [userId, change.role, contacts, projects, JSON.stringify(otherModules)]);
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
