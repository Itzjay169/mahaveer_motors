import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { getClientIp, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "vendors:manage" });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const vendors = db.prepare("SELECT * FROM vendors ORDER BY id DESC").all();
  return NextResponse.json({ vendors }, { headers: guard.headers });
}

const vendorSchema = z.object({
  companyName: z.string().trim().min(2).max(100),
  contactPerson: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(20),
  email: z.string().trim().email().or(z.literal("")).default(""),
  city: z.string().trim().max(60).default("Bhubaneswar"),
  commissionRate: z.coerce.number().min(0).max(25).default(2.5),
});

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "vendors:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, vendorSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO vendors (company_name, contact_person, phone, email, city, kyc_status, commission_rate, status)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, 'active')`
    )
    .run(
      sanitizePlainText(d.companyName),
      sanitizePlainText(d.contactPerson),
      sanitizePlainText(d.phone),
      sanitizePlainText(d.email),
      sanitizePlainText(d.city),
      d.commissionRate
    );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "VENDOR_ONBOARDED",
    entityType: "vendor",
    entityId: Number(res.lastInsertRowid),
    details: { companyName: d.companyName },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) }, { status: 201, headers: guard.headers });
}

const patchVendorSchema = z.object({
  id: z.coerce.number().int().positive(),
  kycStatus: z.enum(["pending", "verified", "rejected"]).optional(),
  status: z.enum(["active", "paused"]).optional(),
  settlePayout: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "vendors:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, patchVendorSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  if (d.settlePayout) {
    db.prepare(
      "UPDATE vendors SET total_payout = total_payout + pending_payout, pending_payout = 0 WHERE id = ?"
    ).run(d.id);
  } else {
    db.prepare(
      "UPDATE vendors SET kyc_status = COALESCE(?, kyc_status), status = COALESCE(?, status) WHERE id = ?"
    ).run(d.kycStatus ?? null, d.status ?? null, d.id);
  }

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "VENDOR_UPDATED",
    entityType: "vendor",
    entityId: d.id,
    details: d,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
