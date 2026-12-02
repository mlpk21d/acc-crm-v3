export const managedRoles = ["authenticated", "admin"] as const;
export type ManagedRole = (typeof managedRoles)[number];
export const crmRoles = [...managedRoles, "manager", "staff"] as const;
export type CrmRole = (typeof crmRoles)[number];
export const crmRoleLabels: Record<CrmRole, string> = {
  admin: "Admin", authenticated: "Authenticated", manager: "Manager", staff: "Staff",
};

const modulePermissions = {
  contacts: ["contacts:read", "contacts:write"],
  projects: ["projects:read", "projects:write"],
  vendors: ["vendors:read"],
  invoices: ["invoices:read", "invoices:write"],
  proposals: ["proposals:read", "proposals:write"],
  door_orders: ["door_orders:read", "door_orders:write"],
  files: ["files:read"],
  roles: ["roles:read"],
  settings: ["settings:manage"],
} as const;

export type ManagedModule = keyof typeof modulePermissions;
export const managedModules = Object.keys(modulePermissions) as ManagedModule[];
export const managedModuleLabels: Record<ManagedModule, string> = {
  contacts: "Contacts", projects: "Projects", vendors: "Vendors", invoices: "Invoices",
  proposals: "Proposals", door_orders: "Door Orders", files: "Files", roles: "Roles", settings: "Settings",
};

export type CrmAccess = {
  role: CrmRole;
  moduleAccess: Partial<Record<ManagedModule, boolean | null>>;
};

type ModulePermission = (typeof modulePermissions)[ManagedModule][number];
export type CrmPermission = ModulePermission | "projects:financials" | "users:manage";

const legacyRead: CrmPermission[] = [
  "contacts:read", "projects:read", "vendors:read", "invoices:read", "door_orders:read", "files:read",
];

const permissions: Record<Exclude<CrmRole, "admin">, ReadonlySet<CrmPermission>> = {
  authenticated: new Set(),
  manager: new Set([...legacyRead, "contacts:write", "projects:write", "invoices:write", "door_orders:write"]),
  staff: new Set(legacyRead),
};

export function canAssignModule(role: CrmRole, module: ManagedModule): boolean {
  return role !== "authenticated" || (module !== "roles" && module !== "settings");
}

export function can(access: CrmAccess | CrmRole, permission: CrmPermission): boolean {
  const role = typeof access === "string" ? access : access.role;
  if (role === "admin") return true;

  if (typeof access !== "string") {
    const permissionModule = managedModules.find((key) => (modulePermissions[key] as readonly CrmPermission[]).includes(permission));
    if (permissionModule && !canAssignModule(role, permissionModule)) return false;
    const override = permissionModule && access.moduleAccess[permissionModule];
    if (typeof override === "boolean") return override;
  }
  return permissions[role].has(permission);
}

export function modulePermissionEnabled(access: CrmAccess, module: ManagedModule): boolean {
  return canAssignModule(access.role, module) && (access.moduleAccess[module] ?? can(access.role, modulePermissions[module][0]));
}
