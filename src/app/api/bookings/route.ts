import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { dbAll, dbGet, dbInsert, dbRun, getSqliteDb, isPostgresEnabled } from "@/lib/db";
import { getSessionFromRequest, hasPermission, isStaffRole } from "@/lib/auth";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { bookingSchema } from "@/lib/validation";
import { carExists } from "@/lib/refs";
import { todayIso } from "@/lib/format";
import { forwardToWebform } from "@/lib/webform";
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
  await ensureSeeded();
  const session = await getSessionFromRequest(req);
  if (!session) return jsonError("Authentication required", 401);

  if (isStaffRole(session.role)) {
    if (!hasPermission(session, "bookings:read") && !hasPermission(session, "bookings:manage")) {
      return jsonError("Insufficient role permissions", 403);
    }
    const rows = await dbAll(
      `SELECT b.*, c.brand, c.model, c.variant, c.slug AS car_slug
       FROM bookings b
       LEFT JOIN cars c ON c.id = b.car_id
       ORDER BY b.created_at DESC, b.id DESC`
    );
    return NextResponse.json(
      { bookings: rows },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const ownRows = await dbAll(
    `SELECT b.*, c.brand, c.model, c.variant, c.slug AS car_slug
     FROM bookings b
     LEFT JOIN cars c ON c.id = b.car_id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC, b.id DESC`,
    [session.id]
  );

  return NextResponse.json(
    { bookings: ownRows },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);

  const ip = getClientIp(req);
  const rate = checkRateLimit(`booking:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many booking requests. Retry in ${rate.retryAfterSeconds}s.`, 429);
  }

  const parsed = await parseValidatedBody(req, bookingSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  if (d.carId && !(await carExists(d.carId))) {
    return jsonError("This vehicle is no longer available. Please pick another car.", 404);
  }
  if (d.scheduledDate < todayIso()) {
    return jsonError("Please choose today's date or a later date.", 400);
  }

  const session = await getSessionFromRequest(req);
  const bookingCode = generateCode("BK");

  const customerName = sanitizePlainText(d.customerName);
  const customerPhone = sanitizePlainText(d.customerPhone);
  const customerEmail = sanitizePlainText(d.customerEmail);

  let bookingId: number;
  if (d.tokenAmount > 0) {
    const commission = Math.round(d.tokenAmount * 0.05);
    const txnCode = generateCode("TXN");
    if (isPostgresEnabled()) {
      const inserted = await dbGet<{ id: number }>(
        `WITH inserted_booking AS (
           INSERT INTO bookings (booking_code, car_id, user_id, customer_name, customer_phone, customer_email, booking_type, scheduled_date, token_amount, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
           RETURNING id
         ), inserted_txn AS (
           INSERT INTO transactions (txn_code, booking_id, user_id, car_id, customer_name, amount, commission_amount, txn_type, payment_method, status)
           SELECT ?, id, ?, ?, ?, ?, ?, 'booking_token', 'UPI / Online', 'pending'
           FROM inserted_booking
         )
         SELECT id FROM inserted_booking`,
        [
          bookingCode,
          d.carId ?? null,
          session?.id ?? null,
          customerName,
          customerPhone,
          customerEmail,
          d.bookingType,
          d.scheduledDate,
          d.tokenAmount,
          txnCode,
          session?.id ?? null,
          d.carId ?? null,
          customerName,
          d.tokenAmount,
          commission,
        ]
      );
      bookingId = Number(inserted?.id ?? 0);
    } else {
      const sqliteDb = getSqliteDb();
      sqliteDb.exec("BEGIN");
      try {
        const res = sqliteDb
          .prepare(
            `INSERT INTO bookings (booking_code, car_id, user_id, customer_name, customer_phone, customer_email, booking_type, scheduled_date, token_amount, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
          )
          .run(
            bookingCode,
            d.carId ?? null,
            session?.id ?? null,
            customerName,
            customerPhone,
            customerEmail,
            d.bookingType,
            d.scheduledDate,
            d.tokenAmount
          );
        bookingId = Number(res.lastInsertRowid);
        sqliteDb
          .prepare(
            `INSERT INTO transactions (txn_code, booking_id, user_id, car_id, customer_name, amount, commission_amount, txn_type, payment_method, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'booking_token', 'UPI / Online', 'pending')`
          )
          .run(
            txnCode,
            bookingId,
            session?.id ?? null,
            d.carId ?? null,
            customerName,
            d.tokenAmount,
            commission
          );
        sqliteDb.exec("COMMIT");
      } catch (error) {
        sqliteDb.exec("ROLLBACK");
        throw error;
      }
    }
  } else {
    bookingId = await dbInsert(
      `INSERT INTO bookings (booking_code, car_id, user_id, customer_name, customer_phone, customer_email, booking_type, scheduled_date, token_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        bookingCode,
        d.carId ?? null,
        session?.id ?? null,
        customerName,
        customerPhone,
        customerEmail,
        d.bookingType,
        d.scheduledDate,
        d.tokenAmount,
      ]
    );
  }

  const webform = await forwardToWebform({
    subject: `New ${d.bookingType.replace("_", " ")} (${bookingCode}) from ${customerName}`,
    name: customerName,
    phone: customerPhone,
    email: customerEmail,
    message: `Booking ${bookingCode} (${d.bookingType}) scheduled for ${d.scheduledDate}${d.tokenAmount > 0 ? `, token amount INR ${d.tokenAmount}` : ""}.`,
    extra: {
      booking_code: bookingCode,
      booking_type: d.bookingType,
      scheduled_date: d.scheduledDate,
      token_amount: d.tokenAmount,
      car_id: d.carId,
    },
  });

  await recordAuditLog({
    actorId: session?.id ?? null,
    actorEmail: session?.email || d.customerEmail || "guest",
    actorRole: session?.role || "guest",
    action: "BOOKING_CREATED",
    entityType: "booking",
    entityId: bookingCode,
    details: { bookingType: d.bookingType, tokenAmount: d.tokenAmount, webformForwarded: webform.forwarded },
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
  const guard = await requireAuth(req, { staffOnly: true, permission: "bookings:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, patchBookingSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const updateResult = await dbRun(
    `UPDATE bookings SET
      status = ?,
      dispute_reason = COALESCE(?, dispute_reason),
      resolution_notes = COALESCE(?, resolution_notes),
      updated_at = datetime('now')
     WHERE id = ?`,
    [
      d.status,
      d.disputeReason ? sanitizePlainText(d.disputeReason) : null,
      d.resolutionNotes ? sanitizePlainText(d.resolutionNotes) : null,
      d.id,
    ]
  );
  if (updateResult.changes === 0) {
    return jsonError("Booking not found", 404, guard.headers);
  }

  await recordAuditLog({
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
