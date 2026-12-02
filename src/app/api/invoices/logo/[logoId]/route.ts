import { z } from "zod";

import { can } from "@/features/auth/permissions";
import { getCurrentCrmUser } from "@/features/auth/session";
import { getDbPool } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ logoId: string }> }) {
  const user = await getCurrentCrmUser();
  if (!user || !can(user, "invoices:read")) return new Response(null, { status: user ? 403 : 401 });
  const { logoId } = await params;
  if (!z.uuid().safeParse(logoId).success) return new Response(null, { status: 404 });
  const { rows: [logo] } = await getDbPool().query<{ image: Buffer }>(
    "SELECT image FROM public.invoice_logos WHERE id = $1", [logoId],
  );
  if (!logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(logo.image), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
