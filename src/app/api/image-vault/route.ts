import { checkVaultAccess, vaultError } from "@/features/image-vault/api-access";
import { z } from "zod";
import { listVaultCatalog, listVaultProjects } from "@/features/image-vault/catalog";

export async function GET(request: Request) {
  const denied = await checkVaultAccess(request);
  if (denied) return denied;

  const query = new URL(request.url).searchParams;
  const project = z.uuid().optional().safeParse(query.get("projectId") ?? undefined);
  if (!project.success) return vaultError("Invalid project ID.", 400);
  const [{ images, ...pagination }, projects] = await Promise.all([
    listVaultCatalog(query.get("page"), project.data, query.get("unused") === "true"),
    listVaultProjects(false),
  ]);
  return Response.json({
    ...pagination,
    projects,
    images: images.map((image) => ({
      ...image,
      downloadUrl: `/api/image-vault/${image.id}`,
      thumbnailUrl: `/api/image-vault/${image.id}?preview=1`,
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
