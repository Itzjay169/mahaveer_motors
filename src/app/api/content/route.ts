import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";

export async function GET() {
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

  const banners = db
    .prepare("SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id DESC")
    .all();
  const offers = db
    .prepare("SELECT * FROM offers WHERE is_active = 1 ORDER BY id DESC")
    .all();
  const categories = db
    .prepare("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC")
    .all();
  const gallery = db
    .prepare("SELECT * FROM gallery_items WHERE is_active = 1 ORDER BY id DESC")
    .all();
  const coupons = db
    .prepare(
      "SELECT id, code, title, discount_type, discount_value, min_car_price, valid_until FROM coupons WHERE is_active = 1 ORDER BY id DESC"
    )
    .all();
  const notifications = db
    .prepare(
      "SELECT id, title, body, segment, priority, created_at FROM notifications WHERE segment IN ('all', 'customers') ORDER BY id DESC LIMIT 10"
    )
    .all();

  const flagRows = db
    .prepare("SELECT key, label, enabled FROM feature_flags")
    .all() as { key: string; label: string; enabled: number }[];
  const featureFlags: Record<string, boolean> = {};
  for (const f of flagRows) {
    featureFlags[f.key] = f.enabled === 1;
  }

  const versionConfig = db
    .prepare("SELECT * FROM app_version_config WHERE id = 1")
    .get();

  return NextResponse.json({
    settings,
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
