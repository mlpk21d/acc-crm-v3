import assert from "node:assert/strict";
import test from "node:test";

import { can, canAssignModule, canChangeUserRole, canEditUserModule, editableRoles, imageVaultCapabilities, isAdministrator, managedModules, modulePermissionEnabled } from "../src/features/auth/permissions.ts";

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

test("explicit overrides revoke access while unset modules retain role defaults", () => {
  const moduleAccess = { contacts: false, projects: null };
  assert.equal(can({ role: "manager", moduleAccess }, "contacts:read"), false);
  assert.equal(can({ role: "manager", moduleAccess }, "contacts:write"), false);
  assert.equal(can({ role: "manager", moduleAccess }, "projects:write"), true);
  assert.equal(can({ role: "staff", moduleAccess }, "projects:write"), false);
  assert.equal(can({ role: "admin", moduleAccess }, "contacts:write"), false);
  assert.equal(can({ role: "admin", moduleAccess }, "projects:write"), true);
});

test("the new modules are independent and Authenticated cannot access Roles or Settings", () => {
  const moduleAccess = { vendors: true, files: false, invoices: false, proposals: true, door_orders: true, roles: true, settings: true };
  const member = { role: "authenticated", moduleAccess };
  assert.equal(can(member, "vendors:read"), true);
  assert.equal(can(member, "projects:read"), false);
  assert.equal(can(member, "files:read"), false);
  assert.equal(can(member, "door_orders:write"), true);
  assert.equal(can(member, "invoices:read"), false);
  assert.equal(can(member, "proposals:write"), true);
  assert.equal(can(member, "projects:financials"), false);
  assert.equal(can(member, "roles:read"), false);
  assert.equal(can(member, "settings:manage"), false);
  const manager = { role: "manager", moduleAccess };
  assert.equal(can(manager, "roles:read"), true);
  assert.equal(can(manager, "settings:manage"), true);
  assert.equal(can(manager, "users:manage"), false);
  assert.equal(can(manager, "projects:financials"), false);
});

test("invoice access and its editor toggle agree for every role", () => {
  for (const role of ["admin", "authenticated", "manager", "staff"]) {
    for (const enabled of [false, true]) {
      const access = { role, moduleAccess: { invoices: enabled } };
      assert.equal(modulePermissionEnabled(access, "invoices"), enabled);
      assert.equal(can(access, "invoices:read"), enabled);
      assert.equal(can(access, "invoices:write"), enabled);
    }
  }
});

test("an admin can lose module access while retaining User Management", () => {
  const access = { role: "admin", moduleAccess: { roles: false, settings: false, projects: false } };
  assert.equal(canAssignModule("admin", "roles"), false);
  assert.equal(modulePermissionEnabled(access, "roles"), true);
  assert.equal(can(access, "roles:read"), true);
  assert.equal(can(access, "users:manage"), true);
  assert.equal(can(access, "settings:manage"), false);
  assert.equal(can(access, "projects:financials"), false);
});

test("Super Admin has full access and is excluded from editable roles", () => {
  const access = {
    role: "super_admin",
    moduleAccess: Object.fromEntries(managedModules.map((module) => [module, false])),
  };
  assert.equal(editableRoles.includes(access.role), false);
  assert.equal(isAdministrator(access.role), true);
  for (const permissionModule of managedModules) {
    assert.equal(canAssignModule(access.role, permissionModule), false, permissionModule);
    assert.equal(modulePermissionEnabled(access, permissionModule), true, permissionModule);
  }
  assert.equal(can(access, "invoices:write"), true);
  assert.equal(can(access, "projects:financials"), true);
  assert.equal(can(access, "users:manage"), true);
});

test("Admins can manage user roles while only Super Admin can change the Permissions grant", () => {
  assert.equal(can("admin", "permissions:manage"), true);
  assert.equal(can({ role: "admin", moduleAccess: { permissions: false } }, "permissions:manage"), false);
  assert.equal(can({ role: "admin", moduleAccess: { permissions: false } }, "users:manage"), true);
  assert.equal(can({ role: "authenticated", moduleAccess: { permissions: true } }, "permissions:manage"), false);
  assert.equal(canEditUserModule("admin", "admin", "permissions"), false);
  assert.equal(canEditUserModule("super_admin", "admin", "permissions"), true);
  assert.equal(canEditUserModule("super_admin", "authenticated", "permissions"), false);
  assert.equal(canChangeUserRole("admin", "authenticated", "admin"), true);
  assert.equal(canChangeUserRole("admin", "admin", "authenticated"), true);
  assert.equal(canChangeUserRole("admin", "admin", "admin"), true);
  assert.equal(canChangeUserRole("admin", "authenticated", "authenticated"), true);
  assert.equal(canChangeUserRole("admin", "admin", "super_admin"), false);
  assert.equal(canChangeUserRole("admin", "super_admin", "admin"), false);
  assert.equal(canChangeUserRole("super_admin", "admin", "super_admin"), false);
  assert.equal(canChangeUserRole("authenticated", "admin", "authenticated"), false);
  assert.equal(canChangeUserRole("admin", "authenticated", "manager"), false);
  assert.equal(canChangeUserRole("admin", "manager", "authenticated"), true);
  assert.equal(canChangeUserRole("super_admin", "authenticated", "admin"), true);
  assert.equal(canChangeUserRole("super_admin", "admin", "authenticated"), true);
});

test("Image Vault retains existing access and supports per-user overrides", () => {
  for (const role of ["admin", "authenticated", "manager", "staff"]) {
    assert.equal(can(role, "image_vault:read"), role === "admin" || role === "authenticated");
    for (const enabled of [false, true]) {
      const access = { role, moduleAccess: { image_vault: enabled } };
      assert.equal(modulePermissionEnabled(access, "image_vault"), enabled);
      assert.equal(can(access, "image_vault:read"), enabled);
    }
  }
  assert.equal(can({ role: "super_admin", moduleAccess: { image_vault: false } }, "image_vault:read"), true);
});

test("Image Vault editors can edit and publish with vault access", () => {
  const access = { role: "authenticated", moduleAccess: { image_vault_edit: true } };
  assert.deepEqual(imageVaultCapabilities(access), { canEdit: true, canPublish: true });
  assert.equal(can(access, "projects:read"), false);
  assert.equal(isAdministrator(access.role), false);
  assert.deepEqual(imageVaultCapabilities({ ...access, moduleAccess: { ...access.moduleAccess, image_vault: false } }),
    { canEdit: false, canPublish: false });
  assert.equal(managedModules.includes("image_vault_publish"), false);
  assert.deepEqual(imageVaultCapabilities({ ...access, moduleAccess: { image_vault_publish: true } }),
    { canEdit: false, canPublish: false });
  assert.deepEqual(imageVaultCapabilities({ role: "admin", moduleAccess: { image_vault_edit: false } }),
    { canEdit: false, canPublish: false });
  assert.deepEqual(imageVaultCapabilities({ ...access, moduleAccess: {} }), { canEdit: false, canPublish: false });
});
