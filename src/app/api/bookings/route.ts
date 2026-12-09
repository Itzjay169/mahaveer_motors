import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { getSessionFromRequest, isStaffRole } from "@/lib/auth";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { bookingSchema } from "@/lib/validation";
import {
  checkRateLimit,
  generateCode,
  getClientIp,
  isAllowedOrigin,
  jsonError,
  recordAuditLog,
  sanitizePlainText,
} from "@/lib/security";
import { z } from "zod";

// Lock #4: Own data only — customers only see their own bookings; staff see all bookings
export async function GET(req: NextRequest) {
  ensureSeeded();
  const session = await getSessionFromRequest(req);
  if (!session) return jsonError("Authentication required", 401);

  const db = getDb();
  if (isStaffRole(session.role)) {
    const rows = db
      .prepare(
        `SELECT b.*, c.brand, c.model, c.variant, c.slug AS car_slug
         FROM bookings b
         LEFT JOIN cars c ON c.id = b.car_id
         ORDER BY b.created_at DESC, b.id DESC`
      )
      .all();
    return NextResponse.json({ bookings: rows });
  }

  const ownRows = db
    .prepare(
      `SELECT b.*, c.brand, c.model, c.variant, c.slug AS car_slug
       FROM bookings b
       LEFT JOIN cars c ON c.id = b.car_id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC, b.id DESC`
    )
    .all(session.id);

  return NextResponse.json({ bookings: ownRows });
}

export async function POST(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);

  const ip = getClientIp(req);
  const rate = checkRateLimit(`booking:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many booking requests. Retry in ${rate.retryAfterSeconds}s.`, 429);
  }

  const parsed = await parseValidatedBody(req, bookingSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const session = await getSessionFromRequest(req);
  const db = getDb();
  const bookingCode = generateCode("BK");

  const res = db
    .prepare(
      `INSERT INTO bookings (booking_code, car_id, user_id, customer_name, customer_phone, customer_email, booking_type, scheduled_date, token_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .run(
      bookingCode,
      d.carId ?? null,
      session?.id ?? null,
      sanitizePlainText(d.customerName),
      sanitizePlainText(d.customerPhone),
      sanitizePlainText(d.customerEmail),
      d.bookingType,
      sanitizePlainText(d.scheduledDate),
      d.tokenAmount
    );

  const bookingId = Number(res.lastInsertRowid);

  if (d.tokenAmount > 0) {
    const commission = Math.round(d.tokenAmount * 0.05);
    db.prepare(
      `INSERT INTO transactions (txn_code, booking_id, user_id, car_id, customer_name, amount, commission_amount, txn_type, payment_method, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'booking_token', 'UPI / Online', 'completed')`
    ).run(
      generateCode("TXN"),
      bookingId,
      session?.id ?? null,
      d.carId ?? null,
      sanitizePlainText(d.customerName),
      d.tokenAmount,
      commission
    );
  }

  recordAuditLog({
    actorId: session?.id ?? null,
    actorEmail: session?.email || d.customerEmail || "guest",
    actorRole: session?.role || "guest",
    action: "BOOKING_CREATED",
    entityType: "booking",
    entityId: bookingCode,
    details: { bookingType: d.bookingType, tokenAmount: d.tokenAmount },
    ipAddress: ip,
  });

  return NextResponse.json(
    { ok: true, id: bookingId, bookingCode },
    { status: 201 }
  );
}

const patchBookingSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum([
    "pending",
    "confirmed",
    "inspection",
    "completed",
    "cancelled",
    "disputed",
  ]),
  disputeReason: z.string().trim().max(400).optional(),
  resolutionNotes: z.string().trim().max(600).optional(),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, patchBookingSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  db.prepare(
    `UPDATE bookings SET
      status = ?,
      dispute_reason = COALESCE(?, dispute_reason),
      resolution_notes = COALESCE(?, resolution_notes),
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    d.status,
    d.disputeReason ? sanitizePlainText(d.disputeReason) : null,
    d.resolutionNotes ? sanitizePlainText(d.resolutionNotes) : null,
    d.id
  );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "BOOKING_UPDATED",
    entityType: "booking",
    entityId: d.id,
    details: { status: d.status },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
