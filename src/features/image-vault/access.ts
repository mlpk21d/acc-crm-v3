import { isAdministrator, type CrmRole } from "@/features/auth/permissions";

export function canBrowseImageVault(role: CrmRole): boolean {
  return role === "authenticated" || isAdministrator(role);
}
