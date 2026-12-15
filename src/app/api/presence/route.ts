import { NextResponse } from "next/server";
import { getCurrentCrmUser } from "@/features/auth/session";
import { isAdministrator } from "@/features/auth/permissions";
import { readPresence } from "@/features/presence/data";
import { getDbPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentCrmUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  if (!isAdministrator(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  try {
    return NextResponse.json(await readPresence(getDbPool()), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[CRM presence] Read failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Presence storage unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
