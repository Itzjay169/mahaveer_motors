import { ensureSeeded } from "./seed";
import { getDb } from "./db";
import { CarRow, formatCarDto } from "./cars";
import { CarItem, SiteContentData } from "./types";
import { todayIso } from "./format";

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getPublicSiteContent(): SiteContentData {
  ensureSeeded();
  const db = getDb();

  const settingsRows = db
    .prepare("SELECT key, value_json FROM site_settings")
    .all() as { key: string; value_json: string }[];
  const settings: Record<string, unknown> = {};
  for (const row of settingsRows) {
    try {
      settings[row.key] = JSON.parse(row.value_json);
    } catch {
      settings[row.key] = {};
    }
  }

  const banners = toPlain(
    db
      .prepare("SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id DESC")
      .all() as SiteContentData["banners"]
  );
  // Expired promotions are hidden automatically (they used to stay on the site forever).
  // Dates are compared as YYYY-MM-DD in India time; an empty date means "no expiry".
  const today = todayIso();
  const offers = toPlain(
    db
      .prepare(
        "SELECT * FROM offers WHERE is_active = 1 AND (COALESCE(valid_until, '') = '' OR valid_until >= ?) ORDER BY id DESC"
      )
      .all(today) as SiteContentData["offers"]
  );
  const categories = toPlain(
    db
      .prepare("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC")
      .all() as SiteContentData["categories"]
  );
  const gallery = toPlain(
    db
      .prepare("SELECT * FROM gallery_items WHERE is_active = 1 ORDER BY id DESC")
      .all() as SiteContentData["gallery"]
  );
  const coupons = toPlain(
    db
      .prepare(
        `SELECT id, code, title, discount_type, discount_value, min_car_price, valid_until
         FROM coupons
         WHERE is_active = 1
           AND (COALESCE(valid_until, '') = '' OR valid_until >= ?)
           AND (COALESCE(valid_from, '') = '' OR valid_from <= ?)
         ORDER BY id DESC`
      )
      .all(today, today) as SiteContentData["coupons"]
  );
  const notifications = toPlain(
    db
      .prepare(
        "SELECT id, title, body, segment, priority, created_at FROM notifications WHERE segment IN ('all', 'customers') ORDER BY id DESC LIMIT 10"
      )
      .all() as SiteContentData["notifications"]
  );

  const flagRows = db
    .prepare("SELECT key, enabled FROM feature_flags")
    .all() as { key: string; enabled: number }[];
  const featureFlags: Record<string, boolean> = {};
  for (const f of flagRows) {
    featureFlags[f.key] = f.enabled === 1;
  }

  const versionConfig = toPlain(
    db
      .prepare("SELECT * FROM app_version_config WHERE id = 1")
      .get() as SiteContentData["versionConfig"]
  );

  return {
    settings: settings as SiteContentData["settings"],
    banners,
    offers,
    categories,
    gallery,
    coupons,
    notifications,
    featureFlags,
    versionConfig,
  };
}

export function getPublicCars(): CarItem[] {
  ensureSeeded();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, cat.name AS category_name
       FROM cars c
       LEFT JOIN categories cat ON cat.id = c.category_id
       WHERE c.status IN ('published', 'sold')
       ORDER BY c.is_featured DESC, c.created_at DESC, c.id DESC`
    )
    .all() as unknown as CarRow[];
  return rows.map(formatCarDto);
}
