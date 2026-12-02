import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Pool } from "pg";

export type Invitation = {
  id: string;
  email: string | null;
  created_by_name: string;
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
  revoked_at: Date | null;
  active: boolean;
};

export type SignupOutcome = "created" | "invalid_invitation" | "email_mismatch" | "account_conflict";

type InviteAccount = { email: string; firstName: string; lastName: string; password: string };

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function listInvitations(pool: Pool) {
  const { rows } = await pool.query<Invitation>(`
    SELECT i.id, i.email, c.display_name AS created_by_name,
      i.created_at, i.expires_at, i.used_at, i.revoked_at,
      (i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()) AS active
    FROM public.crm_invitations i JOIN public.crm_users c ON c.id = i.created_by
    ORDER BY i.created_at DESC, i.id DESC
  `);
  return rows;
}

export async function signupAccountExists(db: Pick<Pool, "query">, email: string): Promise<boolean> {
  const result = await db.query(
    `SELECT 1 FROM public."user" WHERE lower(email) = $1
     UNION ALL
     SELECT 1 FROM public.crm_users WHERE lower(email) = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [email],
  );
  return Boolean(result.rowCount);
}

export async function issueInvitation(pool: Pool, adminId: string, email: string | null, days: number) {
  const token = randomBytes(32).toString("base64url");
  const result = await pool.query<{ id: string }>(`
    INSERT INTO public.crm_invitations (token_hash, created_by, email, expires_at)
    SELECT $2, id, $3, now() + ($4::integer * interval '24 hours')
    FROM public.crm_users
    WHERE id = $1 AND is_active AND deleted_at IS NULL
      AND (role = 'super_admin' OR (role = 'admin' AND module_permissions->'settings' IS DISTINCT FROM 'false'::jsonb))
    RETURNING id
  `, [adminId, digest(token), email, days]);
  return result.rows[0] ? { id: result.rows[0].id, token } : null;
}

export async function revokeInvitation(pool: Pool, adminId: string, id: string) {
  const result = await pool.query(`
    UPDATE public.crm_invitations SET revoked_at = clock_timestamp()
    WHERE id = $1 AND revoked_at IS NULL AND used_at IS NULL AND expires_at > clock_timestamp()
      AND EXISTS (
        SELECT 1 FROM public.crm_users
        WHERE id = $2 AND is_active AND deleted_at IS NULL
          AND (role = 'super_admin' OR (role = 'admin' AND module_permissions->'settings' IS DISTINCT FROM 'false'::jsonb))
      )
  `, [id, adminId]);
  return result.rowCount === 1;
}

export async function redeemInvitation(pool: Pool, token: string, account: InviteAccount): Promise<SignupOutcome> {
  const tokenHash = digest(token);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const claimed = await client.query(`
      UPDATE public.crm_invitations SET used_at = clock_timestamp()
      WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL
        AND expires_at > clock_timestamp() AND (email IS NULL OR email = $2)
    `, [tokenHash, account.email]);
    if (claimed.rowCount !== 1) {
      const active = await client.query(
        `SELECT 1 FROM public.crm_invitations
         WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL
           AND expires_at > clock_timestamp() AND email <> $2`,
        [tokenHash, account.email],
      );
      await client.query("ROLLBACK");
      return active.rowCount ? "email_mismatch" : "invalid_invitation";
    }

    const name = `${account.firstName} ${account.lastName}`;
    const authId = randomUUID();
    if (await signupAccountExists(client, account.email)) {
      await client.query("ROLLBACK");
      return "account_conflict";
    }

    // Keep invitation consumption, Better Auth credentials, and CRM access in one transaction.
    // The credential provider and account ID match Better Auth's email/password sign-up.
    await client.query(
      'INSERT INTO public."user" (id, name, email, "emailVerified", role) VALUES ($1, $2, $3, false, \'user\')',
      [authId, name, account.email],
    );
    await client.query(`
      INSERT INTO public.account (id, "accountId", "providerId", "userId", password, "updatedAt")
      VALUES ($1, $2, 'credential', $2, $3, now())
    `, [randomUUID(), authId, await hashPassword(account.password)]);
    await client.query(`
      INSERT INTO public.crm_users (auth_user_id, display_name, email, username, role)
      VALUES ($1, $2, $3, $4, 'authenticated')
    `, [authId, name, account.email, account.email.split("@")[0]]);
    await client.query("COMMIT");
    return "created";
  } catch (error) {
    await client.query("ROLLBACK");
    if (
      error && typeof error === "object" && "code" in error && error.code === "23505" &&
      "constraint" in error && (error.constraint === "user_email_key" || error.constraint === "crm_users_email_active_unique")
    ) return "account_conflict";
    throw error;
  } finally {
    client.release();
  }
}
