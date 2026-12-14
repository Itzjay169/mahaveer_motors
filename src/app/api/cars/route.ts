import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/seed";
import { dbAll, dbGet, dbInsert, type DbParam } from "@/lib/db";
import { getSessionFromRequest, isStaffRole } from "@/lib/auth";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { carUpsertSchema } from "@/lib/validation";
import { slugify } from "@/lib/format";
import {
  getClientIp,
  jsonError,
  recordAuditLog,
  sanitizePlainText,
  sanitizeRichHtml,
} from "@/lib/security";
import { categoryExists, vendorExists } from "@/lib/refs";
import { CarRow, formatCarDto } from "@/lib/cars";

export async function GET(req: NextRequest) {
  await ensureSeeded();
  const sp = req.nextUrl.searchParams;
  const session = await getSessionFromRequest(req);
  const canSeeAll = Boolean(session && isStaffRole(session.role) && sp.get("includeAll") === "true");

  const conditions: string[] = [];
  const params: DbParam[] = [];

  if (!canSeeAll) {
    conditions.push("c.status IN ('published', 'sold')");
  } else {
    const statusFilter = sp.get("status");
    if (statusFilter && statusFilter !== "all") {
      conditions.push("c.status = ?");
      params.push(statusFilter);
    }
  }

  const q = sp.get("q")?.trim();
  if (q) {
    const like = `%${q}%`;
    conditions.push(
      "(LOWER(c.brand) LIKE LOWER(?) OR LOWER(c.model) LIKE LOWER(?) OR LOWER(c.variant) LIKE LOWER(?) OR LOWER(c.exterior_color) LIKE LOWER(?) OR LOWER(c.registration_number) LIKE LOWER(?))"
    );
    params.push(like, like, like, like, like);
  }

  const brand = sp.get("brand")?.trim();
  if (brand && brand !== "all") {
    conditions.push("LOWER(c.brand) = LOWER(?)");
    params.push(brand);
  }

  const category = sp.get("category")?.trim();
  if (category && category !== "all") {
    conditions.push("(LOWER(cat.slug) = LOWER(?) OR LOWER(c.body_type) = LOWER(?))");
    params.push(category, category);
  }

  const fuelType = sp.get("fuelType")?.trim();
  if (fuelType && fuelType !== "all") {
    conditions.push("LOWER(c.fuel_type) = LOWER(?)");
    params.push(fuelType);
  }

  const transmission = sp.get("transmission")?.trim();
  if (transmission && transmission !== "all") {
    conditions.push("LOWER(c.transmission) = LOWER(?)");
    params.push(transmission);
  }

  const color = sp.get("color")?.trim();
  if (color && color !== "all") {
    conditions.push("LOWER(c.exterior_color) LIKE LOWER(?)");
    params.push(`%${color}%`);
  }

  const year = sp.get("year");
  if (year && year !== "all" && !Number.isNaN(Number(year))) {
    conditions.push("c.manufacturing_year >= ?");
    params.push(Number(year));
  }

  const minPrice = sp.get("minPrice");
  if (minPrice && !Number.isNaN(Number(minPrice))) {
    conditions.push("COALESCE(c.discounted_price, c.fixed_price) >= ?");
    params.push(Number(minPrice));
  }

  const maxPrice = sp.get("maxPrice");
  if (maxPrice && !Number.isNaN(Number(maxPrice))) {
    conditions.push("COALESCE(c.discounted_price, c.fixed_price) <= ?");
    params.push(Number(maxPrice));
  }

  const maxKm = sp.get("maxKm");
  if (maxKm && maxKm !== "all" && !Number.isNaN(Number(maxKm))) {
    conditions.push("c.km_driven <= ?");
    params.push(Number(maxKm));
  }

  if (sp.get("featured") === "true") {
    conditions.push("c.is_featured = 1");
  }

  if (sp.get("discounted") === "true") {
    conditions.push("c.discounted_price IS NOT NULL AND c.discounted_price > 0 AND c.discounted_price < c.fixed_price");
  }

  const sortMap: Record<string, string> = {
    price_asc: "COALESCE(c.discounted_price, c.fixed_price) ASC",
    price_desc: "COALESCE(c.discounted_price, c.fixed_price) DESC",
    newest: "c.manufacturing_year DESC, c.id DESC",
    km_asc: "c.km_driven ASC",
    latest: "c.created_at DESC, c.id DESC",
  };
  const orderBy = sortMap[sp.get("sort") || "latest"] || sortMap.latest;

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const sql = `
    SELECT c.*, cat.name AS category_name
    FROM cars c
    LEFT JOIN categories cat ON cat.id = c.category_id
    ${whereClause}
    ORDER BY ${orderBy}
  `;

  const rows = await dbAll<CarRow>(sql, params);
  return NextResponse.json(
    {
      cars: rows.map(formatCarDto),
      total: rows.length,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "cars:write" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, carUpsertSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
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

  const baseSlug = slugify(`${d.manufacturingYear}-${d.brand}-${d.model}-${d.variant}`) || "car";
  let slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
  while (await dbGet("SELECT 1 FROM cars WHERE slug = ?", [slug])) {
    slug = `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;
  }

  const createdId = await dbInsert(
    `INSERT INTO cars (
      slug, brand, model, variant, category_id, manufacturing_year,
      engine_cc, cylinders, power, torque, fuel_type, mileage, transmission,
      km_driven, ownership, exterior_color, interior_color, body_type, doors,
      seating_capacity, registration_number, insurance_status, rc_status,
      car_condition, service_history, fixed_price, discounted_price,
      description_html, features_json, images_json, status, is_featured, vendor_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slug,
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
    ]
  );

  const created = (await dbGet<CarRow>(
    `SELECT c.*, cat.name AS category_name FROM cars c LEFT JOIN categories cat ON cat.id = c.category_id WHERE c.id = ?`,
    [createdId]
  )) as CarRow;

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "CAR_CREATED",
    entityType: "car",
    entityId: createdId,
    details: { brand: d.brand, model: d.model, status: d.status, fixedPrice: d.fixedPrice },
    ipAddress: getClientIp(req),
  });

  revalidatePath("/", "layout");
  return NextResponse.json(
    { car: formatCarDto(created) },
    { status: 201, headers: guard.headers }
  );
}
