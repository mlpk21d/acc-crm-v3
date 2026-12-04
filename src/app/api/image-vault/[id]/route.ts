import { getDbPool } from "@/lib/db";
import { checkVaultAccess, vaultError } from "@/features/image-vault/api-access";
import { deleteVaultImage, openVaultImage, setVaultImageUsed } from "@/features/image-vault/storage";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const denied = await checkVaultAccess(request);
  if (denied) return denied;

  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const preview = query.get("preview") === "1";
  const file = await openVaultImage(id, preview);
  if (!file) return vaultError("Image not found.", 404);

  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": preview ? "image/webp" : file.image.mime,
    "Content-Length": String(file.size),
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  if (!preview && query.get("view") !== "1") {
    const name = file.image.mime === "image/jpeg" ? file.image.name.replace(/\.[^.]+$/, ".jpg") : file.image.name;
    const filename = encodeURIComponent(name).replace(/['()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
    const fallback = name.replace(/[^a-zA-Z0-9._ -]/g, "_");
    headers.set("Content-Disposition", `attachment; filename="${fallback}"; filename*=UTF-8''${filename}`);
  }
  return new Response(file.stream, { headers });
}

export async function PATCH(request: Request, { params }: Context) {
  const denied = await checkVaultAccess(request, { mutation: true });
  if (denied) return denied;
  const used = new URL(request.url).searchParams.get("used");
  if (used !== "true" && used !== "false") return vaultError("Set used to true or false.", 400);

  const { id } = await params;
  if (!await setVaultImageUsed(id, used === "true")) return vaultError("Image not found.", 404);
  return new Response(null, { status: 204 });
}

export async function DELETE(request: Request, { params }: Context) {
  const denied = await checkVaultAccess(request, { admin: true, mutation: true });
  if (denied) return denied;

  const { id } = await params;
  if (!await deleteVaultImage(id)) return vaultError("Image not found.", 404);
  try {
    await getDbPool().query("DELETE FROM public.image_vault_catalog WHERE image_id=$1", [id]);
  } catch (error) {
    console.error("Image Vault catalog cleanup failed", error);
  }
  return new Response(null, { status: 204 });
}
