import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";

import { verifyPassword } from "better-auth/crypto";
import { Pool } from "pg";

import { issueInvitation, listInvitations, redeemInvitation, revokeInvitation } from "../../src/features/invitations/data.ts";

test("signup invitations are admin-only, hashed, email-scoped, expiring, revocable and single-use", async () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for database integration tests.");

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const admin = randomUUID();
  const nonAdmin = randomUUID();
  const email = `invite-${admin}@example.invalid`;
  const account = { email, firstName: "Invite", lastName: "Test", password: "local-test-only-123!" };

  try {
    await pool.query(
      `INSERT INTO public.crm_users (id, display_name, email, role)
       VALUES ($1, 'Invitation admin', $2, 'admin'), ($3, 'Invitation non-admin', $4, 'authenticated')`,
      [admin, `admin-${email}`, nonAdmin, `nonadmin-${email}`],
    );
    assert.equal(await issueInvitation(pool, nonAdmin, null, 7), null);
    const invitation = await issueInvitation(pool, admin, email, 7);
    const revoked = await issueInvitation(pool, admin, null, 7);
    const expired = await issueInvitation(pool, admin, null, 7);
    assert.match(invitation.token, /^[A-Za-z0-9_-]{43}$/);

    const stored = await pool.query("SELECT token_hash FROM public.crm_invitations WHERE id = $1", [invitation.id]);
    assert.equal(stored.rows[0].token_hash, createHash("sha256").update(invitation.token).digest("hex"));
    const listed = (await listInvitations(pool)).find((row) => row.id === invitation.id);
    assert.equal(listed.active, true);
    assert.equal(Object.hasOwn(listed, "token_hash"), false);
    assert.equal(await redeemInvitation(pool, invitation.token, { ...account, email: `wrong-${email}` }), "email_mismatch");

    assert.equal(await revokeInvitation(pool, nonAdmin, revoked.id), false);
    assert.equal(await revokeInvitation(pool, admin, revoked.id), true);
    assert.equal(await redeemInvitation(pool, revoked.token, account), "invalid_invitation");
    await pool.query(
      "UPDATE public.crm_invitations SET created_at = now() - interval '2 days', expires_at = now() - interval '1 day' WHERE id = $1",
      [expired.id],
    );
    assert.equal(await redeemInvitation(pool, expired.token, account), "invalid_invitation");

    const signups = await Promise.all([
      redeemInvitation(pool, invitation.token, account),
      redeemInvitation(pool, invitation.token, account),
    ]);
    assert.deepEqual(signups.sort(), ["created", "invalid_invitation"]);
    const { rows: [user] } = await pool.query(
      `SELECT u.role, u."emailVerified", a.password, c.role AS crm_role, c.is_active,
              c.perm_contacts, c.perm_projects
       FROM public."user" u
       JOIN public.account a ON a."userId" = u.id AND a."providerId" = 'credential'
       JOIN public.crm_users c ON c.auth_user_id = u.id WHERE u.email = $1`,
      [email],
    );
    assert.equal(user.role, "user");
    assert.equal(user.emailVerified, false);
    assert.equal(user.crm_role, "authenticated");
    assert.equal(user.is_active, true);
    assert.equal(user.perm_contacts, null);
    assert.equal(user.perm_projects, null);
    assert.equal(await verifyPassword({ hash: user.password, password: account.password }), true);
    assert.equal(await revokeInvitation(pool, admin, invitation.id), false);

    const duplicate = await issueInvitation(pool, admin, email, 7);
    assert.equal(await redeemInvitation(pool, duplicate.token, account), "account_conflict");
    assert.equal((await listInvitations(pool)).find((row) => row.id === duplicate.id).active, true);

    const profileOnly = await issueInvitation(pool, admin, `nonadmin-${email}`, 7);
    assert.equal(
      await redeemInvitation(pool, profileOnly.token, { ...account, email: `nonadmin-${email}` }),
      "account_conflict",
    );
    assert.equal((await listInvitations(pool)).find((row) => row.id === profileOnly.id).active, true);
  } finally {
    try {
      await pool.query("DELETE FROM public.crm_invitations WHERE created_by = $1", [admin]);
      await pool.query("DELETE FROM public.crm_users WHERE id IN ($1, $2) OR email = $3", [admin, nonAdmin, email]);
      await pool.query('DELETE FROM public."user" WHERE email = $1', [email]);
    } finally {
      await pool.end();
    }
  }
});
