import { NextRequest, NextResponse } from "next/server";
import { dbAll } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "users:manage" });
  if (guard instanceof NextResponse) return guard;

  const limit = Math.min(200, Math.max(10, Number(req.nextUrl.searchParams.get("limit")) || 80));
  const action = req.nextUrl.searchParams.get("action")?.trim();

  const logs = action
    ? await dbAll(
        "SELECT * FROM audit_logs WHERE LOWER(action) LIKE LOWER(?) ORDER BY id DESC LIMIT ?",
        [`%${action}%`, limit]
      )
    : await dbAll("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?", [limit]);

  return NextResponse.json(
    { logs },
    { headers: { ...guard.headers, "Cache-Control": "no-store, max-age=0" } }
  );
}
