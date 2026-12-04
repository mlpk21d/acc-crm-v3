import { can, isAdministrator } from "@/features/auth/permissions";
import { getCurrentCrmUser } from "@/features/auth/session";
import { vaultError } from "@/features/image-vault/api-access";
import { updateVaultCatalog } from "@/features/image-vault/catalog";
import { catalogChangeSchema } from "@/features/image-vault/catalog-model";

export async function POST(request: Request) {
  if (request.headers.get("X-Image-Vault") !== "1") return vaultError("The X-Image-Vault request header is required.", 403);
  const user = await getCurrentCrmUser();
  if (!user) return vaultError("Sign in to Image Vault.", 401);
  if (!can(user, "image_vault:read")) return vaultError("Image Vault access is required.", 403);

  const input = catalogChangeSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return vaultError("Check the selected images and details. Select at most 1,000 images per action.", 400);
  const change = input.data;
  const publishing = change.action === "make-public" || change.action === "make-private";
  if (publishing ? !can(user, "image_vault:publish") : !isAdministrator(user.role) || !can(user, "projects:read")) {
    return vaultError("You do not have access to this Image Vault action.", 403);
  }

  try {
    const result = await updateVaultCatalog(change);
    if (!result) return vaultError("That project is no longer available.", 404);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Image Vault catalog update failed", error);
    return vaultError("Unable to update the selected images. Try again.", 500);
  }
}
