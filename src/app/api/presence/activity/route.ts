import { NextResponse, type NextRequest } from "next/server";
import { getCurrentCrmUser } from "@/features/auth/session";
import { recordActivity } from "@/features/presence/data";
import { getDbPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  // Browser calls are same-origin. Do not accept cross-site submissions.
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.APP_URL || process.env.BETTER_AUTH_URL || request.nextUrl.origin;
  if (!origin || origin !== new URL(expectedOrigin).origin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const user = await getCurrentCrmUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  await recordActivity(getDbPool(), user.id);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
