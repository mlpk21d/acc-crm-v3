import assert from "node:assert/strict";
import test from "node:test";

import { can } from "../src/features/auth/permissions.ts";

test("administrators receive all configured permissions", () => {
  for (const permission of [
    "contacts:read", "contacts:write", "projects:read", "projects:write",
    "invoices:read", "invoices:write", "settings:manage", "users:manage",
  ]) assert.equal(can("admin", permission), true);
});

test("staff cannot write records or access administrative settings", () => {
  for (const permission of [
    "contacts:write", "projects:write", "invoices:write",
    "settings:manage", "users:manage",
  ]) assert.equal(can("staff", permission), false);
});

test("managers cannot manage accounts or settings", () => {
  assert.equal(can("manager", "settings:manage"), false);
  assert.equal(can("manager", "users:manage"), false);
  assert.equal(can("manager", "contacts:write"), true);
});

test("authenticated module grants enable only the selected module and never admin access", () => {
  const access = { role: "authenticated", moduleAccess: { contacts: true, projects: false } };
  assert.equal(can(access, "contacts:read"), true);
  assert.equal(can(access, "contacts:write"), true);
  assert.equal(can(access, "projects:read"), false);
  assert.equal(can(access, "projects:write"), false);
  assert.equal(can(access, "invoices:read"), false);
  assert.equal(can(access, "users:manage"), false);
  assert.equal(can({ role: "authenticated", moduleAccess: { contacts: null, projects: null } }, "contacts:read"), false);
});

test("explicit overrides revoke legacy access and admins retain access to both modules", () => {
  const moduleAccess = { contacts: false, projects: null };
  assert.equal(can({ role: "manager", moduleAccess }, "contacts:read"), false);
  assert.equal(can({ role: "manager", moduleAccess }, "contacts:write"), false);
  assert.equal(can({ role: "manager", moduleAccess }, "projects:write"), true);
  assert.equal(can({ role: "staff", moduleAccess }, "projects:write"), false);
  assert.equal(can({ role: "admin", moduleAccess }, "contacts:write"), true);
});
