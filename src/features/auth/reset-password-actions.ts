"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getDbPool } from "@/lib/db";

export async function submitRequiredPassword(password: string, confirmation: string) {
  if (password !== confirmation) return { error: "Passwords do not match." };
  if (password.length < 8 || password.length > 128) return { error: "Password must be between 8 and 128 characters." };

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) return { error: "Session expired. Request another one-time link." };

  // Hash using the exact algorithm configured by Better Auth.
  const context = await auth.$context;
  const hash = await context.password.hash({ password });
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ id: string }>(`
      SELECT id FROM public.crm_users WHERE auth_user_id = $1
        AND is_active = true AND deleted_at IS NULL AND password_reset_required = true
      FOR UPDATE
    `, [session.user.id]);
    if (!rows[0]) {
      await client.query("ROLLBACK");
      return { error: "No password reset is required for this account." };
    }
    const updated = await client.query(`
      UPDATE public."account" SET password = $2, "updatedAt" = now()
      WHERE "userId" = $1 AND "providerId" = 'credential'
    `, [session.user.id, hash]);
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return { error: "The account has no password credential. Contact an administrator." };
    }
    await client.query(`
      UPDATE public.crm_users SET password_reset_required = false, updated_at = now()
      WHERE id = $1
    `, [rows[0].id]);
    // Leave only the current session valid.
    await client.query('DELETE FROM public."session" WHERE "userId" = $1 AND id <> $2', [session.user.id, session.session.id]);
    await client.query("COMMIT");
    return { error: null };
  } catch {
    await client.query("ROLLBACK").catch(() => {});
    return { error: "Unable to save password. Try again." };
  } finally {
    client.release();
  }
}
