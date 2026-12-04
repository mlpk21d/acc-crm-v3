import { z } from "zod";
import { checkVaultAccess, vaultError } from "@/features/image-vault/api-access";
import { vaultCrop, InvalidVaultCrop, VaultCropConflict } from "@/features/image-vault/storage";
type Context = { params: Promise<{ id: string }> };
const selection = z.object({ left: z.number().int().nonnegative(), top: z.number().int().nonnegative(), units: z.number().int().positive(), version: z.uuid() }).strict();
function failure(error: unknown) {
  if (error instanceof InvalidVaultCrop) return vaultError(error.message, 422);
  if (error instanceof VaultCropConflict) return vaultError(error.message, 409);
  console.error("Image Vault crop failed", error);
  return vaultError("Unable to process image crop.", 500);
}
export async function GET(request: Request, { params }: Context) {
  const denied = await checkVaultAccess(request);
  if (denied) return denied;
  try {
    const query = new URL(request.url).searchParams;
    const action = query.get("info") === "1" ? "info" : query.get("source") === "1" ? "source" : "image";
    const result = await vaultCrop((await params).id, action);
    if (!result) return vaultError("Image not found.", 404);
    if (action === "info") return Response.json(result.info, { headers: { "Cache-Control": "private, no-store" } });
    const headers = new Headers({ "Content-Type": "image/jpeg", "Content-Length": String(result.size), "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" });
    if (query.get("download") === "1" && action === "image") {
      const name = result.image.name.replace(/\.[^.]+$/, "") + "_4x5.jpg";
      const fallback = name.replace(/[^a-zA-Z0-9._ -]/g, "_");
      const encoded = encodeURIComponent(name).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
      headers.set("Content-Disposition", `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`);
    }
    return new Response(result.stream, { headers });
  } catch (error) { return failure(error); }
}
export async function PUT(request: Request, { params }: Context) {
  const denied = await checkVaultAccess(request, { edit: true, mutation: true });
  if (denied) return denied;
  const parsed = selection.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return vaultError("Invalid crop selection.", 400);
  try {
    const result = await vaultCrop((await params).id, "save", parsed.data);
    return result ? Response.json(result.info, { headers: { "Cache-Control": "private, no-store" } }) : vaultError("Image not found.", 404);
  } catch (error) { return failure(error); }
}
