import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export type DbParam = SQLInputValue | boolean;

const PG_NOW_EXPR = "to_char(timezone('UTC', now()), 'YYYY-MM-DD HH24:MI:SS')";

const globalForDb = globalThis as unknown as {
  __mahaveerDb?: DatabaseSync;
  __mahaveerUploadDir?: string;
  __mahaveerIsEphemeralDb?: boolean;
  __mahaveerPgSql?: NeonQueryFunction<false, true>;
  __mahaveerPgUrl?: string;
  __mahaveerPgSchemaPromise?: Promise<void>;
};

function getPgConnectionString(): string {
  return (process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
}

export function isPostgresEnabled(): boolean {
  return Boolean(getPgConnectionString());
}

function getPgSql(): NeonQueryFunction<false, true> {
  const url = getPgConnectionString();
  if (!url) {
    throw new Error("DATABASE_URL or POSTGRES_URL environment variable is required.");
  }
  if (!globalForDb.__mahaveerPgSql || globalForDb.__mahaveerPgUrl !== url) {
    globalForDb.__mahaveerPgUrl = url;
    globalForDb.__mahaveerPgSql = neon(url, { fullResults: true });
  }
  return globalForDb.__mahaveerPgSql;
}

function resolveStorageTarget(
  configured: string | undefined,
  defaultRelParts: string[],
  fallbackRelParts: string[]
): { preferred: string; fallback: string } {
  const fallback = path.join(/*turbopackIgnore: true*/ os.tmpdir(), "mahaveer-motors", ...fallbackRelParts);
  const trimmed = configured?.trim();
  const serverless = Boolean(
    process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
  );

  if (trimmed) {
    if (path.isAbsolute(trimmed)) {
      const isReadOnlyTaskPath = serverless && trimmed.startsWith("/var/task");
      return { preferred: isReadOnlyTaskPath ? fallback : trimmed, fallback };
    }
    if (serverless) {
      return { preferred: fallback, fallback };
    }
    return { preferred: path.join(/*turbopackIgnore: true*/ process.cwd(), trimmed), fallback };
  }

  if (serverless) {
    return { preferred: fallback, fallback };
  }
  return {
    preferred: path.join(/*turbopackIgnore: true*/ process.cwd(), ...defaultRelParts),
    fallback,
  };
}

function ensureWritableDir(preferredDir: string, fallbackDir: string): string {
  try {
    fs.mkdirSync(preferredDir, { recursive: true });
    fs.accessSync(preferredDir, fs.constants.W_OK);
    return preferredDir;
  } catch {
    fs.mkdirSync(fallbackDir, { recursive: true });
    return fallbackDir;
  }
}

function getDbPath(): string {
  const { preferred, fallback } = resolveStorageTarget(
    process.env.DATABASE_PATH,
    ["data", "mahaveer-motors.db"],
    ["mahaveer-motors.db"]
  );
  const writableDir = ensureWritableDir(path.dirname(preferred), path.dirname(fallback));
  const usedFallback = writableDir !== path.dirname(preferred);
  const fileName = path.basename(usedFallback ? fallback : preferred);
  const resolved = path.join(/*turbopackIgnore: true*/ writableDir, fileName);
  const isServerless = Boolean(
    process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  const tmpPrefix = path.join(/*turbopackIgnore: true*/ os.tmpdir(), "mahaveer-motors");
  globalForDb.__mahaveerIsEphemeralDb = isServerless && resolved.startsWith(tmpPrefix);
  return resolved;
}

export function isServerlessEphemeralDb(): boolean {
  if (isPostgresEnabled()) return false;
  getSqliteDb();
  return Boolean(globalForDb.__mahaveerIsEphemeralDb);
}

export function getUploadDir(): string {
  if (globalForDb.__mahaveerUploadDir) {
    return globalForDb.__mahaveerUploadDir;
  }
  const { preferred, fallback } = resolveStorageTarget(
    process.env.UPLOAD_STORAGE_PATH,
    ["data", "uploads"],
    ["uploads"]
  );
  const writableDir = ensureWritableDir(preferred, fallback);
  globalForDb.__mahaveerUploadDir = writableDir;
  return writableDir;
}

function initSqliteSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      permissions_json TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      status TEXT NOT NULL DEFAULT 'active',
      is_verified INTEGER NOT NULL DEFAULT 0,
      consent_dpdp INTEGER NOT NULL DEFAULT 0,
      consent_analytics INTEGER NOT NULL DEFAULT 0,
      consent_timestamp TEXT,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_jti TEXT NOT NULL UNIQUE,
      device_name TEXT NOT NULL DEFAULT 'Web Browser',
      user_agent TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
      revoked INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      icon TEXT NOT NULL DEFAULT 'Car',
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT 'Bhubaneswar',
      kyc_status TEXT NOT NULL DEFAULT 'pending',
      commission_rate REAL NOT NULL DEFAULT 2.5,
      total_cars_supplied INTEGER NOT NULL DEFAULT 0,
      total_payout INTEGER NOT NULL DEFAULT 0,
      pending_payout INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      brand TEXT NOT NULL,
      model TEXT NOT NULL,
      variant TEXT NOT NULL DEFAULT '',
      category_id INTEGER,
      manufacturing_year INTEGER NOT NULL,
      engine_cc INTEGER NOT NULL DEFAULT 0,
      cylinders INTEGER NOT NULL DEFAULT 4,
      power TEXT NOT NULL DEFAULT '',
      torque TEXT NOT NULL DEFAULT '',
      fuel_type TEXT NOT NULL,
      mileage TEXT NOT NULL DEFAULT '',
      transmission TEXT NOT NULL,
      km_driven INTEGER NOT NULL DEFAULT 0,
      ownership TEXT NOT NULL DEFAULT '1st Owner',
      exterior_color TEXT NOT NULL DEFAULT '',
      interior_color TEXT NOT NULL DEFAULT 'Black & Beige',
      body_type TEXT NOT NULL DEFAULT 'SUV',
      doors INTEGER NOT NULL DEFAULT 5,
      seating_capacity INTEGER NOT NULL DEFAULT 5,
      registration_number TEXT NOT NULL DEFAULT '',
      insurance_status TEXT NOT NULL DEFAULT 'Comprehensive Valid',
      rc_status TEXT NOT NULL DEFAULT 'Original RC Ready',
      car_condition TEXT NOT NULL DEFAULT 'Certified Excellent',
      service_history TEXT NOT NULL DEFAULT 'Authorized Service History Available',
      fixed_price INTEGER NOT NULL,
      discounted_price INTEGER,
      description_html TEXT NOT NULL DEFAULT '',
      features_json TEXT NOT NULL DEFAULT '[]',
      images_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'published',
      is_featured INTEGER NOT NULL DEFAULT 0,
      vendor_id INTEGER,
      views_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
      FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      car_id INTEGER,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      enquiry_type TEXT NOT NULL DEFAULT 'buy',
      status TEXT NOT NULL DEFAULT 'new',
      assigned_to TEXT NOT NULL DEFAULT 'Jilu Prusty',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (car_id) REFERENCES cars(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT NOT NULL UNIQUE,
      car_id INTEGER,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      booking_type TEXT NOT NULL DEFAULT 'test_drive',
      scheduled_date TEXT NOT NULL,
      token_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      dispute_reason TEXT NOT NULL DEFAULT '',
      resolution_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (car_id) REFERENCES cars(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      txn_code TEXT NOT NULL UNIQUE,
      booking_id INTEGER,
      user_id INTEGER,
      car_id INTEGER,
      customer_name TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL,
      commission_amount INTEGER NOT NULL DEFAULT 0,
      txn_type TEXT NOT NULL DEFAULT 'booking_token',
      payment_method TEXT NOT NULL DEFAULT 'UPI',
      status TEXT NOT NULL DEFAULT 'completed',
      refund_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (car_id) REFERENCES cars(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      discount_type TEXT NOT NULL DEFAULT 'flat',
      discount_value INTEGER NOT NULL,
      min_car_price INTEGER NOT NULL DEFAULT 0,
      max_discount INTEGER NOT NULL DEFAULT 0,
      usage_limit INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      valid_from TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      badge_text TEXT NOT NULL DEFAULT 'SPECIAL OFFER',
      discount_label TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '/images/cars/fortuner.jpg',
      cta_text TEXT NOT NULL DEFAULT 'Claim Offer',
      cta_link TEXT NOT NULL DEFAULT '/offers',
      show_as_popup INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      valid_until TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      highlight_badge TEXT NOT NULL DEFAULT 'MAHAVEER CERTIFIED',
      cta_text TEXT NOT NULL DEFAULT 'Explore Cars',
      cta_link TEXT NOT NULL DEFAULT '/cars',
      image_url TEXT NOT NULL DEFAULT '/images/cars/fortuner.jpg',
      car_id INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'showroom',
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'web',
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'open',
      assigned_to TEXT NOT NULL DEFAULT 'Support Desk',
      messages_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      car_id INTEGER,
      user_id INTEGER,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT 5,
      comment TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      flag_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (car_id) REFERENCES cars(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      segment TEXT NOT NULL DEFAULT 'all',
      priority TEXT NOT NULL DEFAULT 'info',
      sent_by TEXT NOT NULL DEFAULT 'Admin',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_email TEXT NOT NULL DEFAULT 'system',
      actor_role TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feature_flags (
      key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      config_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_version_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      platform TEXT NOT NULL DEFAULT 'web',
      current_version TEXT NOT NULL DEFAULT '2.4.0',
      min_required_version TEXT NOT NULL DEFAULT '2.0.0',
      force_update INTEGER NOT NULL DEFAULT 0,
      update_message TEXT NOT NULL DEFAULT 'A security and performance update is available for M/S Mahaveer Motors.',
      release_notes TEXT NOT NULL DEFAULT 'Improved mobile inventory search, instant WhatsApp quote card, and DPDP consent controls.',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS uploaded_media (
      filename TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

const PG_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    permissions_json TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    status TEXT NOT NULL DEFAULT 'active',
    is_verified INTEGER NOT NULL DEFAULT 0,
    consent_dpdp INTEGER NOT NULL DEFAULT 0,
    consent_analytics INTEGER NOT NULL DEFAULT 0,
    consent_timestamp TEXT,
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_jti TEXT NOT NULL UNIQUE,
    device_name TEXT NOT NULL DEFAULT 'Web Browser',
    user_agent TEXT NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
    revoked INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR}),
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    icon TEXT NOT NULL DEFAULT 'Car',
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS vendors (
    id SERIAL PRIMARY KEY,
    company_name TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT 'Bhubaneswar',
    kyc_status TEXT NOT NULL DEFAULT 'pending',
    commission_rate DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    total_cars_supplied INTEGER NOT NULL DEFAULT 0,
    total_payout INTEGER NOT NULL DEFAULT 0,
    pending_payout INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS cars (
    id SERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    brand TEXT NOT NULL,
    model TEXT NOT NULL,
    variant TEXT NOT NULL DEFAULT '',
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    manufacturing_year INTEGER NOT NULL,
    engine_cc INTEGER NOT NULL DEFAULT 0,
    cylinders INTEGER NOT NULL DEFAULT 4,
    power TEXT NOT NULL DEFAULT '',
    torque TEXT NOT NULL DEFAULT '',
    fuel_type TEXT NOT NULL,
    mileage TEXT NOT NULL DEFAULT '',
    transmission TEXT NOT NULL,
    km_driven INTEGER NOT NULL DEFAULT 0,
    ownership TEXT NOT NULL DEFAULT '1st Owner',
    exterior_color TEXT NOT NULL DEFAULT '',
    interior_color TEXT NOT NULL DEFAULT 'Black & Beige',
    body_type TEXT NOT NULL DEFAULT 'SUV',
    doors INTEGER NOT NULL DEFAULT 5,
    seating_capacity INTEGER NOT NULL DEFAULT 5,
    registration_number TEXT NOT NULL DEFAULT '',
    insurance_status TEXT NOT NULL DEFAULT 'Comprehensive Valid',
    rc_status TEXT NOT NULL DEFAULT 'Original RC Ready',
    car_condition TEXT NOT NULL DEFAULT 'Certified Excellent',
    service_history TEXT NOT NULL DEFAULT 'Authorized Service History Available',
    fixed_price INTEGER NOT NULL,
    discounted_price INTEGER,
    description_html TEXT NOT NULL DEFAULT '',
    features_json TEXT NOT NULL DEFAULT '[]',
    images_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'published',
    is_featured INTEGER NOT NULL DEFAULT 0,
    vendor_id INTEGER REFERENCES vendors(id) ON DELETE SET NULL,
    views_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR}),
    updated_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS enquiries (
    id SERIAL PRIMARY KEY,
    car_id INTEGER REFERENCES cars(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    enquiry_type TEXT NOT NULL DEFAULT 'buy',
    status TEXT NOT NULL DEFAULT 'new',
    assigned_to TEXT NOT NULL DEFAULT 'Jilu Prusty',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    booking_code TEXT NOT NULL UNIQUE,
    car_id INTEGER REFERENCES cars(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT NOT NULL DEFAULT '',
    booking_type TEXT NOT NULL DEFAULT 'test_drive',
    scheduled_date TEXT NOT NULL,
    token_amount INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    dispute_reason TEXT NOT NULL DEFAULT '',
    resolution_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR}),
    updated_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    txn_code TEXT NOT NULL UNIQUE,
    booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    car_id INTEGER REFERENCES cars(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL DEFAULT '',
    amount INTEGER NOT NULL,
    commission_amount INTEGER NOT NULL DEFAULT 0,
    txn_type TEXT NOT NULL DEFAULT 'booking_token',
    payment_method TEXT NOT NULL DEFAULT 'UPI',
    status TEXT NOT NULL DEFAULT 'completed',
    refund_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS coupons (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    discount_type TEXT NOT NULL DEFAULT 'flat',
    discount_value INTEGER NOT NULL,
    min_car_price INTEGER NOT NULL DEFAULT 0,
    max_discount INTEGER NOT NULL DEFAULT 0,
    usage_limit INTEGER NOT NULL DEFAULT 100,
    used_count INTEGER NOT NULL DEFAULT 0,
    valid_from TEXT NOT NULL,
    valid_until TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS offers (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    badge_text TEXT NOT NULL DEFAULT 'SPECIAL OFFER',
    discount_label TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '/images/cars/fortuner.jpg',
    cta_text TEXT NOT NULL DEFAULT 'Claim Offer',
    cta_link TEXT NOT NULL DEFAULT '/offers',
    show_as_popup INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    valid_until TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS banners (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    highlight_badge TEXT NOT NULL DEFAULT 'MAHAVEER CERTIFIED',
    cta_text TEXT NOT NULL DEFAULT 'Explore Cars',
    cta_link TEXT NOT NULL DEFAULT '/cars',
    image_url TEXT NOT NULL DEFAULT '/images/cars/fortuner.jpg',
    car_id INTEGER,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS gallery_items (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'showroom',
    image_url TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS tickets (
    id SERIAL PRIMARY KEY,
    ticket_code TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'web',
    priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'open',
    assigned_to TEXT NOT NULL DEFAULT 'Support Desk',
    messages_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR}),
    updated_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id SERIAL PRIMARY KEY,
    car_id INTEGER REFERENCES cars(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 5,
    comment TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    moderation_status TEXT NOT NULL DEFAULT 'approved',
    flag_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    segment TEXT NOT NULL DEFAULT 'all',
    priority TEXT NOT NULL DEFAULT 'info',
    sent_by TEXT NOT NULL DEFAULT 'Admin',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    actor_id INTEGER,
    actor_email TEXT NOT NULL DEFAULT 'system',
    actor_role TEXT NOT NULL DEFAULT 'system',
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL DEFAULT '',
    details_json TEXT NOT NULL DEFAULT '{}',
    ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS feature_flags (
    key TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    config_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS app_version_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    platform TEXT NOT NULL DEFAULT 'web',
    current_version TEXT NOT NULL DEFAULT '2.4.0',
    min_required_version TEXT NOT NULL DEFAULT '2.0.0',
    force_update INTEGER NOT NULL DEFAULT 0,
    update_message TEXT NOT NULL DEFAULT 'A security and performance update is available for M/S Mahaveer Motors.',
    release_notes TEXT NOT NULL DEFAULT 'Improved mobile inventory search, instant WhatsApp quote card, and DPDP consent controls.',
    updated_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE TABLE IF NOT EXISTS uploaded_media (
    filename TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (${PG_NOW_EXPR})
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cars_status_featured ON cars (status, is_featured DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_cars_category ON cars (category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_car_mod ON reviews (car_id, moderation_status)`,
  `CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id, created_at DESC)`,
];

export function getSqliteDb(): DatabaseSync {
  if (!globalForDb.__mahaveerDb) {
    const dbPath = getDbPath();
    getUploadDir();
    const db = new DatabaseSync(dbPath);
    initSqliteSchema(db);
    globalForDb.__mahaveerDb = db;
  }
  return globalForDb.__mahaveerDb;
}

export async function ensureSchema(): Promise<void> {
  if (!isPostgresEnabled()) {
    getSqliteDb();
    return;
  }
  if (!globalForDb.__mahaveerPgSchemaPromise) {
    globalForDb.__mahaveerPgSchemaPromise = (async () => {
      const sql = getPgSql();
      await sql.transaction(PG_SCHEMA_STATEMENTS.map((stmt) => sql.query(stmt)));
    })().catch((err) => {
      globalForDb.__mahaveerPgSchemaPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__mahaveerPgSchemaPromise;
}

/**
 * Translates SQLite `?` placeholders and unquoted `datetime('now')` calls into Postgres syntax
 * while preserving single-quoted SQL string literals verbatim.
 */
function toPgSql(query: string): string {
  let out = "";
  let paramIdx = 0;
  let inSingleQuote = false;

  for (let i = 0; i < query.length; i += 1) {
    const ch = query[i];
    if (inSingleQuote) {
      out += ch;
      if (ch === "'") {
        if (query[i + 1] === "'") {
          out += "'";
          i += 1;
        } else {
          inSingleQuote = false;
        }
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      out += ch;
      continue;
    }

    if (ch === "?") {
      paramIdx += 1;
      out += `$${paramIdx}`;
      continue;
    }

    if (
      (ch === "d" || ch === "D") &&
      query.slice(i, i + 15).toLowerCase() === "datetime('now')"
    ) {
      out += PG_NOW_EXPR;
      i += 14;
      continue;
    }

    out += ch;
  }

  return out;
}

function normalizeSqliteParams(params: DbParam[]): SQLInputValue[] {
  return params.map((p) => (typeof p === "boolean" ? (p ? 1 : 0) : p));
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  params: DbParam[] = []
): Promise<T[]> {
  if (isPostgresEnabled()) {
    await ensureSchema();
    const pgSql = getPgSql();
    const result = await pgSql.query(toPgSql(sql), params);
    return result.rows as T[];
  }
  const db = getSqliteDb();
  return db.prepare(sql).all(...normalizeSqliteParams(params)) as unknown as T[];
}

export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  params: DbParam[] = []
): Promise<T | undefined> {
  if (isPostgresEnabled()) {
    const rows = await dbAll<T>(sql, params);
    return rows[0];
  }
  const db = getSqliteDb();
  return db.prepare(sql).get(...normalizeSqliteParams(params)) as unknown as T | undefined;
}

export async function dbRun(
  sql: string,
  params: DbParam[] = []
): Promise<{ changes: number }> {
  if (isPostgresEnabled()) {
    await ensureSchema();
    const pgSql = getPgSql();
    const result = await pgSql.query(toPgSql(sql), params);
    return { changes: Number(result.rowCount ?? 0) };
  }
  const db = getSqliteDb();
  const res = db.prepare(sql).run(...normalizeSqliteParams(params));
  return { changes: Number(res.changes ?? 0) };
}

export async function dbInsert(
  sql: string,
  params: DbParam[] = []
): Promise<number> {
  if (isPostgresEnabled()) {
    await ensureSchema();
    const pgSql = getPgSql();
    const pgText = /\breturning\b/i.test(sql) ? toPgSql(sql) : `${toPgSql(sql)} RETURNING id`;
    const result = await pgSql.query(pgText, params);
    return Number((result.rows[0] as { id?: number | string } | undefined)?.id ?? 0);
  }
  const db = getSqliteDb();
  const res = db.prepare(sql).run(...normalizeSqliteParams(params));
  return Number(res.lastInsertRowid);
}

export async function dbBatch(
  statements: Array<{ sql: string; params?: DbParam[] }>
): Promise<void> {
  if (statements.length === 0) return;
  if (isPostgresEnabled()) {
    await ensureSchema();
    const pgSql = getPgSql();
    await pgSql.transaction(
      statements.map((st) => pgSql.query(toPgSql(st.sql), st.params ?? []))
    );
    return;
  }
  const db = getSqliteDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const st of statements) {
      db.prepare(st.sql).run(...normalizeSqliteParams(st.params ?? []));
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
