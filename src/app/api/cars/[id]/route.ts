import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/seed";
import { dbAll, dbGet, dbRun } from "@/lib/db";
import { getSessionFromRequest, isStaffRole } from "@/lib/auth";
import { requireAuth } from "@/lib/api-guard";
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
  await ensureSeeded();
  const { id } = await context.params;
  const isNumeric = /^\d+$/.test(id);

  const row = await dbGet<CarRow>(
    `SELECT c.*, cat.name AS category_name
     FROM cars c
     LEFT JOIN categories cat ON cat.id = c.category_id
     WHERE ${isNumeric ? "c.id = ?" : "c.slug = ?"}`,
    [isNumeric ? Number(id) : id]
  );

  if (!row) {
    return jsonError("Vehicle not found", 404);
  }

  const session = await getSessionFromRequest(req);
  const staff = Boolean(session && isStaffRole(session.role));
  if (!staff && row.status !== "published" && row.status !== "sold") {
    return jsonError("Vehicle not available", 404);
  }

  await dbRun("UPDATE cars SET views_count = views_count + 1 WHERE id = ?", [row.id]);

  const reviews = await dbAll(
    `SELECT id, author_name, rating, comment, created_at
     FROM reviews
     WHERE car_id = ? AND moderation_status = 'approved'
     ORDER BY created_at DESC`,
    [row.id]
  );

  return NextResponse.json(
    {
      car: formatCarDto(row),
      reviews,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "cars:write" });
  if (guard instanceof NextResponse) return guard;

  const { id } = await context.params;
  const numericId = /^\d+$/.test(id) ? Number(id) : -1;
  const existing = await dbGet<CarRow>(
    "SELECT * FROM cars WHERE id = ? OR slug = ?",
    [numericId, id]
  );

  if (!existing) {
    return jsonError("Vehicle not found", 404, guard.headers);
  }

  let rawBody: Record<string, unknown>;
  try {
    rawBody = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON", 400, guard.headers);
  }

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

    await dbRun(
      "UPDATE cars SET status = ?, is_featured = ?, updated_at = datetime('now') WHERE id = ?",
      [nextStatus, nextFeatured, existing.id]
    );

    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "CAR_QUICK_STATUS_UPDATE",
      entityType: "car",
      entityId: existing.id,
      details: { status: nextStatus, isFeatured: nextFeatured === 1 },
      ipAddress: getClientIp(req),
    });

    const updated = (await dbGet<CarRow>(
      "SELECT c.*, cat.name AS category_name FROM cars c LEFT JOIN categories cat ON cat.id = c.category_id WHERE c.id = ?",
      [existing.id]
    )) as CarRow;
    revalidatePath("/", "layout");
    return NextResponse.json({ car: formatCarDto(updated) }, { headers: guard.headers });
  }

  const parsed = carUpsertSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid input", 400, guard.headers);
  }
  const d = parsed.data;

  if (d.discountedPrice && d.discountedPrice >= d.fixedPrice) {
    return jsonError("Discounted price must be lower than fixed price", 400, guard.headers);
  }
  if (d.categoryId && !(await categoryExists(d.categoryId))) {
    return jsonError("Selected category no longer exists", 400, guard.headers);
  }
  if (d.vendorId && !(await vendorExists(d.vendorId))) {
    return jsonError("Selected vendor no longer exists", 400, guard.headers);
  }

  await dbRun(
    `UPDATE cars SET
      brand = ?, model = ?, variant = ?, category_id = ?, manufacturing_year = ?,
      engine_cc = ?, cylinders = ?, power = ?, torque = ?, fuel_type = ?, mileage = ?,
      transmission = ?, km_driven = ?, ownership = ?, exterior_color = ?, interior_color = ?,
      body_type = ?, doors = ?, seating_capacity = ?, registration_number = ?,
      insurance_status = ?, rc_status = ?, car_condition = ?, service_history = ?,
      fixed_price = ?, discounted_price = ?, description_html = ?, features_json = ?,
      images_json = ?, status = ?, is_featured = ?, vendor_id = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [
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
      existing.id,
    ]
  );

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "CAR_UPDATED",
    entityType: "car",
    entityId: existing.id,
    details: { brand: d.brand, model: d.model, status: d.status },
    ipAddress: getClientIp(req),
  });

  const updated = (await dbGet<CarRow>(
    "SELECT c.*, cat.name AS category_name FROM cars c LEFT JOIN categories cat ON cat.id = c.category_id WHERE c.id = ?",
    [existing.id]
  )) as CarRow;
  revalidatePath("/", "layout");
  return NextResponse.json({ car: formatCarDto(updated) }, { headers: guard.headers });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "cars:write" });
  if (guard instanceof NextResponse) return guard;

  const { id } = await context.params;
  const numericId = /^\d+$/.test(id) ? Number(id) : -1;
  const existing = await dbGet<{ id: number; brand: string; model: string }>(
    "SELECT id, brand, model FROM cars WHERE id = ?",
    [numericId]
  );

  if (!existing) {
    return jsonError("Vehicle not found", 404, guard.headers);
  }

  await dbRun("DELETE FROM cars WHERE id = ?", [existing.id]);

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "CAR_DELETED",
    entityType: "car",
    entityId: existing.id,
    details: { brand: existing.brand, model: existing.model },
    ipAddress: getClientIp(req),
  });

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
