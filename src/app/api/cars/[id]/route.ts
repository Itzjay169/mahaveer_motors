import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { getSessionFromRequest, isStaffRole } from "@/lib/auth";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { carUpsertSchema } from "@/lib/validation";
import {
  getClientIp,
  jsonError,
  recordAuditLog,
  sanitizePlainText,
  sanitizeRichHtml,
} from "@/lib/security";
import { categoryExists, vendorExists } from "@/lib/refs";
import { CarRow, formatCarDto } from "@/lib/cars";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureSeeded();
  const { id } = await context.params;
  const db = getDb();
  const isNumeric = /^\d+$/.test(id);

  const row = db
    .prepare(
      `SELECT c.*, cat.name AS category_name
       FROM cars c
       LEFT JOIN categories cat ON cat.id = c.category_id
       WHERE ${isNumeric ? "c.id = ?" : "c.slug = ?"}`
    )
    .get(isNumeric ? Number(id) : id) as unknown as CarRow | undefined;

  if (!row) {
    return jsonError("Vehicle not found", 404);
  }

  const session = await getSessionFromRequest(req);
  const staff = Boolean(session && isStaffRole(session.role));
  if (!staff && row.status !== "published" && row.status !== "sold") {
    return jsonError("Vehicle not available", 404);
  }

  db.prepare("UPDATE cars SET views_count = views_count + 1 WHERE id = ?").run(row.id);

  const reviews = db
    .prepare(
      `SELECT id, author_name, rating, comment, created_at
       FROM reviews
       WHERE car_id = ? AND moderation_status = 'approved'
       ORDER BY created_at DESC`
    )
    .all(row.id);

  return NextResponse.json({
    car: formatCarDto(row),
    reviews,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "cars:write" });
  if (guard instanceof NextResponse) return guard;

  const { id } = await context.params;
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM cars WHERE id = ? OR slug = ?")
    .get(Number(id) || -1, id) as unknown as CarRow | undefined;

  if (!existing) {
    return jsonError("Vehicle not found", 404, guard.headers);
  }

  let rawBody: Record<string, unknown>;
  try {
    rawBody = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON", 400, guard.headers);
  }

  // Fast action support: Publish/Unpublish, Mark Featured, Mark Sold, Save Draft
  if (
    Object.keys(rawBody).every((k) =>
      ["status", "isFeatured"].includes(k)
    )
  ) {
    const nextStatus =
      typeof rawBody.status === "string" &&
      ["published", "draft", "sold", "unpublished"].includes(rawBody.status)
        ? rawBody.status
        : existing.status;
    const nextFeatured =
      typeof rawBody.isFeatured === "boolean"
        ? rawBody.isFeatured
          ? 1
          : 0
        : existing.is_featured;

    db.prepare(
      "UPDATE cars SET status = ?, is_featured = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextStatus, nextFeatured, existing.id);

    recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "CAR_QUICK_STATUS_UPDATE",
      entityType: "car",
      entityId: existing.id,
      details: { status: nextStatus, isFeatured: nextFeatured === 1 },
      ipAddress: getClientIp(req),
    });

    const updated = db
      .prepare(
        "SELECT c.*, cat.name AS category_name FROM cars c LEFT JOIN categories cat ON cat.id = c.category_id WHERE c.id = ?"
      )
      .get(existing.id) as unknown as CarRow;
    return NextResponse.json({ car: formatCarDto(updated) }, { headers: guard.headers });
  }

  const parsed = carUpsertSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid input", 400, guard.headers);
  }
  const d = parsed.data;

  // Same rule as when creating a car (this check was missing on edit)
  if (d.discountedPrice && d.discountedPrice >= d.fixedPrice) {
    return jsonError("Discounted price must be lower than fixed price", 400, guard.headers);
  }
  if (d.categoryId && !categoryExists(d.categoryId)) {
    return jsonError("Selected category no longer exists", 400, guard.headers);
  }
  if (d.vendorId && !vendorExists(d.vendorId)) {
    return jsonError("Selected vendor no longer exists", 400, guard.headers);
  }

  db.prepare(
    `UPDATE cars SET
      brand = ?, model = ?, variant = ?, category_id = ?, manufacturing_year = ?,
      engine_cc = ?, cylinders = ?, power = ?, torque = ?, fuel_type = ?, mileage = ?,
      transmission = ?, km_driven = ?, ownership = ?, exterior_color = ?, interior_color = ?,
      body_type = ?, doors = ?, seating_capacity = ?, registration_number = ?,
      insurance_status = ?, rc_status = ?, car_condition = ?, service_history = ?,
      fixed_price = ?, discounted_price = ?, description_html = ?, features_json = ?,
      images_json = ?, status = ?, is_featured = ?, vendor_id = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    sanitizePlainText(d.brand),
    sanitizePlainText(d.model),
    sanitizePlainText(d.variant),
    d.categoryId ?? null,
    d.manufacturingYear,
    d.engineCc,
    d.cylinders,
    sanitizePlainText(d.power),
    sanitizePlainText(d.torque),
    d.fuelType,
    sanitizePlainText(d.mileage),
    d.transmission,
    d.kmDriven,
    d.ownership,
    sanitizePlainText(d.exteriorColor),
    sanitizePlainText(d.interiorColor),
    sanitizePlainText(d.bodyType),
    d.doors,
    d.seatingCapacity,
    sanitizePlainText(d.registrationNumber.toUpperCase()),
    sanitizePlainText(d.insuranceStatus),
    sanitizePlainText(d.rcStatus),
    sanitizePlainText(d.carCondition),
    sanitizePlainText(d.serviceHistory),
    d.fixedPrice,
    d.discountedPrice && d.discountedPrice > 0 ? d.discountedPrice : null,
    sanitizeRichHtml(d.descriptionHtml),
    JSON.stringify(d.features.map(sanitizePlainText)),
    JSON.stringify(d.images),
    d.status,
    d.isFeatured ? 1 : 0,
    d.vendorId ?? null,
    existing.id
  );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "CAR_UPDATED",
    entityType: "car",
    entityId: existing.id,
    details: { brand: d.brand, model: d.model, status: d.status },
    ipAddress: getClientIp(req),
  });

  const updated = db
    .prepare(
      "SELECT c.*, cat.name AS category_name FROM cars c LEFT JOIN categories cat ON cat.id = c.category_id WHERE c.id = ?"
    )
    .get(existing.id) as unknown as CarRow;
  return NextResponse.json({ car: formatCarDto(updated) }, { headers: guard.headers });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "cars:write" });
  if (guard instanceof NextResponse) return guard;

  const { id } = await context.params;
  const db = getDb();
  const existing = db
    .prepare("SELECT id, brand, model FROM cars WHERE id = ?")
    .get(Number(id) || -1) as { id: number; brand: string; model: string } | undefined;

  if (!existing) {
    return jsonError("Vehicle not found", 404, guard.headers);
  }

  db.prepare("DELETE FROM cars WHERE id = ?").run(existing.id);

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "CAR_DELETED",
    entityType: "car",
    entityId: existing.id,
    details: { brand: existing.brand, model: existing.model },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
