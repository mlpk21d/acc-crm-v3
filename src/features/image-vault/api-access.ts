import { can, isAdministrator } from "@/features/auth/permissions";
import { getCurrentCrmUser } from "@/features/auth/session";

export function vaultError(error: string, status: number) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function checkVaultAccess(request: Request, options: { mutation?: boolean; admin?: boolean; edit?: boolean } = {}) {
  if (options.mutation && request.headers.get("X-Image-Vault") !== "1") {
    return vaultError("The X-Image-Vault request header is required.", 403);
  }
  const user = await getCurrentCrmUser();
  if (!user) return vaultError("Sign in to Image Vault.", 401);
  if (!can(user, "image_vault:read") || (options.admin && !isAdministrator(user.role)) || (options.edit && !can(user, "image_vault:edit_details"))) {
    return vaultError("You do not have access to this Image Vault action.", 403);
  }
  return null;
}
