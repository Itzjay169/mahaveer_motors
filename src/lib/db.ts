import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const globalForDb = globalThis as unknown as {
  __mahaveerDb?: DatabaseSync;
  __mahaveerUploadDir?: string;
  __mahaveerIsEphemeralDb?: boolean;
};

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
  getDb();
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

function initSchema(db: DatabaseSync): void {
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
  `);
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__mahaveerDb) {
    const dbPath = getDbPath();
    getUploadDir();
    const db = new DatabaseSync(dbPath);
    initSchema(db);
    globalForDb.__mahaveerDb = db;
  }
  return globalForDb.__mahaveerDb;
}
