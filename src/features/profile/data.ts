import "server-only";

import { getDbPool } from "@/lib/db";
import { requireCrmUser } from "@/features/auth/session";
import { redirect } from "next/navigation";

export async function getMyProfile() {
  const user = await requireCrmUser();
  const { rows: [record] } = await getDbPool().query<{
    display_name: string; first_name: string | null; last_name: string | null;
    username: string | null; email: string; created_at: Date;
  }>(`
    SELECT crm.display_name, crm.first_name, crm.last_name, crm.username, account.email, crm.created_at
    FROM public.crm_users crm JOIN public."user" account ON account.id = crm.auth_user_id
    WHERE crm.id = $1 AND crm.is_active AND crm.deleted_at IS NULL
  `, [user.id]);
  if (!record) redirect("/login");

  // Existing users only have a display name. Keep explicitly saved blank fields.
  const [firstName, ...lastName] = record.display_name.trim().split(/\s+/);
  return {
    id: user.id,
    role: user.role,
    name: record.display_name,
    firstName: record.first_name ?? firstName,
    lastName: record.last_name ?? lastName.join(" "),
    username: record.username,
    email: record.email,
    createdAt: record.created_at,
  };
}

export async function updateMyProfileEmail(id: string, currentEmail: string, newEmail: string) {
  // The existing email trigger updates the CRM directory in the same statement.
  const result = await getDbPool().query(`
    UPDATE public."user" AS account
    SET email = $3, "emailVerified" = false, "updatedAt" = now()
    FROM public.crm_users AS crm
    WHERE crm.id = $1 AND crm.auth_user_id = account.id
      AND crm.is_active AND crm.deleted_at IS NULL AND account.email = $2
      AND NOT EXISTS (
        SELECT 1 FROM public."user" AS other
        WHERE lower(other.email) = $3 AND other.id <> account.id
      )
  `, [id, currentEmail, newEmail]);
  return result.rowCount === 1;
}

export async function updateMyProfileName(id: string, firstName: string, lastName: string) {
  const result = await getDbPool().query(`
    UPDATE public.crm_users
    SET first_name = $2, last_name = $3, updated_at = now(),
      display_name = COALESCE(NULLIF(trim(concat_ws(' ', $2::text, $3::text)), ''),
        NULLIF(trim(username), ''), split_part(email, '@', 1))
    WHERE id = $1 AND is_active AND deleted_at IS NULL
  `, [id, firstName, lastName]);
  return result.rowCount === 1;
}
