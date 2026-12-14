import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { dbAll, dbGet, dbInsert, dbRun } from "@/lib/db";
import { GuardResult, requireAuth } from "@/lib/api-guard";
import { hasPermission } from "@/lib/auth";
import { getClientIp, jsonError, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { slugify } from "@/lib/format";
import { z } from "zod";

// Each content section is guarded by the matching role permission. Before, any staff
// account (even a support agent) could edit banners/categories or the site-wide settings.
// Site-wide settings (company profile, WhatsApp number...) stay super-admin only ("*").
const SECTION_PERMISSION: Record<string, string> = {
  banner: "banners:manage",
  offer: "offers:manage",
  category: "categories:manage",
  gallery: "gallery:manage",
  settings: "*",
};

function denyUnlessAllowed(guard: GuardResult, section: string | undefined): NextResponse | null {
  const needed = section ? SECTION_PERMISSION[section] : undefined;
  if (!needed || hasPermission(guard.user, needed)) return null; // unknown sections are rejected by the caller
  return jsonError("Insufficient role permissions", 403, guard.headers);
}

// Links and images typed into the CMS end up in href/src attributes: only site-relative
// paths and http(s) URLs are accepted (blocks javascript: / data: style values).
const SAFE_URL = /^(\/(?!\/)|https?:\/\/)/i;
const safeUrl = (fallback: string, max = 300) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => v === "" || SAFE_URL.test(v), "Links and images must start with / or https://")
    .default(fallback);
const isoDateOrEmpty = z
  .string()
  .trim()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Date must look like 2027-03-31")
  .default("");

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const settingsRows = await dbAll<{ key: string; value_json: string }>(
    "SELECT key, value_json FROM site_settings"
  );
  const settings: Record<string, unknown> = {};
  for (const row of settingsRows) {
    try {
      settings[row.key] = JSON.parse(row.value_json);
    } catch {
      settings[row.key] = {};
    }
  }

  const [banners, offers, categories, gallery] = await Promise.all([
    dbAll("SELECT * FROM banners ORDER BY sort_order ASC, id DESC"),
    dbAll("SELECT * FROM offers ORDER BY id DESC"),
    dbAll("SELECT * FROM categories ORDER BY sort_order ASC, id ASC"),
    dbAll("SELECT * FROM gallery_items ORDER BY id DESC"),
  ]);

  return NextResponse.json(
    {
      settings,
      banners,
      offers,
      categories,
      gallery,
    },
    { headers: { ...guard.headers, "Cache-Control": "no-store, max-age=0" } }
  );
}

const createContentSchema = z.discriminatedUnion("section", [
  z.object({
    section: z.literal("banner"),
    title: z.string().trim().min(2).max(160),
    subtitle: z.string().trim().max(400).default(""),
    highlightBadge: z.string().trim().max(60).default("MAHAVEER CERTIFIED"),
    ctaText: z.string().trim().max(50).default("Explore Cars"),
    ctaLink: safeUrl("/cars", 200),
    imageUrl: safeUrl("/images/cars/fortuner.jpg"),
  }),
  z.object({
    section: z.literal("offer"),
    title: z.string().trim().min(2).max(160),
    subtitle: z.string().trim().max(400).default(""),
    badgeText: z.string().trim().max(40).default("HOT DEAL"),
    discountLabel: z.string().trim().max(60).default(""),
    imageUrl: safeUrl("/images/cars/fortuner.jpg"),
    ctaText: z.string().trim().max(50).default("Claim Offer"),
    ctaLink: safeUrl("/offers", 200),
    showAsPopup: z.boolean().default(false),
    // empty = no expiry (this used to default to a fixed 2026-12-31 date)
    validUntil: isoDateOrEmpty,
  }),
  z.object({
    section: z.literal("category"),
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(200).default(""),
    icon: z.string().trim().max(40).default("Car"),
  }),
  z.object({
    section: z.literal("gallery"),
    title: z.string().trim().min(2).max(120),
    category: z.enum(["showroom", "car_spa", "deliveries", "workshop"]).default("showroom"),
    imageUrl: safeUrl("", 300).refine((v) => v.length >= 2, "Image is required"),
    caption: z.string().trim().max(300).default(""),
  }),
]);

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError("Invalid JSON", 400, guard.headers);
  }
  const parsed = createContentSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Validation failed", 400, guard.headers);
  }
  const d = parsed.data;
  const denied = denyUnlessAllowed(guard, d.section);
  if (denied) return denied;

  if (d.section === "banner") {
    const id = await dbInsert(
      `INSERT INTO banners (title, subtitle, highlight_badge, cta_text, cta_link, image_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        sanitizePlainText(d.title),
        sanitizePlainText(d.subtitle),
        sanitizePlainText(d.highlightBadge),
        sanitizePlainText(d.ctaText),
        sanitizePlainText(d.ctaLink),
        d.imageUrl,
      ]
    );
    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "BANNER_CREATED",
      entityType: "banner",
      entityId: id,
      ipAddress: getClientIp(req),
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, id }, { status: 201, headers: guard.headers });
  }

  if (d.section === "offer") {
    if (d.showAsPopup) {
      await dbRun("UPDATE offers SET show_as_popup = 0");
    }
    const id = await dbInsert(
      `INSERT INTO offers (title, subtitle, badge_text, discount_label, image_url, cta_text, cta_link, show_as_popup, is_active, valid_until)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        sanitizePlainText(d.title),
        sanitizePlainText(d.subtitle),
        sanitizePlainText(d.badgeText),
        sanitizePlainText(d.discountLabel),
        d.imageUrl,
        sanitizePlainText(d.ctaText),
        sanitizePlainText(d.ctaLink),
        d.showAsPopup ? 1 : 0,
        sanitizePlainText(d.validUntil),
      ]
    );
    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "OFFER_CREATED",
      entityType: "offer",
      entityId: id,
      ipAddress: getClientIp(req),
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, id }, { status: 201, headers: guard.headers });
  }

  if (d.section === "category") {
    const slug = slugify(d.name);
    if (!slug) {
      return jsonError("Category name must contain letters or numbers", 400, guard.headers);
    }
    if (await dbGet("SELECT 1 FROM categories WHERE slug = ? OR LOWER(name) = LOWER(?)", [slug, d.name])) {
      return jsonError("A category with this name already exists", 409, guard.headers);
    }
    const id = await dbInsert(
      `INSERT INTO categories (name, slug, icon, description, is_active) VALUES (?, ?, ?, ?, 1)`,
      [sanitizePlainText(d.name), slug, sanitizePlainText(d.icon), sanitizePlainText(d.description)]
    );
    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "CATEGORY_CREATED",
      entityType: "category",
      entityId: id,
      ipAddress: getClientIp(req),
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, id }, { status: 201, headers: guard.headers });
  }

  const id = await dbInsert(
    `INSERT INTO gallery_items (title, category, image_url, caption, is_active) VALUES (?, ?, ?, ?, 1)`,
    [sanitizePlainText(d.title), d.category, d.imageUrl, sanitizePlainText(d.caption)]
  );
  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "GALLERY_ITEM_ADDED",
    entityType: "gallery",
    entityId: id,
    ipAddress: getClientIp(req),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, id }, { status: 201, headers: guard.headers });
}

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  let body: {
    section?: string;
    key?: string;
    value?: Record<string, unknown>;
    id?: number;
    isActive?: boolean;
    showAsPopup?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON", 400, guard.headers);
  }

  const denied = denyUnlessAllowed(guard, body.section);
  if (denied) return denied;

  if (body.section === "settings" && body.key && body.value) {
    const allowedKeys = new Set([
      "company_profile",
      "about_us",
      "whatsapp_config",
      "social_links",
    ]);
    if (!allowedKeys.has(body.key)) {
      return jsonError("Unsupported settings key", 400, guard.headers);
    }
    const serialized = JSON.stringify(body.value);
    if (
      typeof body.value !== "object" ||
      Array.isArray(body.value) ||
      serialized.length > 20_000
    ) {
      return jsonError("Settings must be a JSON object under 20 KB", 400, guard.headers);
    }
    await dbRun(
      `INSERT INTO site_settings (key, value_json, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
      [body.key, serialized]
    );

    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "SITE_SETTINGS_UPDATED",
      entityType: "site_settings",
      entityId: body.key,
      ipAddress: getClientIp(req),
    });

    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true }, { headers: guard.headers });
  }

  if (Number.isInteger(body.id) && body.id && body.section) {
    const tableMap: Record<string, string> = {
      banner: "banners",
      offer: "offers",
      category: "categories",
      gallery: "gallery_items",
    };
    const table = tableMap[body.section];
    if (!table) return jsonError("Invalid section", 400, guard.headers);

    if (typeof body.isActive === "boolean") {
      await dbRun(`UPDATE ${table} SET is_active = ? WHERE id = ?`, [
        body.isActive ? 1 : 0,
        body.id,
      ]);
    }
    if (body.section === "offer" && typeof body.showAsPopup === "boolean") {
      if (body.showAsPopup) await dbRun("UPDATE offers SET show_as_popup = 0");
      await dbRun("UPDATE offers SET show_as_popup = ? WHERE id = ?", [
        body.showAsPopup ? 1 : 0,
        body.id,
      ]);
    }

    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "CONTENT_ITEM_UPDATED",
      entityType: body.section,
      entityId: body.id,
      ipAddress: getClientIp(req),
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true }, { headers: guard.headers });
  }

  return jsonError("Invalid update payload", 400, guard.headers);
}

export async function DELETE(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  let body: { section?: string; id?: number };
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON", 400, guard.headers);
  }
  const tableMap: Record<string, string> = {
    banner: "banners",
    offer: "offers",
    category: "categories",
    gallery: "gallery_items",
  };
  const table = body.section ? tableMap[body.section] : undefined;
  if (!table || !Number.isInteger(body.id) || !body.id) {
    return jsonError("Invalid delete request", 400, guard.headers);
  }
  const denied = denyUnlessAllowed(guard, body.section);
  if (denied) return denied;

  const removed = await dbRun(`DELETE FROM ${table} WHERE id = ?`, [body.id]);
  if (removed.changes === 0) return jsonError("Item not found", 404, guard.headers);

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "CONTENT_ITEM_DELETED",
    entityType: body.section || "content",
    entityId: body.id,
    ipAddress: getClientIp(req),
  });

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
