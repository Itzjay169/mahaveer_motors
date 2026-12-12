import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { getClientIp, jsonError, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const coupons = db.prepare("SELECT * FROM coupons ORDER BY id DESC").all();
  return NextResponse.json({ coupons }, { headers: guard.headers });
}

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must look like 2027-03-31")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Please enter a real calendar date");

const couponSchema = z
  .object({
    code: z.string().trim().min(3).max(24),
    title: z.string().trim().min(3).max(100),
    discountType: z.enum(["flat", "percentage"]),
    discountValue: z.coerce.number().int().positive(),
    minCarPrice: z.coerce.number().int().min(0).default(0),
    maxDiscount: z.coerce.number().int().min(0).default(0),
    usageLimit: z.coerce.number().int().min(1).max(10000).default(50),
    validFrom: isoDate,
    validUntil: isoDate,
  })
  .refine((c) => c.discountType !== "percentage" || c.discountValue <= 100, {
    message: "A percentage discount cannot be more than 100%",
    path: ["discountValue"],
  })
  .refine((c) => c.validUntil >= c.validFrom, {
    message: "Valid-until date must be on or after the valid-from date",
    path: ["validUntil"],
  });

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "coupons:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, couponSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;
  const upperCode = sanitizePlainText(d.code.toUpperCase());

  const db = getDb();
  const exists = db.prepare("SELECT id FROM coupons WHERE code = ?").get(upperCode);
  if (exists) return jsonError("Coupon code already exists", 409, guard.headers);

  const res = db
    .prepare(
      `INSERT INTO coupons (code, title, discount_type, discount_value, min_car_price, max_discount, usage_limit, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      upperCode,
      sanitizePlainText(d.title),
      d.discountType,
      d.discountValue,
      d.minCarPrice,
      d.maxDiscount,
      d.usageLimit,
      sanitizePlainText(d.validFrom),
      sanitizePlainText(d.validUntil)
    );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "COUPON_CREATED",
    entityType: "coupon",
    entityId: upperCode,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) }, { status: 201, headers: guard.headers });
}

const toggleCouponSchema = z.object({
  id: z.coerce.number().int().positive(),
  isActive: z.boolean(),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "coupons:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, toggleCouponSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;

  const db = getDb();
  db.prepare("UPDATE coupons SET is_active = ? WHERE id = ?").run(
    parsed.data.isActive ? 1 : 0,
    parsed.data.id
  );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "COUPON_TOGGLED",
    entityType: "coupon",
    entityId: parsed.data.id,
    details: { isActive: parsed.data.isActive },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
