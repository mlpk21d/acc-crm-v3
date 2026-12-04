import { checkVaultAccess } from "@/features/image-vault/api-access";
import { listVaultImages } from "@/features/image-vault/storage";

export async function GET(request: Request) {
  const denied = await checkVaultAccess(request);
  if (denied) return denied;

  const { images, ...pagination } = await listVaultImages(new URL(request.url).searchParams.get("page"));
  return Response.json({
    ...pagination,
    images: images.map((image) => ({
      ...image,
      downloadUrl: `/api/image-vault/${image.id}`,
      thumbnailUrl: `/api/image-vault/${image.id}?preview=1`,
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
