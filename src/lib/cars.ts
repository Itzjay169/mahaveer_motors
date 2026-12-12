import { sanitizeRichHtml } from "./security";

// Shape of a row from the `cars` table (joined with its category name) and the DTO the
// storefront/admin receive. These live here, not in app/api/cars/route.ts: Next.js only
// allows route files to export HTTP handlers and route config, and rejects anything else
// with "TS2344 ... Property 'formatCarDto' is incompatible with index signature".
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
    // sanitised again on read so rows saved by older versions can never carry markup
    descriptionHtml: sanitizeRichHtml(row.description_html),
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
