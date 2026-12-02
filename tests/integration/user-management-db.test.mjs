import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { Pool } from "pg";

import { can, modulePermissionEnabled } from "../../src/features/auth/permissions.ts";
import { getManagedUser, updateManagedUser } from "../../src/features/users/data.ts";

test("user management persists grants, protects admin access, and revokes a deleted user's sessions", async () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for database integration tests.");

  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  const admin = randomUUID();
  const member = randomUUID();
  const session = randomUUID();
  const email = `${member}@example.invalid`;
  const deleteUser = { action: "delete" };

  try {
    await pool.query(
      `INSERT INTO public."user" (id, name, email, "emailVerified") VALUES ($1, 'User test', $2, true)`,
      [member, email],
    );
    await pool.query(
      `INSERT INTO public."session" (id, token, "userId", "expiresAt", "updatedAt")
       VALUES ($1, $1, $2, now() + interval '1 day', now())`,
      [session, member],
    );
    await pool.query(
      `INSERT INTO public.crm_users (id, display_name, email, role) VALUES ($1, 'Admin test', $2, 'admin')`,
      [admin, `${admin}@example.invalid`],
    );
    await pool.query(
      `INSERT INTO public.crm_users (id, auth_user_id, display_name, email) VALUES ($1, $1::uuid::text, 'User test', $2)`,
      [member, email],
    );

    assert.equal(await updateManagedUser(pool, member, admin, deleteUser), "forbidden");
    assert.equal(await updateManagedUser(pool, admin, admin, deleteUser), "self");
    const permissions = {
      contacts: false, projects: true, vendors: false, invoices: true, proposals: true,
      door_orders: false, files: true, roles: true, settings: true,
    };
    assert.equal(await updateManagedUser(pool, admin, member, { action: "access", role: "authenticated", permissions }), "updated");
    const authModules = await pool.query("SELECT module_permissions FROM public.crm_users WHERE id=$1", [member]);
    assert.deepEqual(authModules.rows[0].module_permissions, { invoices: true, proposals: true, files: true });
    assert.equal(await updateManagedUser(pool, member, admin, { action: "access", role: "authenticated", permissions }), "forbidden");
    assert.equal(await updateManagedUser(pool, admin, admin, { action: "access", role: "authenticated", permissions }), "self");
    assert.equal(await updateManagedUser(pool, admin, member, { action: "access", role: "staff", permissions }), "invalid_role");
    await pool.query("UPDATE public.crm_users SET role='staff', perm_contacts=NULL, perm_projects=NULL, module_permissions='{}' WHERE id=$1", [member]);
    assert.equal(await updateManagedUser(pool, admin, member, { action: "access", role: "staff", permissions }), "updated");
    const staff = await pool.query("SELECT perm_contacts, perm_projects FROM public.crm_users WHERE id=$1", [member]);
    assert.deepEqual(staff.rows[0], { perm_contacts: false, perm_projects: null });
    assert.equal(await updateManagedUser(pool, admin, member, { action: "access", role: "admin", permissions }), "updated");

    const updated = await pool.query(
      "SELECT role, perm_contacts, perm_projects FROM public.crm_users WHERE id = $1",
      [member],
    );
    assert.deepEqual(updated.rows[0], { role: "admin", perm_contacts: false, perm_projects: true });

    for (const role of ["admin", "authenticated"]) {
      const grants = { ...permissions, invoices: true };
      assert.equal(await updateManagedUser(pool, admin, member, { action: "access", role, permissions: grants }), "updated");
      grants.invoices = false;
      assert.equal(await updateManagedUser(pool, admin, member, { action: "access", role, permissions: grants }), "updated");

      const saved = await getManagedUser(pool, member);
      assert.equal(saved.module_permissions.invoices, false);
      assert.equal(can({ role: saved.role, moduleAccess: saved.module_permissions }, "invoices:read"), false);
      assert.equal(modulePermissionEnabled({ role: saved.role, moduleAccess: saved.module_permissions }, "invoices"), false);
    }

    assert.equal(await updateManagedUser(pool, admin, member, deleteUser), "updated");
    const deleted = await pool.query("SELECT is_active, deleted_at FROM public.crm_users WHERE id = $1", [member]);
    assert.equal(deleted.rows[0].is_active, false);
    assert.ok(deleted.rows[0].deleted_at);
    assert.equal((await pool.query('SELECT id FROM public."session" WHERE "userId" = $1', [member])).rowCount, 0);
    assert.equal((await pool.query('SELECT id FROM public."user" WHERE id = $1', [member])).rowCount, 1);
  } finally {
    try {
      await pool.query("DELETE FROM public.crm_users WHERE id IN ($1, $2)", [admin, member]);
      await pool.query('DELETE FROM public."user" WHERE id = $1', [member]);
    } finally {
      await pool.end();
    }
  }
});
