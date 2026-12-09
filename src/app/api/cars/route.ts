import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { getSessionFromRequest, isStaffRole } from "@/lib/auth";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { carUpsertSchema } from "@/lib/validation";
import { slugify } from "@/lib/format";
import {
  getClientIp,
  jsonError,
  recordAuditLog,
  sanitizePlainText,
  stripDangerousHtml,
} from "@/lib/security";

export interface CarRow {
  id: number;
  slug: string;
  brand: string;
  model: string;
  variant: string;
  category_id: number | null;
  category_name?: string;
  manufacturing_year: number;
  engine_cc: number;
  cylinders: number;
  power: string;
  torque: string;
  fuel_type: string;
  mileage: string;
  transmission: string;
  km_driven: number;
  ownership: string;
  exterior_color: string;
  interior_color: string;
  body_type: string;
  doors: number;
  seating_capacity: number;
  registration_number: string;
  insurance_status: string;
  rc_status: string;
  car_condition: string;
  service_history: string;
  fixed_price: number;
  discounted_price: number | null;
  description_html: string;
  features_json: string;
  images_json: string;
  status: string;
  is_featured: number;
  vendor_id: number | null;
  views_count: number;
  created_at: string;
  updated_at: string;
}

export function formatCarDto(row: CarRow) {
  let features: string[] = [];
  let images: string[] = [];
  try {
    features = JSON.parse(row.features_json || "[]");
  } catch {
    features = [];
  }
  try {
    images = JSON.parse(row.images_json || "[]");
  } catch {
    images = [];
  }
  return {
    id: row.id,
    slug: row.slug,
    brand: row.brand,
    model: row.model,
    variant: row.variant,
    categoryId: row.category_id,
    categoryName: row.category_name || row.body_type,
    manufacturingYear: row.manufacturing_year,
    engineCc: row.engine_cc,
    cylinders: row.cylinders,
    power: row.power,
    torque: row.torque,
    fuelType: row.fuel_type,
    mileage: row.mileage,
    transmission: row.transmission,
    kmDriven: row.km_driven,
    ownership: row.ownership,
    exteriorColor: row.exterior_color,
    interiorColor: row.interior_color,
    bodyType: row.body_type,
    doors: row.doors,
    seatingCapacity: row.seating_capacity,
    registrationNumber: row.registration_number,
    insuranceStatus: row.insurance_status,
    rcStatus: row.rc_status,
    carCondition: row.car_condition,
    serviceHistory: row.service_history,
    fixedPrice: row.fixed_price,
    discountedPrice: row.discounted_price,
    descriptionHtml: row.description_html,
    features,
    images: images.length > 0 ? images : ["/images/cars/fortuner.jpg"],
    status: row.status,
    isFeatured: row.is_featured === 1,
    vendorId: row.vendor_id,
    viewsCount: row.views_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(req: NextRequest) {
  ensureSeeded();
  const db = getDb();
  const sp = req.nextUrl.searchParams;
  const session = await getSessionFromRequest(req);
  const canSeeAll = Boolean(session && isStaffRole(session.role) && sp.get("includeAll") === "true");

  const conditions: string[] = [];
  const params: (string | number)[] = [];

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
      "(c.brand LIKE ? OR c.model LIKE ? OR c.variant LIKE ? OR c.exterior_color LIKE ? OR c.registration_number LIKE ?)"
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

  const rows = db.prepare(sql).all(...params) as unknown as CarRow[];
  return NextResponse.json({
    cars: rows.map(formatCarDto),
    total: rows.length,
  });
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

  const db = getDb();
  const baseSlug = slugify(`${d.manufacturingYear}-${d.brand}-${d.model}-${d.variant}`);
  const suffix = Date.now().toString(36).slice(-4);
  const slug = `${baseSlug || "car"}-${suffix}`;

  const result = db
    .prepare(
      `INSERT INTO cars (
        slug, brand, model, variant, category_id, manufacturing_year,
        engine_cc, cylinders, power, torque, fuel_type, mileage, transmission,
        km_driven, ownership, exterior_color, interior_color, body_type, doors,
        seating_capacity, registration_number, insurance_status, rc_status,
        car_condition, service_history, fixed_price, discounted_price,
        description_html, features_json, images_json, status, is_featured, vendor_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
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
      stripDangerousHtml(d.descriptionHtml),
      JSON.stringify(d.features.map(sanitizePlainText)),
      JSON.stringify(d.images),
      d.status,
      d.isFeatured ? 1 : 0,
      d.vendorId ?? null
    );

  const createdId = Number(result.lastInsertRowid);
  const created = db
    .prepare(
      `SELECT c.*, cat.name AS category_name FROM cars c LEFT JOIN categories cat ON cat.id = c.category_id WHERE c.id = ?`
    )
    .get(createdId) as unknown as CarRow;

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "CAR_CREATED",
    entityType: "car",
    entityId: createdId,
    details: { brand: d.brand, model: d.model, status: d.status, fixedPrice: d.fixedPrice },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json(
    { car: formatCarDto(created) },
    { status: 201, headers: guard.headers }
  );
}
