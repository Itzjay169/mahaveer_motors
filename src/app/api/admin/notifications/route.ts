import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { getClientIp, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const notifications = db
    .prepare("SELECT * FROM notifications ORDER BY id DESC LIMIT 50")
    .all();
  return NextResponse.json({ notifications }, { headers: guard.headers });
}

const notifSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(5).max(800),
  segment: z.enum(["all", "customers", "vendors", "staff"]).default("all"),
  priority: z.enum(["info", "promo", "urgent"]).default("info"),
});

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, notifSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO notifications (title, body, segment, priority, sent_by)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      sanitizePlainText(d.title),
      sanitizePlainText(d.body),
      d.segment,
      d.priority,
      guard.user.name
    );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "NOTIFICATION_BROADCAST",
    entityType: "notification",
    entityId: Number(res.lastInsertRowid),
    details: { segment: d.segment, priority: d.priority },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) }, { status: 201, headers: guard.headers });
}
