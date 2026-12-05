"use server";

import { revalidatePath } from "next/cache";
import { createHash, randomBytes } from "node:crypto";
import { getServerEnv } from "@/lib/env";
import { z } from "zod";

import { editableRoles, managedModules, type ManagedModule } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { getDbPool } from "@/lib/db";
import { updateManagedUser, type UserChange } from "./data";

const changeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("access"),
    role: z.enum(editableRoles),
    permissions: z.partialRecord(z.enum(managedModules as [ManagedModule, ...ManagedModule[]]), z.boolean()).optional(),
  }),
  z.object({ action: z.literal("delete") }),
]);

export async function changeManagedUser(id: string, change: UserChange) {
  const actor = await requirePermission("users:manage");
  const target = z.uuid().safeParse(id);
  const mutation = changeSchema.safeParse(change);
  if (!target.success || !mutation.success) return { error: "Invalid user update." };

  const result = await updateManagedUser(getDbPool(), actor.id, target.data, mutation.data);
  if (result === "self") return { error: "You cannot change your own account from User Management." };
  if (result === "forbidden") return { error: "Administrator access is required." };
  if (result === "protected") return { error: "The Super Admin account is protected." };
  if (result === "missing") return { error: "This user is no longer in the list." };

  if (result === "permissions_forbidden") return { error: "You do not have access to change permissions." };
  if (result === "invalid_role") return { error: "You cannot make this role change." };

  revalidatePath("/users");
  revalidatePath(`/users/${target.data}/edit`);
  return { error: null };
}

/**
 * A plaintext link is returned exactly once. Only its hash is persisted.
 * Creating a replacement immediately invalidates all previous links.
 */
export async function generateManagedUserLink(id: string) {
  const actor = await requirePermission("users:manage");
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { error: "Invalid user.", link: null };

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ id: string; role: string; auth_user_id: string | null }>(
      `SELECT id, role, auth_user_id FROM public.crm_users
       WHERE id = $1 AND deleted_at IS NULL AND is_active = true
       FOR UPDATE`, [parsed.data],
    );
    const target = rows[0];
    if (!target?.auth_user_id) {
      await client.query("ROLLBACK");
      return { error: "This user has no active login account.", link: null };
    }
    if (target.role === "super_admin" && actor.id !== target.id) {
      await client.query("ROLLBACK");
      return { error: "The Super Admin account is protected.", link: null };
    }
    await client.query("DELETE FROM public.crm_one_time_login_links WHERE crm_user_id = $1", [parsed.data]);
    await client.query(`
      INSERT INTO public.crm_one_time_login_links (token_hash, crm_user_id, expires_at)
      VALUES ($1, $2, now() + interval '5 minutes')
    `, [tokenHash, parsed.data]);
    await client.query("COMMIT");
    const url = new URL("/one-time-login", getServerEnv().APP_URL);
    url.searchParams.set("token", token);
    return { error: null, link: url.toString() };
  } catch {
    await client.query("ROLLBACK").catch(() => {});
    return { error: "Unable to generate the link.", link: null };
  } finally {
    client.release();
  }
}
