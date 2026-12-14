import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
  isHttpsRequest,
  jsonError,
  parseDeviceName,
  recordAuditLog,
} from "@/lib/security";
import { parseValidatedBody } from "@/lib/api-guard";
import { loginSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) {
    return jsonError("Forbidden origin", 403);
  }

  const ip = getClientIp(req);
  const ipRate = checkRateLimit(`login-ip:${ip}`, 20, 15 * 60 * 1000);
  if (!ipRate.ok) {
    return jsonError(
      `Too many login attempts. Retry in ${ipRate.retryAfterSeconds}s.`,
      429
    );
  }

  const body = await parseValidatedBody(req, loginSchema);
  if ("errorResponse" in body) return body.errorResponse;

  const email = body.data.email.trim().toLowerCase();
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, name, email, phone, password_hash, role, status, is_verified, failed_login_attempts, locked_until
       FROM users WHERE LOWER(email) = ?`
    )
    .get(email) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string;
        password_hash: string;
        role: string;
        status: string;
        is_verified: number;
        failed_login_attempts: number;
        locked_until: string | null;
      }
    | undefined;

  if (!user) {
    recordAuditLog({
      actorEmail: email,
      actorRole: "anonymous",
      action: "LOGIN_FAILED_UNKNOWN_USER",
      entityType: "auth",
      ipAddress: ip,
    });
    return jsonError("Invalid email or password", 401);
  }

  if (user.status !== "active") {
    return jsonError(`Account is ${user.status}. Please contact showroom support.`, 403);
  }

  const lockedUntilMs = user.locked_until ? new Date(user.locked_until).getTime() : NaN;
  if (lockedUntilMs > Date.now()) {
    return jsonError(
      "Account temporarily locked due to repeated failed attempts. Try again in 15 minutes.",
      429
    );
  }
  // Once a lock has run out the failure counter starts again from zero. Before, the old
  // count (5) was kept, so a single typo after the lock re-locked the account for 15 min.
  const lockHasExpired = lockedUntilMs <= Date.now();

  const passwordValid = verifyPassword(body.data.password, user.password_hash);
  if (!passwordValid) {
    const nextFails = (lockHasExpired ? 0 : user.failed_login_attempts) + 1;
    const lockUntil =
      nextFails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    db.prepare(
      `UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?`
    ).run(nextFails, lockUntil, user.id);

    recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: lockUntil ? "ACCOUNT_LOCKED_BRUTE_FORCE" : "LOGIN_FAILED_BAD_PASSWORD",
      entityType: "auth",
      entityId: user.id,
      ipAddress: ip,
    });

    return jsonError("Invalid email or password", 401);
  }

  const jti = crypto.randomUUID();
  let token: string;
  try {
    token = await signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      jti,
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Authentication configuration error.",
      500
    );
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const ua = req.headers.get("user-agent") || "";
  const deviceName = parseDeviceName(ua);

  db.prepare(
    `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?`
  ).run(user.id);

  db.prepare(
    `INSERT INTO sessions (user_id, token_jti, device_name, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(user.id, jti, deviceName, ua.slice(0, 240), ip, expiresAt);

  recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: "LOGIN_SUCCESS",
    entityType: "session",
    entityId: jti,
    details: { deviceName },
    ipAddress: ip,
  });

  const res = NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isVerified: user.is_verified === 1,
    },
  });

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });

  return res;
}
