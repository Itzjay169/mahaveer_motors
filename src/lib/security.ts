import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "./db";

// Lock #7: Strict XSS sanitization for plain text & safe limited HTML description
export function sanitizePlainText(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

export function stripDangerousHtml(html: string): string {
  // Strip script/iframe/object/embed/svg event handlers and javascript: URIs
  return html
    .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript\s*:/gi, "");
}

// Lock #10: Strict Origin/CORS check (no wildcard with credentials)
export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000";
  return raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

export function isAllowedOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Same-origin SSR / server requests without Origin header
  const host = req.headers.get("host");
  if (host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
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
