import { NextRequest, NextResponse } from "next/server";
import { dbAll, dbInsert } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { getClientIp, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const notifications = await dbAll("SELECT * FROM notifications ORDER BY id DESC LIMIT 50");
  return NextResponse.json(
    { notifications },
    { headers: { ...guard.headers, "Cache-Control": "no-store, max-age=0" } }
  );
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

  const id = await dbInsert(
    `INSERT INTO notifications (title, body, segment, priority, sent_by)
     VALUES (?, ?, ?, ?, ?)`,
    [
      sanitizePlainText(d.title),
      sanitizePlainText(d.body),
      d.segment,
      d.priority,
      guard.user.name,
    ]
  );

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "NOTIFICATION_BROADCAST",
    entityType: "notification",
    entityId: id,
    details: { segment: d.segment, priority: d.priority },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, id }, { status: 201, headers: guard.headers });
}
