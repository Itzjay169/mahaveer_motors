import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/seed";
import { dbAll, dbInsert, dbRun } from "@/lib/db";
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
  await ensureSeeded();
  const session = await getSessionFromRequest(req);
  const staff = Boolean(
    session && isStaffRole(session.role) && hasPermission(session, "moderation:manage")
  );

  if (staff && req.nextUrl.searchParams.get("all") === "true") {
    const rows = await dbAll(
      `SELECT r.*, c.brand, c.model
       FROM reviews r
       LEFT JOIN cars c ON c.id = r.car_id
       ORDER BY r.created_at DESC, r.id DESC`
    );
    return NextResponse.json(
      { reviews: rows },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const carId = req.nextUrl.searchParams.get("carId");
  const rows = carId
    ? await dbAll(
        "SELECT id, car_id, author_name, rating, comment, created_at FROM reviews WHERE car_id = ? AND moderation_status = 'approved' ORDER BY id DESC",
        [Number(carId)]
      )
    : await dbAll(
        "SELECT r.id, r.car_id, r.author_name, r.rating, r.comment, r.created_at, c.brand, c.model FROM reviews r LEFT JOIN cars c ON c.id = r.car_id WHERE r.moderation_status = 'approved' ORDER BY r.id DESC LIMIT 12"
      );

  return NextResponse.json(
    { reviews: rows },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);

  const ip = getClientIp(req);
  const rate = checkRateLimit(`review:${ip}`, 8, 30 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many review submissions. Retry in ${rate.retryAfterSeconds}s.`, 429);
  }

  const parsed = await parseValidatedBody(req, reviewSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  if (d.carId && !(await carExists(d.carId))) {
    return jsonError("This vehicle is no longer available.", 404);
  }

  // Content Moderation (#14): Auto-flag reviews with URLs or suspicious terms into queue
  const hasUrl = /(https?:\/\/|www\.)/i.test(d.comment);
  const moderationStatus = hasUrl ? "flagged" : "pending";
  const flagReason = hasUrl ? "Auto-flagged: contains external URL" : "";

  const session = await getSessionFromRequest(req);
  const createdId = await dbInsert(
    `INSERT INTO reviews (car_id, user_id, author_name, rating, comment, moderation_status, flag_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      d.carId ?? null,
      session?.id ?? null,
      sanitizePlainText(d.authorName),
      d.rating,
      sanitizePlainText(d.comment),
      moderationStatus,
      flagReason,
    ]
  );

  return NextResponse.json(
    {
      ok: true,
      id: createdId,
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

  await dbRun(
    "UPDATE reviews SET moderation_status = ?, flag_reason = COALESCE(?, flag_reason) WHERE id = ?",
    [
      d.moderationStatus,
      d.flagReason ? sanitizePlainText(d.flagReason) : null,
      d.id,
    ]
  );

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "REVIEW_MODERATED",
    entityType: "review",
    entityId: d.id,
    details: { moderationStatus: d.moderationStatus },
    ipAddress: getClientIp(req),
  });

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
