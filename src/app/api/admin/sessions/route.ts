import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { getClientIp, recordAuditLog } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "users:manage" });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const sessions = db
    .prepare(
      `SELECT s.*, u.name AS user_name, u.email AS user_email, u.role AS user_role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       ORDER BY s.last_active_at DESC, s.id DESC
       LIMIT 60`
    )
    .all();

  return NextResponse.json(
    { sessions, currentJti: guard.user.jti },
    { headers: guard.headers }
  );
}

const revokeSchema = z.object({
  sessionId: z.coerce.number().int().positive(),
});

export async function DELETE(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "users:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, revokeSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;

  const db = getDb();
  db.prepare("UPDATE sessions SET revoked = 1 WHERE id = ?").run(parsed.data.sessionId);

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "SESSION_REVOKED",
    entityType: "session",
    entityId: parsed.data.sessionId,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
