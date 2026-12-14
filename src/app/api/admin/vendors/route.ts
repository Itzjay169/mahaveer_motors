import { NextRequest, NextResponse } from "next/server";
import { dbAll, dbInsert, dbRun } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { getClientIp, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "vendors:manage" });
  if (guard instanceof NextResponse) return guard;

  const vendors = await dbAll("SELECT * FROM vendors ORDER BY id DESC");
  return NextResponse.json(
    { vendors },
    { headers: { ...guard.headers, "Cache-Control": "no-store, max-age=0" } }
  );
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

  const id = await dbInsert(
    `INSERT INTO vendors (company_name, contact_person, phone, email, city, kyc_status, commission_rate, status)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, 'active')`,
    [
      sanitizePlainText(d.companyName),
      sanitizePlainText(d.contactPerson),
      sanitizePlainText(d.phone),
      sanitizePlainText(d.email),
      sanitizePlainText(d.city),
      d.commissionRate,
    ]
  );

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "VENDOR_ONBOARDED",
    entityType: "vendor",
    entityId: id,
    details: { companyName: d.companyName },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, id }, { status: 201, headers: guard.headers });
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

  if (d.settlePayout) {
    await dbRun(
      "UPDATE vendors SET total_payout = total_payout + pending_payout, pending_payout = 0 WHERE id = ?",
      [d.id]
    );
  } else {
    await dbRun(
      "UPDATE vendors SET kyc_status = COALESCE(?, kyc_status), status = COALESCE(?, status) WHERE id = ?",
      [d.kycStatus ?? null, d.status ?? null, d.id]
    );
  }

  await recordAuditLog({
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
