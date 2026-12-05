import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { getDbPool } from "@/lib/db";
import { can, isAdministrator, type CrmAccess, type CrmPermission, type CrmRole } from "@/features/auth/permissions";

export type CurrentCrmUser = CrmAccess & {
  id: string;
  displayName: string;
};

export async function getCurrentCrmUser(): Promise<CurrentCrmUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) return null;

  const result = await getDbPool().query<{
    id: string;
    display_name: string;
    role: CrmRole;
    perm_contacts: boolean | null;
    perm_projects: boolean | null;
    module_permissions: CrmAccess["moduleAccess"];
    password_reset_required: boolean;
  }>(
    `SELECT id, display_name, role, perm_contacts, perm_projects, module_permissions, password_reset_required
     FROM public.crm_users
     WHERE auth_user_id = $1
       AND is_active = true
       AND deleted_at IS NULL
     LIMIT 1`,
    [session.user.id],
  );
  const user = result.rows[0];
  if (!user || user.password_reset_required) return null;

  return {
    id: user.id,
    displayName: user.display_name,
    role: user.role,
    moduleAccess: { ...user.module_permissions, contacts: user.perm_contacts, projects: user.perm_projects },
  };
}

export async function requireCrmUser(): Promise<CurrentCrmUser> {
  const user = await getCurrentCrmUser();
  if (!user) {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session?.user?.id) {
      const { rows } = await getDbPool().query<{ password_reset_required: boolean }>(
        `SELECT password_reset_required FROM public.crm_users
         WHERE auth_user_id = $1 AND is_active = true AND deleted_at IS NULL LIMIT 1`, [session.user.id],
      );
      if (rows[0]?.password_reset_required) redirect("/reset-password");
    }
    redirect("/login");
  }
  return user;
}

export async function requirePermission(permission: CrmPermission): Promise<CurrentCrmUser> {
  const user = await requireCrmUser();
  if (!can(user, permission)) redirect("/forbidden");
  return user;
}

export async function requireAdmin(permission: CrmPermission): Promise<CurrentCrmUser> {
  const user = await requireCrmUser();
  if (!isAdministrator(user.role) || !can(user, permission)) redirect("/forbidden");
  return user;
}
