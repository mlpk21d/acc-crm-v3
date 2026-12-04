import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";

const deploy = process.argv.includes("--deploy");
const databaseUrl = process.env.DATABASE_URL?.trim();
const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.INITIAL_ADMIN_PASSWORD;
const name = process.env.INITIAL_ADMIN_NAME?.trim() || "Administrator";

if (!databaseUrl || !process.env.BETTER_AUTH_SECRET?.trim()) {
  console.error("DATABASE_URL and BETTER_AUTH_SECRET are required.");
  process.exit(1);
}

const client = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });

try {
  await client.connect();
  await client.query("BEGIN");
  await client.query('LOCK TABLE public."user", public.crm_users IN SHARE ROW EXCLUSIVE MODE');

  const { rows: [state] } = await client.query(`
    WITH administrators AS (
      SELECT auth.id
      FROM public.crm_users AS crm
      JOIN public."user" AS auth ON auth.id = crm.auth_user_id
      WHERE crm.role IN ('super_admin', 'admin') AND crm.is_active AND crm.deleted_at IS NULL
        AND (auth.banned IS NOT TRUE OR auth."banExpires" <= now())
        AND EXISTS (
          SELECT 1 FROM public.account AS account
          WHERE account."userId" = auth.id AND account."accountId" = auth.id
            AND account."providerId" = 'credential' AND nullif(account.password, '') IS NOT NULL
        )
    )
    SELECT EXISTS (SELECT FROM public."user") OR EXISTS (SELECT FROM public.crm_users) AS has_users,
           EXISTS (SELECT FROM administrators) AS has_admin,
           EXISTS (
             SELECT FROM public."user" AS auth
             WHERE lower(auth.email) = $1 AND auth.id NOT IN (SELECT id FROM administrators)
           ) OR EXISTS (
             SELECT FROM public.crm_users AS crm
             WHERE lower(crm.email) = $1 AND crm.deleted_at IS NULL
               AND NOT EXISTS (SELECT FROM administrators WHERE id = crm.auth_user_id)
           ) AS email_conflict
  `, [email ?? null]);

  if (state.has_users) {
    if (!deploy) {
      throw new Error("Bootstrap refused: users already exist. Use the regular user-management flow.");
    }
    if (state.email_conflict || !state.has_admin) {
      throw new Error("Deployment requires an active, linked CRM administrator with a password. Check existing administrators and INITIAL_ADMIN_EMAIL.");
    }
    await client.query("COMMIT");
    console.log("CRM administrator already exists. Skipping bootstrap.");
  } else {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("INITIAL_ADMIN_EMAIL must be a valid email address.");
    }
    if (!password || password.length < 8 || password.length > 128 || password.trim() !== password) {
      throw new Error("INITIAL_ADMIN_PASSWORD must be 8–128 characters without leading or trailing whitespace.");
    }

    // Match the credential account format used by the CRM invitation flow.
    const authId = randomUUID();
    const passwordHash = await hashPassword(password);
    await client.query(
      `INSERT INTO public."user" (id, name, email, "emailVerified", role)
       VALUES ($1, $2, $3, true, 'admin')`,
      [authId, name, email],
    );
    await client.query(
      `INSERT INTO public.account (id, "accountId", "providerId", "userId", password, "updatedAt")
       VALUES ($1, $2, 'credential', $2, $3, now())`,
      [randomUUID(), authId, passwordHash],
    );
    await client.query(
      `INSERT INTO public.crm_users (auth_user_id, display_name, email, role, is_active)
       VALUES ($1, $2, $3, 'super_admin', true)`,
      [authId, name, email],
    );
    await client.query("COMMIT");
    console.log("Initial administrator created and linked as the CRM Super Admin.");
    console.log("Remove INITIAL_ADMIN_PASSWORD from the environment file after verifying sign-in.");
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Bootstrap check failed:", error instanceof Error ? error.message : "Unknown failure");
  process.exitCode = 1;
} finally {
  await client.end();
}
