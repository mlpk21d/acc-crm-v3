export const managedRoles = ["authenticated", "admin"] as const;
export type ManagedRole = (typeof managedRoles)[number];
export const editableRoles = [...managedRoles, "manager", "staff"] as const;
export const crmRoles = [...editableRoles, "super_admin"] as const;
export type CrmRole = (typeof crmRoles)[number];
export const crmRoleLabels: Record<CrmRole, string> = {
  super_admin: "Super Admin", admin: "Admin", authenticated: "Authenticated", manager: "Manager", staff: "Staff",
};

const modulePermissions = {
  contacts: ["contacts:read", "contacts:write"],
  projects: ["projects:read", "projects:write"],
  vendors: ["vendors:read"],
  invoices: ["invoices:read", "invoices:write"],
  proposals: ["proposals:read", "proposals:write"],
  door_orders: ["door_orders:read", "door_orders:write"],
  files: ["files:read"],
  image_vault: ["image_vault:read"],
  image_vault_edit: ["image_vault:edit_details"],
  image_vault_publish: ["image_vault:publish"],
  roles: ["roles:read"],
  permissions: ["permissions:manage"],
  settings: ["settings:manage"],
} as const;

export type ManagedModule = keyof typeof modulePermissions;
export const managedModules = Object.keys(modulePermissions) as ManagedModule[];
export const managedModuleLabels: Record<ManagedModule, string> = {
  contacts: "Contacts", projects: "Projects", vendors: "Vendors", invoices: "Invoices",
  proposals: "Proposals", door_orders: "Door Orders", files: "Files", image_vault: "Image Vault", image_vault_edit: "Edit Image Vault Details", image_vault_publish: "Publish Vault Images", roles: "Roles", permissions: "Permissions", settings: "Settings",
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

const permissions: Record<Exclude<CrmRole, "admin" | "super_admin">, ReadonlySet<CrmPermission>> = {
  authenticated: new Set(["image_vault:read"]),
  manager: new Set([...legacyRead, "contacts:write", "projects:write", "invoices:write", "door_orders:write"]),
  staff: new Set(legacyRead),
};

export function isAdministrator(role: CrmRole): boolean {
  return role === "admin" || role === "super_admin";
}

export function canAssignModule(role: CrmRole, module: ManagedModule): boolean {
  if (role === "super_admin" || (role === "admin" && module === "roles")) return false;
  if (module === "permissions") return role === "admin";
  return role !== "authenticated" || (module !== "roles" && module !== "settings");
}

export function canEditUserModule(actorRole: CrmRole, targetRole: CrmRole, module: ManagedModule): boolean {
  return isAdministrator(actorRole) && canAssignModule(targetRole, module)
    && (module !== "permissions" || actorRole === "super_admin");
}

export function canChangeUserRole(actorRole: CrmRole, currentRole: CrmRole, nextRole: CrmRole): boolean {
  if (!isAdministrator(actorRole) || currentRole === "super_admin" || nextRole === "super_admin") return false;
  if (nextRole === currentRole) return true;
  if (nextRole === "manager" || nextRole === "staff") return false;
  // Admins may assign or remove Admin roles, including on other Admin accounts.
  // The permanent Super Admin remains unassignable and uneditable.
  return true;
}

function moduleOverride(access: CrmAccess, module: ManagedModule): boolean | null | undefined {
  if (!canAssignModule(access.role, module)) return access.role === "admin";
  return access.moduleAccess[module];
}

export function can(access: CrmAccess | CrmRole, permission: CrmPermission): boolean {
  const role = typeof access === "string" ? access : access.role;
  if (role === "super_admin") return true;

  if (typeof access !== "string") {
    if (permission === "projects:financials") return role === "admin" && can(access, "projects:read");

    const permissionModule = managedModules.find((key) => (modulePermissions[key] as readonly CrmPermission[]).includes(permission));
    if (permissionModule) {
      const override = moduleOverride(access, permissionModule);
      if (typeof override === "boolean") return override;
    }
  }

  return role === "admin" || permissions[role].has(permission);
}

export function modulePermissionEnabled(access: CrmAccess, module: ManagedModule): boolean {
  return can(access, modulePermissions[module][0]);
}

export function imageVaultCapabilities(access: CrmAccess) {
  const canRead = can(access, "image_vault:read");
  const canEdit = canRead && can(access, "image_vault:edit_details");
  return {
    canEdit,
    canPublish: canEdit || (canRead && can(access, "image_vault:publish")),
  };
}
