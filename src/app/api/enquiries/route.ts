import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { enquirySchema } from "@/lib/validation";
import { carExists } from "@/lib/refs";
import { forwardToWebform } from "@/lib/webform";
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
  const guard = await requireAuth(req, { staffOnly: true, permission: "enquiries:manage" });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*, c.brand, c.model, c.variant
       FROM enquiries e
       LEFT JOIN cars c ON c.id = e.car_id
       ORDER BY e.created_at DESC, e.id DESC`
    )
    .all();

  return NextResponse.json({ enquiries: rows }, { headers: guard.headers });
}

export async function POST(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);

  const ip = getClientIp(req);
  const rate = checkRateLimit(`enquiry:${ip}`, 15, 15 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many requests. Try again in ${rate.retryAfterSeconds}s.`, 429);
  }

  const parsed = await parseValidatedBody(req, enquirySchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  if (d.carId && !carExists(d.carId)) {
    return jsonError("This vehicle is no longer available.", 404);
  }

  const session = await getSessionFromRequest(req);
  const db = getDb();
  const customerName = sanitizePlainText(d.customerName);
  const phone = sanitizePlainText(d.phone);
  const email = sanitizePlainText(d.email);
  const message = sanitizePlainText(d.message);

  const res = db
    .prepare(
      `INSERT INTO enquiries (car_id, user_id, customer_name, phone, email, message, enquiry_type, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'new')`
    )
    .run(
      d.carId ?? null,
      session?.id ?? null,
      customerName,
      phone,
      email,
      message,
      d.enquiryType
    );

  const webform = await forwardToWebform({
    subject: `New ${d.enquiryType.replace("_", " ")} enquiry from ${customerName}`,
    name: customerName,
    phone,
    email,
    message: message || `Enquiry type: ${d.enquiryType}`,
    extra: {
      enquiry_id: Number(res.lastInsertRowid),
      enquiry_type: d.enquiryType,
      car_id: d.carId,
    },
  });

  recordAuditLog({
    actorId: session?.id ?? null,
    actorEmail: session?.email || d.email || "guest",
    actorRole: session?.role || "guest",
    action: "ENQUIRY_SUBMITTED",
    entityType: "enquiry",
    entityId: Number(res.lastInsertRowid),
    details: { enquiryType: d.enquiryType, carId: d.carId, webformForwarded: webform.forwarded },
    ipAddress: ip,
  });

  return NextResponse.json(
    { ok: true, id: Number(res.lastInsertRowid), message: "Enquiry received by M/S Mahaveer Motors." },
    { status: 201 }
  );
}

const patchEnquirySchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["new", "contacted", "qualified", "closed"]),
  assignedTo: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(600).optional(),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "enquiries:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, patchEnquirySchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  const updateResult = db.prepare(
    `UPDATE enquiries SET status = ?, assigned_to = COALESCE(?, assigned_to), notes = COALESCE(?, notes) WHERE id = ?`
  ).run(
    d.status,
    d.assignedTo ? sanitizePlainText(d.assignedTo) : null,
    d.notes ? sanitizePlainText(d.notes) : null,
    d.id
  );
  if (updateResult.changes === 0) {
    return jsonError("Enquiry not found", 404, guard.headers);
  }

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "ENQUIRY_UPDATED",
    entityType: "enquiry",
    entityId: d.id,
    details: { status: d.status },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
