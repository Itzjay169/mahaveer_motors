import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  getSessionFromRequest,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
  jsonError,
  recordAuditLog,
  sanitizePlainText,
} from "@/lib/security";
import { z } from "zod";
import { parseValidatedBody } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  ensureSeeded();
  const user = await getSessionFromRequest(req);
  if (!user) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({ user });
}

export async function DELETE(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);
  const user = await getSessionFromRequest(req);
  if (user) {
    const db = getDb();
    db.prepare("UPDATE sessions SET revoked = 1 WHERE token_jti = ?").run(user.jti);
    recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "LOGOUT",
      entityType: "session",
      entityId: user.jti,
      ipAddress: getClientIp(req),
    });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}

const changePassSchema = z.object({
  currentPassword: z.string().min(6).max(128),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional(),
});

export async function PATCH(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);
  const user = await getSessionFromRequest(req);
  if (!user) return jsonError("Authentication required", 401);

  // The current password is checked here, so guess attempts need a limit like login has
  const rate = checkRateLimit(`pwchange:${user.id}`, 8, 15 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many attempts. Retry in ${rate.retryAfterSeconds}s.`, 429);
  }

  const parsed = await parseValidatedBody(req, changePassSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;

  const db = getDb();
  const row = db
    .prepare("SELECT password_hash FROM users WHERE id = ?")
    .get(user.id) as { password_hash: string } | undefined;

  if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    return jsonError("Current password is incorrect", 400);
  }

  db.prepare(
    `UPDATE users SET password_hash = ?, name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE id = ?`
  ).run(
    hashPassword(parsed.data.newPassword),
    parsed.data.name ? sanitizePlainText(parsed.data.name) : null,
    parsed.data.phone ? sanitizePlainText(parsed.data.phone) : null,
    user.id
  );

  // A password change signs every *other* device out (if the old password was stolen, the
  // thief's session must not survive the change). The current session stays signed in.
  db.prepare("UPDATE sessions SET revoked = 1 WHERE user_id = ? AND token_jti != ?").run(
    user.id,
    user.jti
  );

  recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: "PASSWORD_AND_PROFILE_UPDATED",
    entityType: "user",
    entityId: user.id,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, message: "Profile & password updated securely." });
}
