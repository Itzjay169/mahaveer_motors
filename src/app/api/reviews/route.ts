import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { getSessionFromRequest, hasPermission, isStaffRole } from "@/lib/auth";
import { carExists } from "@/lib/refs";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { reviewSchema } from "@/lib/validation";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
  jsonError,
  recordAuditLog,
  sanitizePlainText,
} from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  ensureSeeded();
  const db = getDb();
  const session = await getSessionFromRequest(req);
  const staff = Boolean(
    session && isStaffRole(session.role) && hasPermission(session, "moderation:manage")
  );

  if (staff && req.nextUrl.searchParams.get("all") === "true") {
    const rows = db
      .prepare(
        `SELECT r.*, c.brand, c.model
         FROM reviews r
         LEFT JOIN cars c ON c.id = r.car_id
         ORDER BY r.created_at DESC, r.id DESC`
      )
      .all();
    return NextResponse.json({ reviews: rows });
  }

  const carId = req.nextUrl.searchParams.get("carId");
  const rows = carId
    ? db
        .prepare(
          "SELECT id, car_id, author_name, rating, comment, created_at FROM reviews WHERE car_id = ? AND moderation_status = 'approved' ORDER BY id DESC"
        )
        .all(Number(carId))
    : db
        .prepare(
          "SELECT r.id, r.car_id, r.author_name, r.rating, r.comment, r.created_at, c.brand, c.model FROM reviews r LEFT JOIN cars c ON c.id = r.car_id WHERE r.moderation_status = 'approved' ORDER BY r.id DESC LIMIT 12"
        )
        .all();

  return NextResponse.json({ reviews: rows });
}

export async function POST(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);

  const ip = getClientIp(req);
  const rate = checkRateLimit(`review:${ip}`, 8, 30 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many review submissions. Retry in ${rate.retryAfterSeconds}s.`, 429);
  }

  const parsed = await parseValidatedBody(req, reviewSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  if (d.carId && !carExists(d.carId)) {
    return jsonError("This vehicle is no longer available.", 404);
  }

  // Content Moderation (#14): Auto-flag reviews with URLs or suspicious terms into queue
  const hasUrl = /(https?:\/\/|www\.)/i.test(d.comment);
  const moderationStatus = hasUrl ? "flagged" : "pending";
  const flagReason = hasUrl ? "Auto-flagged: contains external URL" : "";

  const session = await getSessionFromRequest(req);
  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO reviews (car_id, user_id, author_name, rating, comment, moderation_status, flag_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      d.carId ?? null,
      session?.id ?? null,
      sanitizePlainText(d.authorName),
      d.rating,
      sanitizePlainText(d.comment),
      moderationStatus,
      flagReason
    );

  return NextResponse.json(
    {
      ok: true,
      id: Number(res.lastInsertRowid),
      moderationStatus,
      message: "Thank you! Your review has been submitted for moderation.",
    },
    { status: 201 }
  );
}

const moderateSchema = z.object({
  id: z.coerce.number().int().positive(),
  moderationStatus: z.enum(["approved", "pending", "flagged", "removed"]),
  flagReason: z.string().trim().max(240).optional(),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "moderation:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, moderateSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  db.prepare(
    "UPDATE reviews SET moderation_status = ?, flag_reason = COALESCE(?, flag_reason) WHERE id = ?"
  ).run(
    d.moderationStatus,
    d.flagReason ? sanitizePlainText(d.flagReason) : null,
    d.id
  );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "REVIEW_MODERATED",
    entityType: "review",
    entityId: d.id,
    details: { moderationStatus: d.moderationStatus },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
