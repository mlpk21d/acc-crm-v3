import { z } from "zod";
import { getPublicVaultImageId } from "@/features/image-vault/catalog";
import { openPublicVaultJpeg, vaultCrop, InvalidVaultCrop } from "@/features/image-vault/storage";

type Context = { params: Promise<{ file: string }> };

export const dynamic = "force-dynamic";

async function serve({ params }: Context, head: boolean) {
  const { file } = await params;
  const cropped = file.endsWith("-4x5.jpg");
  const token = z.uuid().safeParse(file.slice(0, cropped ? -8 : -4));
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!file.endsWith(".jpg") || !token.success) return notFound();

  const id = await getPublicVaultImageId(token.data);
  if (!id) return notFound();
  let image;
  try {
    image = cropped ? await vaultCrop(id, head ? "head" : "image") : await openPublicVaultJpeg(id, head);
  } catch (error) {
    if (error instanceof InvalidVaultCrop) return notFound();
    throw error;
  }
  if (!image) return notFound();

  return new Response(image.stream, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(image.size),
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}

export function GET(_request: Request, context: Context) {
  return serve(context, false);
}

export function HEAD(_request: Request, context: Context) {
  return serve(context, true);
}
