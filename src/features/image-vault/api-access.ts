import { isAdministrator } from "@/features/auth/permissions";
import { getCurrentCrmUser } from "@/features/auth/session";
import { canBrowseImageVault } from "./access";

export function vaultError(error: string, status: number) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function checkVaultAccess(request: Request, options: { mutation?: boolean; admin?: boolean } = {}) {
  if (options.mutation && request.headers.get("X-Image-Vault") !== "1") {
    return vaultError("The X-Image-Vault request header is required.", 403);
  }
  const user = await getCurrentCrmUser();
  if (!user) return vaultError("Sign in to Image Vault.", 401);
  if (!canBrowseImageVault(user.role) || (options.admin && !isAdministrator(user.role))) {
    return vaultError("You do not have access to this Image Vault action.", 403);
  }
  return null;
}
