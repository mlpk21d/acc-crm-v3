export const managedRoles = ["authenticated", "admin"] as const;
export type ManagedRole = (typeof managedRoles)[number];
export const crmRoles = [...managedRoles, "manager", "staff"] as const;
export type CrmRole = (typeof crmRoles)[number];
export const crmRoleLabels: Record<CrmRole, string> = {
  admin: "Admin", authenticated: "Authenticated", manager: "Manager", staff: "Staff",
};

export const managedModules = ["contacts", "projects"] as const;
export type ManagedModule = (typeof managedModules)[number];
export type CrmAccess = {
  role: CrmRole;
  moduleAccess: Record<ManagedModule, boolean | null>;
};

export type CrmPermission =
  | "contacts:read"
  | "contacts:write"
  | "projects:read"
  | "projects:write"
  | "invoices:read"
  | "invoices:write"
  | "settings:manage"
  | "users:manage";

const permissions: Record<CrmRole, ReadonlySet<CrmPermission>> = {
  authenticated: new Set(),
  admin: new Set([
    "contacts:read", "contacts:write", "projects:read", "projects:write",
    "invoices:read", "invoices:write", "settings:manage", "users:manage",
  ]),
  manager: new Set([
    "contacts:read", "contacts:write", "projects:read", "projects:write",
    "invoices:read", "invoices:write",
  ]),
  staff: new Set([
    "contacts:read", "projects:read", "invoices:read",
  ]),
};

export function can(access: CrmAccess | CrmRole, permission: CrmPermission): boolean {
  const role = typeof access === "string" ? access : access.role;
  if (role === "admin" || typeof access === "string") return permissions[role].has(permission);

  const [module] = permission.split(":");
  if (module === "contacts" || module === "projects") {
    const override = access.moduleAccess[module];
    if (override !== null) return override;
  }
  return permissions[role].has(permission);
}

export function modulePermissionEnabled(access: CrmAccess, module: ManagedModule): boolean {
  return access.moduleAccess[module] ?? permissions[access.role].has(`${module}:read`);
}
