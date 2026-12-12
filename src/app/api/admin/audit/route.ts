import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "users:manage" });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const limit = Math.min(200, Math.max(10, Number(req.nextUrl.searchParams.get("limit")) || 80));
  const action = req.nextUrl.searchParams.get("action")?.trim();

  const logs = action
    ? db
        .prepare("SELECT * FROM audit_logs WHERE action LIKE ? ORDER BY id DESC LIMIT ?")
        .all(`%${action}%`, limit)
    : db
        .prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?")
        .all(limit);

  return NextResponse.json({ logs }, { headers: guard.headers });
}
