import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { generateCode, getClientIp, jsonError, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { carExists } from "@/lib/refs";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: ["payments:read", "payments:refund"] });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const transactions = db
    .prepare(
      `SELECT t.*, c.brand, c.model
       FROM transactions t
       LEFT JOIN cars c ON c.id = t.car_id
       ORDER BY t.created_at DESC, t.id DESC`
    )
    .all();

  return NextResponse.json({ transactions }, { headers: guard.headers });
}

const createTxnSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  carId: z.coerce.number().int().positive().nullable().optional(),
  amount: z.coerce.number().int().positive().max(100000000),
  commissionAmount: z.coerce.number().int().min(0).max(10000000).default(0),
  txnType: z.enum(["booking_token", "vehicle_sale", "refinance_payout", "car_spa"]),
  paymentMethod: z.string().trim().min(2).max(60),
});

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "payments:refund" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, createTxnSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  if (d.carId && !carExists(d.carId)) {
    return jsonError("Vehicle not found", 404, guard.headers);
  }

  const db = getDb();
  const txnCode = generateCode("TXN");
  db.prepare(
    `INSERT INTO transactions (txn_code, car_id, customer_name, amount, commission_amount, txn_type, payment_method, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'completed')`
  ).run(
    txnCode,
    d.carId ?? null,
    sanitizePlainText(d.customerName),
    d.amount,
    d.commissionAmount,
    d.txnType,
    sanitizePlainText(d.paymentMethod)
  );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "TRANSACTION_RECORDED",
    entityType: "transaction",
    entityId: txnCode,
    details: { amount: d.amount, txnType: d.txnType },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, txnCode }, { status: 201, headers: guard.headers });
}

const refundSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["completed", "pending", "failed", "refunded"]),
  refundReason: z.string().trim().max(300).optional(),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "payments:refund" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, refundSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  const updated = db.prepare("UPDATE transactions SET status = ?, refund_reason = COALESCE(?, refund_reason) WHERE id = ?").run(
    d.status,
    d.refundReason ? sanitizePlainText(d.refundReason) : null,
    d.id
  );
  if (updated.changes === 0) return jsonError("Transaction not found", 404, guard.headers);

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: d.status === "refunded" ? "TRANSACTION_REFUNDED" : "TRANSACTION_UPDATED",
    entityType: "transaction",
    entityId: d.id,
    details: { status: d.status, refundReason: d.refundReason },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
