import crypto from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { getDb } from "./db";
import { hashPassword, verifyPassword } from "./auth";
import { todayIso } from "./format";
import { decodeLegacyEntities } from "./security";

const globalSeedState = globalThis as unknown as { __mahaveerSeedDone?: boolean };

function readMeta(db: DatabaseSync, key: string): string | undefined {
  const row = db.prepare("SELECT value FROM app_meta WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

function writeMeta(db: DatabaseSync, key: string, value: string): void {
  db.prepare(
    `INSERT INTO app_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, value);
}

/**
 * Seeds the demo data exactly once per database. (It used to re-seed any table that was
 * empty on every server start, so deleting all banners/offers/cars brought the demo
 * rows back after a restart.) Runs in one transaction so concurrent workers cannot
 * seed twice.
 */
function syncBootstrapAdmin(db: DatabaseSync): void {
  const envEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const envPass = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  if (!envEmail || !envPass) return;

  const sig = crypto.createHash("sha256").update(`${envEmail}\0${envPass}`).digest("hex");
  const prevSig = readMeta(db, "bootstrap_admin_sig");
  if (prevSig === sig) return;

  const byEmail = db
    .prepare("SELECT id, password_hash FROM users WHERE LOWER(email) = ?")
    .get(envEmail) as { id: number; password_hash: string } | undefined;

  if (!prevSig && byEmail && verifyPassword(envPass, byEmail.password_hash)) {
    writeMeta(db, "bootstrap_admin_sig", sig);
    return;
  }

  const nextHash = hashPassword(envPass);
  if (byEmail) {
    db.prepare(
      `UPDATE users
       SET email = ?, password_hash = ?, role = 'super_admin', status = 'active',
           is_verified = 1, failed_login_attempts = 0, locked_until = NULL
       WHERE id = ?`
    ).run(envEmail, nextHash, byEmail.id);
  } else {
    const primaryAdmin = db
      .prepare("SELECT id FROM users WHERE role = 'super_admin' ORDER BY id ASC LIMIT 1")
      .get() as { id: number } | undefined;
    if (primaryAdmin) {
      db.prepare(
        `UPDATE users
         SET email = ?, password_hash = ?, status = 'active', is_verified = 1,
             failed_login_attempts = 0, locked_until = NULL
         WHERE id = ?`
      ).run(envEmail, nextHash, primaryAdmin.id);
    } else {
      db.prepare(
        `INSERT INTO users (name, email, phone, password_hash, role, status, is_verified, consent_dpdp, consent_analytics, consent_timestamp)
         VALUES ('Jilu Prusty (Proprietor)', ?, '7751899701', ?, 'super_admin', 'active', 1, 1, 1, datetime('now'))`
      ).run(envEmail, nextHash);
    }
  }
  writeMeta(db, "bootstrap_admin_sig", sig);
}

export function ensureSeeded(): void {
  if (globalSeedState.__mahaveerSeedDone) return;
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!readMeta(db, "seed_v1")) {
      seedDefaults(db);
      writeMeta(db, "seed_v1", new Date().toISOString());
    }
    syncBootstrapAdmin(db);
    migrateLegacyEscapedText(db);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  globalSeedState.__mahaveerSeedDone = true;
}

// Text columns that older versions HTML-escaped before saving ("Black &amp; Beige").
const LEGACY_ENTITY_RE = /&(?:amp|lt|gt|quot|#x27);/;
const LEGACY_ESCAPED_COLUMNS: Record<string, string[]> = {
  cars: ["brand", "model", "variant", "power", "torque", "mileage", "exterior_color", "interior_color", "body_type", "registration_number", "insurance_status", "rc_status", "car_condition", "service_history"],
  users: ["name", "phone"],
  vendors: ["company_name", "contact_person", "phone", "email", "city"],
  transactions: ["customer_name", "payment_method", "refund_reason"],
  banners: ["title", "subtitle", "highlight_badge", "cta_text", "cta_link"],
  offers: ["title", "subtitle", "badge_text", "discount_label", "cta_text", "cta_link", "valid_until"],
  categories: ["name", "icon", "description"],
  gallery_items: ["title", "caption"],
  notifications: ["title", "body"],
  coupons: ["code", "title", "valid_from", "valid_until"],
  reviews: ["author_name", "comment", "flag_reason"],
  enquiries: ["customer_name", "phone", "email", "message", "assigned_to", "notes"],
  bookings: ["customer_name", "customer_phone", "customer_email", "scheduled_date", "dispute_reason", "resolution_notes"],
  tickets: ["customer_name", "customer_phone", "customer_email", "subject", "assigned_to"],
};

function decodeJsonStrings(raw: string, keys: string[] | null): string {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return raw;
    const fixed = parsed.map((item) => {
      if (typeof item === "string" && keys === null) return decodeLegacyEntities(item);
      if (item && typeof item === "object" && keys) {
        const copy = { ...(item as Record<string, unknown>) };
        for (const k of keys) {
          if (typeof copy[k] === "string") copy[k] = decodeLegacyEntities(copy[k] as string);
        }
        return copy;
      }
      return item;
    });
    return JSON.stringify(fixed);
  } catch {
    return raw;
  }
}

function migrateLegacyEscapedText(db: DatabaseSync): void {
  if (readMeta(db, "legacy_entities_v1")) return;

  for (const [table, wanted] of Object.entries(LEGACY_ESCAPED_COLUMNS)) {
    const existing = new Set(
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name)
    );
    const columns = wanted.filter((c) => existing.has(c));
    if (columns.length === 0 || !existing.has("id")) continue;

    const rows = db.prepare(`SELECT id, ${columns.join(", ")} FROM ${table}`).all() as Record<string, unknown>[];
    const update = db.prepare(`UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`);
    for (const row of rows) {
      let changed = false;
      const values = columns.map((c) => {
        const value = row[c];
        if (typeof value === "string" && LEGACY_ENTITY_RE.test(value)) {
          const decoded = decodeLegacyEntities(value);
          if (decoded !== value) changed = true;
          return decoded;
        }
        return value;
      });
      if (changed) update.run(...(values as SQLInputValue[]), row.id as number);
    }
  }

  const jsonColumns: Array<{ table: string; column: string; keys: string[] | null }> = [
    { table: "cars", column: "features_json", keys: null },
    { table: "tickets", column: "messages_json", keys: ["sender", "text"] },
  ];
  for (const { table, column, keys } of jsonColumns) {
    const rows = db.prepare(`SELECT id, ${column} AS raw FROM ${table}`).all() as { id: number; raw: string }[];
    const update = db.prepare(`UPDATE ${table} SET ${column} = ? WHERE id = ?`);
    for (const row of rows) {
      if (typeof row.raw !== "string" || !LEGACY_ENTITY_RE.test(row.raw)) continue;
      const fixed = decodeJsonStrings(row.raw, keys);
      if (fixed !== row.raw) update.run(fixed, row.id);
    }
  }

  writeMeta(db, "legacy_entities_v1", new Date().toISOString());
}

function seedDefaults(db: DatabaseSync): void {
  // Demo promotions are valid from today for a year (they used to be hard-coded to 2026).
  const validFrom = todayIso();
  const validUntil = todayIso(365);

  const roleCount = (
    db.prepare("SELECT COUNT(*) AS count FROM roles").get() as { count: number }
  ).count;

  if (roleCount === 0) {
    const insertRole = db.prepare(`
      INSERT INTO roles (name, label, permissions_json, description)
      VALUES (?, ?, ?, ?)
    `);
    insertRole.run(
      "super_admin",
      "Super Admin / Proprietor",
      JSON.stringify(["*"]),
      "Full platform access across inventory, finance, RBAC, security logs, and system settings."
    );
    insertRole.run(
      "inventory_manager",
      "Inventory & Content Manager",
      JSON.stringify([
        "cars:read",
        "cars:write",
        "categories:manage",
        "banners:manage",
        "offers:manage",
        "gallery:manage",
        "vendors:manage",
      ]),
      "Manages vehicle stock, photo uploads, banners, special offers, and categories."
    );
    insertRole.run(
      "finance_officer",
      "Finance & Re-Finance Officer",
      JSON.stringify([
        "payments:read",
        "payments:refund",
        "bookings:manage",
        "reports:export",
        "coupons:manage",
      ]),
      "Oversees token deposits, re-finance payouts, refunds, promo codes, and financial exports."
    );
    insertRole.run(
      "support_agent",
      "Customer Support & Moderation",
      JSON.stringify([
        "enquiries:manage",
        "tickets:manage",
        "moderation:manage",
        "bookings:read",
        "users:read",
      ]),
      "Handles customer support tickets, WhatsApp leads, and review moderation."
    );
    insertRole.run(
      "vendor_partner",
      "Sourcing Vendor / Partner",
      JSON.stringify(["cars:read", "vendor:self"]),
      "External car sourcing partner or multi-dealer supplier."
    );
    insertRole.run(
      "customer",
      "Verified Buyer / Seller",
      JSON.stringify(["account:self"]),
      "Public buyer or seller managing enquiries, bookings, and DPDP privacy preferences."
    );
  }

  const userCount = (
    db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number }
  ).count;

  if (userCount === 0) {
    const adminEmail = (
      process.env.ADMIN_BOOTSTRAP_EMAIL || "admin@mahaveermotorspandrabbsr.com"
    )
      .trim()
      .toLowerCase();
    const adminPass =
      process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim() ||
      crypto.randomBytes(16).toString("hex");

    const insertUser = db.prepare(`
      INSERT INTO users (name, email, phone, password_hash, role, status, is_verified, consent_dpdp, consent_analytics, consent_timestamp)
      VALUES (?, ?, ?, ?, ?, 'active', 1, 1, 1, datetime('now'))
    `);

    insertUser.run(
      "Jilu Prusty (Proprietor)",
      adminEmail,
      "7751899701",
      hashPassword(adminPass),
      "super_admin"
    );
    insertUser.run(
      "Subham Mohanty",
      "manager@mahaveermotorspandrabbsr.com",
      "8249260969",
      hashPassword(crypto.randomBytes(14).toString("hex")),
      "inventory_manager"
    );
    insertUser.run(
      "Priyanka Dash",
      "finance@mahaveermotorspandrabbsr.com",
      "9437011223",
      hashPassword(crypto.randomBytes(14).toString("hex")),
      "finance_officer"
    );
    const demoCustomerPass = crypto.randomBytes(16).toString("hex");
    insertUser.run(
      "Rahul Patnaik",
      "rahul.patnaik@example.com",
      "9861044556",
      hashPassword(demoCustomerPass),
      "customer"
    );
    insertUser.run(
      "Ananya Sahoo",
      "ananya.sahoo@example.com",
      "9937122334",
      hashPassword(demoCustomerPass),
      "customer"
    );
  }

  const categoryCount = (
    db.prepare("SELECT COUNT(*) AS count FROM categories").get() as { count: number }
  ).count;

  if (categoryCount === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (name, slug, icon, description, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    insertCat.run("SUV", "suv", "ShieldCheck", "High ground clearance & family SUVs", 1);
    insertCat.run("Sedan", "sedan", "Car", "Executive & comfortable city sedans", 2);
    insertCat.run("Hatchback", "hatchback", "Zap", "Fuel-efficient agile city hatchbacks", 3);
    insertCat.run("MUV / MPV", "muv-mpv", "Users", "Spacious 7-seater family & highway tourers", 4);
    insertCat.run("EV & Hybrid", "ev-hybrid", "BatteryCharging", "Clean electric and hybrid vehicles", 5);
    insertCat.run("Luxury", "luxury", "Crown", "Flagship premium & 4x4 executive rides", 6);
  }

  const vendorCount = (
    db.prepare("SELECT COUNT(*) AS count FROM vendors").get() as { count: number }
  ).count;

  if (vendorCount === 0) {
    const insertVendor = db.prepare(`
      INSERT INTO vendors (company_name, contact_person, phone, email, city, kyc_status, commission_rate, total_cars_supplied, total_payout, pending_payout, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `);
    insertVendor.run(
      "Mahaveer Direct Procurement",
      "Jilu Prusty",
      "7751899701",
      "dkprusty40989@gmail.com",
      "Bhubaneswar",
      "verified",
      0,
      14,
      4850000,
      0
    );
    insertVendor.run(
      "Kalinga Fleet & Exchange",
      "Bikash Behera",
      "9437288110",
      "bikash@kalingafleet.example.com",
      "Cuttack",
      "verified",
      2.5,
      6,
      1920000,
      45000
    );
    insertVendor.run(
      "Utkal Corporate Lease Auctions",
      "Smita Panda",
      "9937500912",
      "smita@utkallease.example.com",
      "Bhubaneswar",
      "pending",
      3.0,
      2,
      0,
      28000
    );
  }

  const carCount = (
    db.prepare("SELECT COUNT(*) AS count FROM cars").get() as { count: number }
  ).count;

  if (carCount === 0) {
    const suvId = (
      db.prepare("SELECT id FROM categories WHERE slug = 'suv'").get() as { id: number }
    ).id;
    const sedanId = (
      db.prepare("SELECT id FROM categories WHERE slug = 'sedan'").get() as { id: number }
    ).id;
    const hatchId = (
      db.prepare("SELECT id FROM categories WHERE slug = 'hatchback'").get() as { id: number }
    ).id;
    const evId = (
      db.prepare("SELECT id FROM categories WHERE slug = 'ev-hybrid'").get() as { id: number }
    ).id;
    const luxId = (
      db.prepare("SELECT id FROM categories WHERE slug = 'luxury'").get() as { id: number }
    ).id;
    const directVendorId = (
      db.prepare("SELECT id FROM vendors LIMIT 1").get() as { id: number }
    ).id;

    const insertCar = db.prepare(`
      INSERT INTO cars (
        slug, brand, model, variant, category_id, manufacturing_year,
        engine_cc, cylinders, power, torque, fuel_type, mileage, transmission,
        km_driven, ownership, exterior_color, interior_color, body_type, doors,
        seating_capacity, registration_number, insurance_status, rc_status,
        car_condition, service_history, fixed_price, discounted_price,
        description_html, features_json, images_json, status, is_featured, vendor_id, views_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertCar.run(
      "2022-toyota-fortuner-4x4-at",
      "Toyota",
      "Fortuner",
      "2.8 4x4 Automatic",
      luxId,
      2022,
      2755,
      4,
      "201 bhp @ 3400 rpm",
      "500 Nm @ 1600 rpm",
      "Diesel",
      "14.2 km/l",
      "Automatic",
      32400,
      "1st Owner",
      "Pearl White",
      "Chamois & Black Leather",
      "SUV",
      5,
      7,
      "OD-02-BZ-4411",
      "Zero-Dep Valid till Dec 2026",
      "Original Smart RC Ready",
      "Showroom Mint (200-Point Checked)",
      "100% Authorized Toyota Service Record",
      3650000,
      3490000,
      "<p>Flagship <strong>2022 Toyota Fortuner 4x4 Automatic</strong> verified at our Pandara, Bhubaneswar hub. Single-owner Odisha registered vehicle with complete Toyota service history, spotless interior, ceramic Car Spa polish completed, and instant re-finance options up to 85% LTV.</p>",
      JSON.stringify([
        "4x4 Drive Modes",
        "Ventilated Front Seats",
        "7 Airbags & ABS",
        "JBL 11-Speaker Audio",
        "Powered Tailgate",
        "Cruise Control",
        "360° Camera",
        "LED Bi-Beam Headlamps",
      ]),
      JSON.stringify(["/images/cars/fortuner.jpg"]),
      "published",
      1,
      directVendorId,
      412
    );

    insertCar.run(
      "2023-hyundai-creta-sx-o-turbo",
      "Hyundai",
      "Creta",
      "SX (O) Turbo DCT",
      suvId,
      2023,
      1482,
      4,
      "158 bhp @ 5500 rpm",
      "253 Nm @ 1500 rpm",
      "Petrol",
      "18.4 km/l",
      "DCT",
      18200,
      "1st Owner",
      "Titan Grey",
      "Black & Cognac Dual Tone",
      "SUV",
      5,
      5,
      "OD-02-CA-7812",
      "Comprehensive Valid till Aug 2027",
      "Original Smart RC Ready",
      "Certified Excellent",
      "Authorized Hyundai Service Record",
      1680000,
      1595000,
      "<p>Immaculate <strong>2023 Hyundai Creta SX (O)</strong> featuring panoramic sunroof, Bose premium sound system, BlueLink connected car tech, and full ceramic detailing done at Mahaveer Car Spa.</p>",
      JSON.stringify([
        "Panoramic Sunroof",
        "Bose 8-Speaker Audio",
        "Ventilated Seats",
        "6 Airbags",
        "Wireless Charger",
        "Paddle Shifters",
        "Apple CarPlay & Android Auto",
      ]),
      JSON.stringify(["/images/cars/creta.jpg"]),
      "published",
      1,
      directVendorId,
      328
    );

    insertCar.run(
      "2022-maruti-suzuki-swift-vxi-amt",
      "Maruti Suzuki",
      "Swift",
      "VXI AMT",
      hatchId,
      2022,
      1197,
      4,
      "88.5 bhp @ 6000 rpm",
      "113 Nm @ 4400 rpm",
      "Petrol",
      "22.5 km/l",
      "AMT",
      24800,
      "1st Owner",
      "Solid Fire Red",
      "Charcoal Sport Fabric",
      "Hatchback",
      5,
      5,
      "OD-05-BL-3109",
      "Comprehensive Valid till May 2027",
      "Original RC + NOC Ready",
      "Certified Excellent",
      "Full Maruti Arena Service Record",
      645000,
      610000,
      "<p>City-friendly <strong>2022 Maruti Suzuki Swift VXI AMT</strong> in eye-catching Solid Fire Red. Verified odometer, brand-new tyres, zero accident history, and low monthly EMI starting under ₹10,500.</p>",
      JSON.stringify([
        "ABS with EBD",
        "Dual Airbags",
        "Reverse Parking Sensors",
        "Steering Mounted Controls",
        "Keyless Entry",
        "Bluetooth Infotainment",
      ]),
      JSON.stringify(["/images/cars/swift.jpg"]),
      "published",
      0,
      directVendorId,
      265
    );

    insertCar.run(
      "2021-honda-city-zx-cvt",
      "Honda",
      "City",
      "ZX i-VTEC CVT",
      sedanId,
      2021,
      1498,
      4,
      "119 bhp @ 6600 rpm",
      "145 Nm @ 4300 rpm",
      "Petrol",
      "18.4 km/l",
      "CVT",
      34500,
      "1st Owner",
      "Platinum White Pearl",
      "Ivory Perforated Leather",
      "Sedan",
      4,
      5,
      "OD-02-BJ-9904",
      "Comprehensive Valid till Nov 2026",
      "Original Smart RC Ready",
      "Showroom Condition",
      "100% Honda Authorized Service History",
      1175000,
      1095000,
      "<p>Top-trim <strong>2021 Honda City ZX CVT</strong> equipped with LaneWatch blind-spot camera, electric sunroof, 6 airbags, and smooth paddle-shift CVT transmission. Ideal executive sedan for Bhubaneswar-Cuttack commuting.</p>",
      JSON.stringify([
        "Electric Sunroof",
        "Honda LaneWatch Camera",
        "6 Airbags",
        "Full LED Headlamps",
        "Leather Upholstery",
        "Cruise Control",
        "Auto Climate Control",
      ]),
      JSON.stringify(["/images/cars/city.jpg"]),
      "published",
      1,
      directVendorId,
      198
    );

    insertCar.run(
      "2023-tata-nexon-ev-max-xz-plus",
      "Tata",
      "Nexon EV Max",
      "XZ+ Lux 40.5 kWh",
      evId,
      2023,
      0,
      0,
      "141 bhp (105 kW)",
      "250 Nm Instant Torque",
      "Electric",
      "453 km/charge",
      "Automatic",
      14100,
      "1st Owner",
      "Intensi-Teal",
      "Makrana Beige Leatherette",
      "SUV",
      5,
      5,
      "OD-02-CC-1120",
      "EV Battery Warranty + Comprehensive",
      "Original Smart RC Ready",
      "Near Brand New",
      "Tata EV Authorized Service Record",
      1540000,
      1465000,
      "<p>Low-mileage <strong>2023 Tata Nexon EV Max XZ+ Lux</strong> with 40.5 kWh long-range battery, 7.2 kW fast home charger included, ventilated front seats, air purifier, and battery warranty active through 2031.</p>",
      JSON.stringify([
        "7.2 kW AC Fast Charger Included",
        "Electric Sunroof",
        "Ventilated Leatherette Seats",
        "Multi-Mode Regen Braking",
        "Electronic Parking Brake",
        "Wireless Charging",
      ]),
      JSON.stringify(["/images/cars/nexon.jpg"]),
      "published",
      0,
      directVendorId,
      244
    );

    insertCar.run(
      "2023-mahindra-thar-lx-4x4-at",
      "Mahindra",
      "Thar",
      "LX Hard Top 4x4 Diesel AT",
      suvId,
      2023,
      2184,
      4,
      "130 bhp @ 3750 rpm",
      "300 Nm @ 1600 rpm",
      "Diesel",
      "15.2 km/l",
      "Automatic",
      16750,
      "1st Owner",
      "Napoli Black",
      "Black Washable Adventure Trim",
      "SUV",
      3,
      4,
      "OD-02-CB-5501",
      "Zero-Dep Valid till Sep 2027",
      "Original Smart RC Ready",
      "Certified Excellent",
      "Authorized Mahindra Service History",
      1590000,
      1525000,
      "<p>Head-turning <strong>2023 Mahindra Thar LX 4x4 Hard Top Diesel Automatic</strong> with low-range transfer case, factory alloy wheels, touchscreen infotainment, and fresh ceramic exterior protection.</p>",
      JSON.stringify([
        "4x4 Low-Range Transfer Case",
        "Factory Hard Top",
        "ESP with Roll-Over Mitigation",
        "18-inch Alloy Wheels",
        "Touchscreen with Adventure Stats",
        "Cruise Control",
      ]),
      JSON.stringify(["/images/cars/thar.jpg"]),
      "published",
      1,
      directVendorId,
      389
    );
  }

  const bannerCount = (
    db.prepare("SELECT COUNT(*) AS count FROM banners").get() as { count: number }
  ).count;

  if (bannerCount === 0) {
    const insertBanner = db.prepare(`
      INSERT INTO banners (title, subtitle, highlight_badge, cta_text, cta_link, image_url, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertBanner.run(
      "Drive Home Certified Pre-Owned Cars in Bhubaneswar",
      "Every vehicle undergoes a 200-point mechanical inspection, guaranteed RC transfer, instant re-finance up to 85%, and complimentary Car Spa polish.",
      "M/S MAHAVEER MOTORS ASSURED",
      "Browse Verified Cars",
      "/cars",
      "/images/cars/fortuner.jpg",
      1
    );
    insertBanner.run(
      "Festive Upgrade & Zero-Hassle Re-Finance Deals",
      "Save up to ₹1,60,000 on flagship SUVs & Sedans with rapid 24-hour loan approval at Pandara Bypass Showroom.",
      "LIMITED TIME OFFER",
      "Explore Special Offers",
      "/offers",
      "/images/cars/creta.jpg",
      2
    );
  }

  const offerCount = (
    db.prepare("SELECT COUNT(*) AS count FROM offers").get() as { count: number }
  ).count;

  if (offerCount === 0) {
    const insertOffer = db.prepare(`
      INSERT INTO offers (title, subtitle, badge_text, discount_label, image_url, cta_text, cta_link, show_as_popup, is_active, valid_until)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertOffer.run(
      "Odisha Road-Ready Festival Bonus + Free Car Spa",
      "Book any certified SUV or Sedan this week and unlock up to ₹1,60,000 instant savings plus a complimentary 3M Ceramic Car Spa package.",
      "HOT DEAL",
      "Save up to ₹1.60L",
      "/images/cars/fortuner.jpg",
      "View Discounted Cars",
      "/offers",
      1,
      validUntil
    );
    insertOffer.run(
      "Instant Re-Finance & RC Transfer Express",
      "Lowest interest rates starting at 9.75% p.a. with minimal documentation for salaried & business owners across Odisha.",
      "RE-FINANCE",
      "Up to 85% Loan",
      "/images/cars/city.jpg",
      "Apply for Re-Finance",
      "/contact",
      0,
      validUntil
    );
  }

  const couponCount = (
    db.prepare("SELECT COUNT(*) AS count FROM coupons").get() as { count: number }
  ).count;

  if (couponCount === 0) {
    const insertCoupon = db.prepare(`
      INSERT INTO coupons (code, title, discount_type, discount_value, min_car_price, max_discount, usage_limit, used_count, valid_from, valid_until, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertCoupon.run(
      "MAHAVEER25",
      "Showroom Visit & Booking Token Bonus",
      "flat",
      25000,
      800000,
      25000,
      50,
      12,
      validFrom,
      validUntil
    );
    insertCoupon.run(
      "CARSPAFREE",
      "Complimentary Premium Car Spa & Polish",
      "flat",
      12000,
      400000,
      12000,
      100,
      29,
      validFrom,
      validUntil
    );
  }

  const galleryCount = (
    db.prepare("SELECT COUNT(*) AS count FROM gallery_items").get() as { count: number }
  ).count;

  if (galleryCount === 0) {
    const insertGallery = db.prepare(`
      INSERT INTO gallery_items (title, category, image_url, caption, is_active)
      VALUES (?, ?, ?, ?, 1)
    `);
    insertGallery.run(
      "Official Pandara Showroom Identity",
      "showroom",
      "/images/brand/mahaveer-card.jpg",
      "M/S Mahaveer Motors — Complete Unit of Old Car Sale & Purchase, Re-Finance & Car Spa at Pandara, Bhubaneswar.",
    );
    insertGallery.run(
      "Flagship SUV Studio Inspection",
      "showroom",
      "/images/cars/fortuner.jpg",
      "200-point certified inspection bay ensuring verified mechanical condition.",
    );
    insertGallery.run(
      "Ceramic Polish & Detailing Bay",
      "car_spa",
      "/images/cars/creta.jpg",
      "Full interior deep-clean, paint correction, and ceramic glaze before delivery.",
    );
    insertGallery.run(
      "Customer Handover Ready Fleet",
      "deliveries",
      "/images/cars/city.jpg",
      "Same-day insurance endorsement and Odisha RTO RC transfer assistance.",
    );
  }

  const enquiryCount = (
    db.prepare("SELECT COUNT(*) AS count FROM enquiries").get() as { count: number }
  ).count;

  if (enquiryCount === 0) {
    const firstCar = db.prepare("SELECT id FROM cars LIMIT 1").get() as { id: number };
    const secondCar = db.prepare("SELECT id FROM cars LIMIT 1 OFFSET 1").get() as { id: number };
    const insertEnq = db.prepare(`
      INSERT INTO enquiries (car_id, customer_name, phone, email, message, enquiry_type, status, assigned_to)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertEnq.run(
      firstCar.id,
      "Debashis Mohapatra",
      "9437098123",
      "debashis.m@example.com",
      "Interested in 2022 Toyota Fortuner 4x4. Can I book a test drive tomorrow at Pandara showroom with re-finance check?",
      "buy",
      "new",
      "Jilu Prusty"
    );
    insertEnq.run(
      secondCar.id,
      "Satyajit Swain",
      "9861223344",
      "satyajit@example.com",
      "Looking for Creta SX(O) exchange quote against my 2019 Swift ZXI.",
      "sell_valuation",
      "contacted",
      "Subham Mohanty"
    );
    insertEnq.run(
      null,
      "Lipsa Nayak",
      "9938112200",
      "lipsa@example.com",
      "Need full Car Spa ceramic coating & interior steam polish quote for Honda City.",
      "car_spa",
      "qualified",
      "Jilu Prusty"
    );
  }

  const bookingCount = (
    db.prepare("SELECT COUNT(*) AS count FROM bookings").get() as { count: number }
  ).count;

  if (bookingCount === 0) {
    const firstCar = db.prepare("SELECT id FROM cars LIMIT 1").get() as { id: number };
    const secondCar = db.prepare("SELECT id FROM cars LIMIT 1 OFFSET 1").get() as { id: number };
    const customer = db
      .prepare("SELECT id FROM users WHERE email = 'rahul.patnaik@example.com'")
      .get() as { id: number };

    const insertBooking = db.prepare(`
      INSERT INTO bookings (booking_code, car_id, user_id, customer_name, customer_phone, customer_email, booking_type, scheduled_date, token_amount, status, dispute_reason, resolution_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertBooking.run(
      "BK-MM101",
      firstCar.id,
      customer.id,
      "Rahul Patnaik",
      "9861044556",
      "rahul.patnaik@example.com",
      "token_reservation",
      "2026-12-12",
      21000,
      "confirmed",
      "",
      "Token received via UPI; inspection sheet shared."
    );
    insertBooking.run(
      "BK-MM102",
      secondCar.id,
      customer.id,
      "Rahul Patnaik",
      "9861044556",
      "rahul.patnaik@example.com",
      "test_drive",
      "2026-12-14",
      0,
      "pending",
      "",
      ""
    );
  }

  const txnCount = (
    db.prepare("SELECT COUNT(*) AS count FROM transactions").get() as { count: number }
  ).count;

  if (txnCount === 0) {
    const booking = db.prepare("SELECT id, car_id, user_id FROM bookings LIMIT 1").get() as {
      id: number;
      car_id: number;
      user_id: number;
    };
    const insertTxn = db.prepare(`
      INSERT INTO transactions (txn_code, booking_id, user_id, car_id, customer_name, amount, commission_amount, txn_type, payment_method, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertTxn.run(
      "TXN-90218",
      booking.id,
      booking.user_id,
      booking.car_id,
      "Rahul Patnaik",
      21000,
      1050,
      "booking_token",
      "UPI (PhonePe)",
      "completed"
    );
    insertTxn.run(
      "TXN-90219",
      null,
      null,
      booking.car_id,
      "Swagatika Dash",
      14500,
      2900,
      "car_spa",
      "Card / POS",
      "completed"
    );
    insertTxn.run(
      "TXN-90220",
      null,
      null,
      null,
      "Biswajit Jena",
      1250000,
      31250,
      "refinance_payout",
      "Bank Transfer (RTGS)",
      "completed"
    );
  }

  const ticketCount = (
    db.prepare("SELECT COUNT(*) AS count FROM tickets").get() as { count: number }
  ).count;

  if (ticketCount === 0) {
    const customer = db
      .prepare("SELECT id FROM users WHERE email = 'rahul.patnaik@example.com'")
      .get() as { id: number };
    const insertTicket = db.prepare(`
      INSERT INTO tickets (ticket_code, user_id, customer_name, customer_phone, customer_email, subject, channel, priority, status, assigned_to, messages_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertTicket.run(
      "TKT-401",
      customer.id,
      "Rahul Patnaik",
      "9861044556",
      "rahul.patnaik@example.com",
      "RC Transfer Timeline & NOC Copy Request",
      "whatsapp",
      "high",
      "in_progress",
      "Jilu Prusty",
      JSON.stringify([
        {
          sender: "Rahul Patnaik",
          role: "customer",
          text: "Hi team, please share the Odisha RTO Form 29/30 acknowledgement copy for my booking.",
          at: "2026-12-08 11:30",
        },
        {
          sender: "Jilu Prusty",
          role: "staff",
          text: "Form 29/30 is filed at Bhubaneswar RTO. Digital receipt will be uploaded within 24 hours.",
          at: "2026-12-08 12:15",
        },
      ])
    );
    insertTicket.run(
      "TKT-402",
      null,
      "Manas Ranjan Sahu",
      "9437882211",
      "manas@example.com",
      "Re-Finance EMI Rate Query for 2021 Honda City",
      "web",
      "medium",
      "open",
      "Priyanka Dash",
      JSON.stringify([
        {
          sender: "Manas Ranjan Sahu",
          role: "customer",
          text: "Do you offer 85% loan for salaried employees in Bhubaneswar?",
          at: "2026-12-09 10:10",
        },
      ])
    );
  }

  const reviewCount = (
    db.prepare("SELECT COUNT(*) AS count FROM reviews").get() as { count: number }
  ).count;

  if (reviewCount === 0) {
    const car1 = db.prepare("SELECT id FROM cars LIMIT 1").get() as { id: number };
    const car2 = db.prepare("SELECT id FROM cars LIMIT 1 OFFSET 1").get() as { id: number };
    const insertReview = db.prepare(`
      INSERT INTO reviews (car_id, author_name, rating, comment, moderation_status, flag_reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertReview.run(
      car1.id,
      "Sanjib Kumar Panda",
      5,
      "Bought our Fortuner from Jilu bhai at Pandara showroom. Cleanest vehicle history, zero hidden charges, and RC delivered right on time.",
      "approved",
      ""
    );
    insertReview.run(
      car2.id,
      "Ritika Mohanty",
      5,
      "Loved the showroom transparency and Car Spa ceramic finish before handover. Smooth re-finance approval too.",
      "approved",
      ""
    );
    insertReview.run(
      car1.id,
      "Guest Reviewer 88",
      2,
      "Check external spam promo link http://spam-deal-promo.example",
      "flagged",
      "Contains suspicious external promotional URL"
    );
  }

  const notifCount = (
    db.prepare("SELECT COUNT(*) AS count FROM notifications").get() as { count: number }
  ).count;

  if (notifCount === 0) {
    const insertNotif = db.prepare(`
      INSERT INTO notifications (title, body, segment, priority, sent_by)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertNotif.run(
      "Weekend Mega Exchange & Re-Finance Mela at Pandara",
      "Get instant on-spot valuation for your old car and up to ₹1,60,000 off on verified SUVs this weekend at New Cuttack Puri Bypass, Pandara.",
      "all",
      "promo",
      "Jilu Prusty"
    );
    insertNotif.run(
      "Free Monsoon Car Spa Check-up",
      "Registered Mahaveer Motors customers receive complimentary AC sanitization & wax inspection.",
      "customers",
      "info",
      "Subham Mohanty"
    );
  }

  const settingsCount = (
    db.prepare("SELECT COUNT(*) AS count FROM site_settings").get() as { count: number }
  ).count;

  if (settingsCount === 0) {
    const upsertSetting = db.prepare(`
      INSERT INTO site_settings (key, value_json) VALUES (?, ?)
    `);
    upsertSetting.run(
      "company_profile",
      JSON.stringify({
        companyName: "M/S Mahaveer Motors",
        proprietorName: "Jilu Prusty",
        tagline: "A Complete Unit of Old Car Sale & Purchase",
        secondaryTagline: "Re-Finance Facility Available • Also Unique Solution of Car Spa, Polish & Service",
        city: "Bhubaneswar",
        address: "New Cuttack Puri Bypass, Pandara, Bhubaneswar - 751010, Odisha",
        website: "www.mahaveermotorspandrabbsr.com",
        email: "dkprusty40989@gmail.com",
        primaryPhone: "7751899701",
        secondaryPhone: "8249260969",
        workingHours: "Mon – Sun: 9:30 AM – 8:30 PM",
      })
    );
    upsertSetting.run(
      "about_us",
      JSON.stringify({
        headline: "Trusted Pre-Owned Car Hub at Pandara, Bhubaneswar",
        story:
          "Led by Proprietor Jilu Prusty, M/S Mahaveer Motors is Bhubaneswar's premier one-stop destination for certified old car sale & purchase, rapid re-finance approvals, and precision Car Spa detailing. Every car in our showroom goes through a strict 200-point inspection, verified odometer check, and transparent RC transfer guarantee.",
        highlights: [
          "200-Point Certified Mechanical & Body Inspection",
          "Instant Re-Finance & Easy EMI Facility up to 85%",
          "100% Genuine RC Transfer & Insurance Support",
          "In-House Car Spa, Ceramic Polish & Service Bay",
        ],
        yearsExperience: "12+",
        carsDelivered: "1,850+",
        happyFamilies: "1,700+",
      })
    );
    upsertSetting.run(
      "whatsapp_config",
      JSON.stringify({
        enabled: true,
        whatsappNumber: "917751899701",
        secondaryNumber: "918249260969",
        defaultGreeting:
          "Namaste M/S Mahaveer Motors! I am interested in checking available certified pre-owned cars at your Bhubaneswar showroom.",
        buttonLabel: "Chat on WhatsApp",
      })
    );
    upsertSetting.run(
      "social_links",
      JSON.stringify({
        facebook: "https://facebook.com",
        instagram: "https://instagram.com",
        youtube: "https://youtube.com",
        googleMaps: "https://maps.google.com/?q=Pandara+Bhubaneswar+751010",
      })
    );
  }

  const flagCount = (
    db.prepare("SELECT COUNT(*) AS count FROM feature_flags").get() as { count: number }
  ).count;

  if (flagCount === 0) {
    const insertFlag = db.prepare(`
      INSERT INTO feature_flags (key, label, description, enabled, config_json)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertFlag.run(
      "enable_whatsapp_floating",
      "Floating WhatsApp Button",
      "Display persistent click-to-chat WhatsApp widget across public pages.",
      1,
      "{}"
    );
    insertFlag.run(
      "enable_promo_popup",
      "Promotional Offer Popup",
      "Show active special offer modal on first homepage visit.",
      1,
      "{}"
    );
    insertFlag.run(
      "enable_emi_calculator",
      "Interactive Re-Finance EMI Calculator",
      "Enable live down-payment & tenure EMI sliders on car details pages.",
      1,
      "{}"
    );
    insertFlag.run(
      "enable_online_booking",
      "Test Drive & Token Reservation",
      "Allow buyers to schedule test drives and token reservations online.",
      1,
      "{}"
    );
    insertFlag.run(
      "enable_ai_car_advisor",
      "Smart AI Car Match Assistant",
      "Enable intelligent car recommendation & budget matcher on catalog.",
      1,
      "{}"
    );
    insertFlag.run(
      "require_dpdp_consent",
      "DPDP 2025 & Cookie Consent Banner",
      "Enforce explicit privacy & analytics consent prompt before tracking.",
      1,
      "{}"
    );
    insertFlag.run(
      "maintenance_mode",
      "Maintenance Mode Banner",
      "Display scheduled maintenance notice on public storefront.",
      0,
      "{}"
    );
  }

  const versionRow = db.prepare("SELECT id FROM app_version_config WHERE id = 1").get();
  if (!versionRow) {
    db.prepare(`
      INSERT INTO app_version_config (id, platform, current_version, min_required_version, force_update, update_message, release_notes)
      VALUES (1, 'web', '2.4.0', '2.0.0', 0, ?, ?)
    `).run(
      "A security and performance update is ready for M/S Mahaveer Motors.",
      "Includes Cars24-inspired quick search, instant EMI calculator, and enhanced DPDP privacy controls."
    );
  }

  const auditCount = (
    db.prepare("SELECT COUNT(*) AS count FROM audit_logs").get() as { count: number }
  ).count;

  if (auditCount === 0) {
    db.prepare(`
      INSERT INTO audit_logs (actor_email, actor_role, action, entity_type, entity_id, details_json, ip_address)
      VALUES ('system', 'system', 'SYSTEM_BOOTSTRAP', 'database', '1', '{"note":"Initial Bhubaneswar showroom inventory and 16-module admin governance seeded."}', '127.0.0.1')
    `).run();
  }

}
