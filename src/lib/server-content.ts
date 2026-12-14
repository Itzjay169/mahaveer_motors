import { ensureSeeded } from "./seed";
import { dbAll, dbGet } from "./db";
import { CarRow, formatCarDto } from "./cars";
import { CarItem, SiteContentData } from "./types";
import { todayIso } from "./format";

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function getPublicSiteContent(): Promise<SiteContentData> {
  await ensureSeeded();
  const today = todayIso();

  const [
    settingsRows,
    banners,
    offers,
    categories,
    gallery,
    coupons,
    notifications,
    flagRows,
    versionConfig,
  ] = await Promise.all([
    dbAll<{ key: string; value_json: string }>("SELECT key, value_json FROM site_settings"),
    dbAll<SiteContentData["banners"][number]>(
      "SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id DESC"
    ),
    dbAll<SiteContentData["offers"][number]>(
      "SELECT * FROM offers WHERE is_active = 1 AND (COALESCE(valid_until, '') = '' OR valid_until >= ?) ORDER BY id DESC",
      [today]
    ),
    dbAll<SiteContentData["categories"][number]>(
      "SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"
    ),
    dbAll<SiteContentData["gallery"][number]>(
      "SELECT * FROM gallery_items WHERE is_active = 1 ORDER BY id DESC"
    ),
    dbAll<SiteContentData["coupons"][number]>(
      `SELECT id, code, title, discount_type, discount_value, min_car_price, valid_until
       FROM coupons
       WHERE is_active = 1
         AND (COALESCE(valid_until, '') = '' OR valid_until >= ?)
         AND (COALESCE(valid_from, '') = '' OR valid_from <= ?)
       ORDER BY id DESC`,
      [today, today]
    ),
    dbAll<SiteContentData["notifications"][number]>(
      "SELECT id, title, body, segment, priority, created_at FROM notifications WHERE segment IN ('all', 'customers') ORDER BY id DESC LIMIT 10"
    ),
    dbAll<{ key: string; enabled: number }>("SELECT key, enabled FROM feature_flags"),
    dbGet<SiteContentData["versionConfig"]>(
      "SELECT * FROM app_version_config WHERE id = 1"
    ),
  ]);

  const settings: Record<string, unknown> = {};
  for (const row of settingsRows) {
    try {
      settings[row.key] = JSON.parse(row.value_json);
    } catch {
      settings[row.key] = {};
    }
  }

  const featureFlags: Record<string, boolean> = {};
  for (const f of flagRows) {
    featureFlags[f.key] = Number(f.enabled) === 1;
  }

  return toPlain({
    settings: settings as SiteContentData["settings"],
    banners,
    offers,
    categories,
    gallery,
    coupons,
    notifications,
    featureFlags,
    versionConfig,
  });
}

export async function getPublicCars(): Promise<CarItem[]> {
  await ensureSeeded();
  const rows = await dbAll<CarRow>(
    `SELECT c.*, cat.name AS category_name
     FROM cars c
     LEFT JOIN categories cat ON cat.id = c.category_id
     WHERE c.status IN ('published', 'sold')
     ORDER BY c.is_featured DESC, c.created_at DESC, c.id DESC`
  );
  return rows.map(formatCarDto);
}
