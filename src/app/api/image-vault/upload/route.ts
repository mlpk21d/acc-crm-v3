import { checkVaultAccess, vaultError } from "@/features/image-vault/api-access";
import { InvalidVaultImage, storeVaultImage, VaultUploadTooLarge } from "@/features/image-vault/storage";
import { vaultUploadLimitLabel, vaultUploadMaxBytes } from "@/features/image-vault/upload-limit";

const tooLarge = () => vaultError(`The upload exceeds the ${vaultUploadLimitLabel} limit.`, 413);

export async function POST(request: Request) {
  const denied = await checkVaultAccess(request, { admin: true, mutation: true });
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > vaultUploadMaxBytes) return tooLarge();
  if (!request.body) return vaultError("Choose an image to upload.", 400);

  const filename = new URL(request.url).searchParams.get("name") ?? "image";
  try {
    const image = await storeVaultImage(request.body, filename, request.signal);
    const headers = { "Cache-Control": "no-store" };
    if (!image) return Response.json({ skipped: true, reason: "duplicate_name" }, { headers });
    return Response.json(image, { status: 201, headers });
  } catch (error) {
    if (error instanceof VaultUploadTooLarge) return tooLarge();
    if (error instanceof InvalidVaultImage) return vaultError(error.message, 422);
    console.error("Image Vault upload failed", error);
    return vaultError("The server could not save the image.", 500);
  }
}
