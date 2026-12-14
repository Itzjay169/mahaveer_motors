import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "./db";

// Lock #7: Input hygiene for plain-text fields and the limited-HTML car description.
//
// IMPORTANT: plain-text fields are stored exactly as typed (minus control characters).
// They are NOT HTML-escaped here: React already escapes every value it renders, so
// escaping on the way in only produced visible "&amp;" / "&#x27;" in names, features and
// messages (and compounded on every edit). Never render stored text with
// dangerouslySetInnerHTML - the only field that is, is the description, which goes
// through sanitizeRichHtml() below.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizePlainText(input: string): string {
  return input.replace(CONTROL_CHARS, "").trim();
}

/**
 * Reverses the old HTML-escaping that earlier versions applied before saving, so rows
 * written by those versions read correctly (also unwinds values escaped several times).
 */
export function decodeLegacyEntities(input: string): string {
  let current = input;
  for (let i = 0; i < 6; i++) {
    const next = current
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&#x27;", "'")
      .replaceAll("&amp;", "&");
    if (next === current) break;
    current = next;
  }
  return current;
}

const RICH_TEXT_TAGS = "p|br|strong|b|em|i|u|ul|ol|li|h3|h4|blockquote";
const RICH_TAG_RE = new RegExp(
  `&lt;(\\/?)(${RICH_TEXT_TAGS})(?:\\s+[^&]*?)?\\s*\\/?&gt;`,
  "gi"
);

/**
 * Allow-list sanitiser for the car description (rendered with dangerouslySetInnerHTML).
 * Everything is escaped first, then only a few bare formatting tags are switched back on
 * (attributes are always dropped). Anything else - script, img, svg, iframe, event
 * handlers, javascript: links, malformed tags - stays inert, escaped text.
 */
export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  const escaped = html
    .replace(CONTROL_CHARS, "")
    // escape "&" unless it already starts a well-formed entity (avoids "&amp;amp;")
    .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6});)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped.replace(RICH_TAG_RE, (_match, closing: string, tag: string) => {
    const name = tag.toLowerCase();
    if (name === "br") return closing ? "" : "<br>";
    return closing ? `</${name}>` : `<${name}>`;
  });
}

// Lock #10: Strict Origin/CORS check (no wildcard with credentials)
function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000";
  return raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

export function isHttpsRequest(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto) return proto === "https";
  return req.nextUrl.protocol === "https:";
}

export function isAllowedOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Same-origin SSR / server requests without Origin header
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = req.headers.get("host");
    if (originHost === host || originHost === forwardedHost || originHost === req.nextUrl.host) {
      return true;
    }
  } catch {
    return false;
  }
  return getAllowedOrigins().includes(origin);
}

export function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowed = getAllowedOrigins();
  if (origin && (allowed.includes(origin) || isAllowedOrigin(req))) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Version",
      Vary: "Origin",
    };
  }
  return {};
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim().slice(0, 64);
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 64);
  return "127.0.0.1";
}

// Lock #8: In-memory sliding-window rate limiter for auth & public mutation endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number
): { ok: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const current = rateBuckets.get(bucketKey);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  if (current.count >= limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  current.count += 1;
  return { ok: true, remaining: limit - current.count, retryAfterSeconds: 0 };
}

export function recordAuditLog(params: {
  actorId?: number | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): void {
  try {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, entity_type, entity_id, details_json, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      params.actorId ?? null,
      params.actorEmail ?? "system",
      params.actorRole ?? "system",
      params.action,
      params.entityType,
      String(params.entityId ?? ""),
      JSON.stringify(params.details ?? {}),
      params.ipAddress ?? "127.0.0.1"
    );
  } catch {
    // Audit logging should not crash non-critical reads, though DB errors surface elsewhere
  }
}

export function generateCode(prefix: string): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${rand}`;
}

export function jsonError(message: string, status = 400, extraHeaders?: Record<string, string>) {
  return NextResponse.json({ error: message }, { status, headers: extraHeaders });
}

export function parseDeviceName(ua: string): string {
  if (!ua) return "Unknown Device";
  if (/iPhone|iPad/i.test(ua)) return "iOS Safari / Mobile";
  if (/Android/i.test(ua)) return "Android Mobile";
  if (/Edg/i.test(ua)) return "Windows Edge Desktop";
  if (/Chrome/i.test(ua)) return "Chrome Desktop";
  if (/Firefox/i.test(ua)) return "Firefox Desktop";
  if (/Safari/i.test(ua)) return "Safari Desktop";
  return "Web Browser";
}
