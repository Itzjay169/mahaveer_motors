import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  hashPassword,
  signSessionToken,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
  isHttpsRequest,
  jsonError,
  parseDeviceName,
  recordAuditLog,
  sanitizePlainText,
} from "@/lib/security";
import { parseValidatedBody } from "@/lib/api-guard";
import { registerSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) {
    return jsonError("Forbidden origin", 403);
  }

  const ip = getClientIp(req);
  const rate = checkRateLimit(`register-ip:${ip}`, 10, 30 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many registration attempts. Retry in ${rate.retryAfterSeconds}s.`, 429);
  }

  const body = await parseValidatedBody(req, registerSchema);
  if ("errorResponse" in body) return body.errorResponse;

  const email = body.data.email.trim().toLowerCase();
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = ?")
    .get(email);
  if (existing) {
    return jsonError("An account with this email already exists", 409);
  }

  const passwordHash = hashPassword(body.data.password);
  const name = sanitizePlainText(body.data.name);
  const phone = sanitizePlainText(body.data.phone);

  // Lock #3 & #6: Always force customer role on public self-registration
  const result = db
    .prepare(
      `INSERT INTO users (name, email, phone, password_hash, role, status, is_verified, consent_dpdp, consent_analytics, consent_timestamp, last_login_at)
       VALUES (?, ?, ?, ?, 'customer', 'active', 0, ?, ?, datetime('now'), datetime('now'))`
    )
    .run(
      name,
      email,
      phone,
      passwordHash,
      body.data.consentDpdp ? 1 : 0,
      body.data.consentAnalytics ? 1 : 0
    );

  const userId = Number(result.lastInsertRowid);
  const jti = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const ua = req.headers.get("user-agent") || "";
  const deviceName = parseDeviceName(ua);

  let token: string;
  try {
    token = await signSessionToken({
      userId,
      email,
      role: "customer",
      jti,
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Authentication configuration error.",
      500
    );
  }

  db.prepare(
    `INSERT INTO sessions (user_id, token_jti, device_name, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, jti, deviceName, ua.slice(0, 240), ip, expiresAt);

  recordAuditLog({
    actorId: userId,
    actorEmail: email,
    actorRole: "customer",
    action: "USER_REGISTERED",
    entityType: "user",
    entityId: userId,
    details: { consentDpdp: true, consentAnalytics: body.data.consentAnalytics },
    ipAddress: ip,
  });

  const res = NextResponse.json(
    {
      user: {
        id: userId,
        name,
        email,
        phone,
        role: "customer",
        isVerified: false,
      },
    },
    { status: 201 }
  );

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });

  return res;
}
