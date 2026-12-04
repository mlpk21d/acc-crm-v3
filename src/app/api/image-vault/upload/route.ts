import { checkVaultAccess, vaultError } from "@/features/image-vault/api-access";
import { InvalidVaultImage, storeVaultImage } from "@/features/image-vault/storage";

export async function POST(request: Request) {
  const denied = await checkVaultAccess(request, { admin: true, mutation: true });
  if (denied) return denied;
  if (!request.body) return vaultError("Choose an image to upload.", 400);

  const filename = new URL(request.url).searchParams.get("name") ?? "image";
  try {
    const image = await storeVaultImage(request.body, filename, request.signal);
    return Response.json(image, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof InvalidVaultImage) return vaultError(error.message, 422);
    console.error("Image Vault upload failed", error);
    return vaultError("The server could not save the image.", 500);
  }
}
