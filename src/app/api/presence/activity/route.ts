import { NextResponse, type NextRequest } from "next/server";
import { getCurrentCrmUser } from "@/features/auth/session";
import { recordActivity } from "@/features/presence/data";
import { getDbPool } from "@/lib/db";
import { getServerEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  // Browser calls are same-origin. Do not accept cross-site submissions.
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.BETTER_AUTH_URL || getServerEnv().APP_URL;
  if (!origin || origin !== new URL(expectedOrigin).origin) {
    console.warn("[CRM presence] Activity rejected: origin mismatch");
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const user = await getCurrentCrmUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    await recordActivity(getDbPool(), user.id);
  } catch (error) {
    console.error("[CRM presence] Activity write failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Presence storage unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
