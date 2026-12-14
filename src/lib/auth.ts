import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { dbGet, dbRun, isServerlessEphemeralDb } from "./db";

export const SESSION_COOKIE_NAME = "mm_session";

const globalSecretHolder = globalThis as unknown as { __ephemeralJwtSecret?: string };

function getJwtSecretBytes(): Uint8Array {
  const envSecret = process.env.JWT_SECRET;
  if (envSecret && envSecret.length >= 32) {
    return new TextEncoder().encode(envSecret);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable (min 32 chars) must be set in production.");
  }
  if (!globalSecretHolder.__ephemeralJwtSecret) {
    globalSecretHolder.__ephemeralJwtSecret = crypto.randomBytes(48).toString("hex");
  }
  return new TextEncoder().encode(globalSecretHolder.__ephemeralJwtSecret);
}

export interface AuthSessionUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  isVerified: boolean;
  permissions: string[];
  jti: string;
}

export const ADMIN_ROLES = new Set([
  "super_admin",
  "inventory_manager",
  "finance_officer",
  "support_agent",
]);

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 12);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export async function signSessionToken(payload: {
  userId: number;
  email: string;
  role: string;
  jti: string;
}): Promise<string> {
  return new SignJWT({
    sub: String(payload.userId),
    email: payload.email,
    role: payload.role,
    jti: payload.jti,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecretBytes());
}

async function getRolePermissions(roleName: string): Promise<string[]> {
  const row = await dbGet<{ permissions_json?: string }>(
    "SELECT permissions_json FROM roles WHERE name = ?",
    [roleName]
  );
  if (!row?.permissions_json) return [];
  try {
    const parsed = JSON.parse(row.permissions_json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function hasPermission(user: AuthSessionUser | null, perm: string): boolean {
  if (!user) return false;
  if (user.role === "super_admin" || user.permissions.includes("*")) return true;
  return user.permissions.includes(perm);
}

async function resolveToken(token: string | undefined): Promise<AuthSessionUser | null> {
  if (!token) return null;
  try {
    const verified = await jwtVerify(token, getJwtSecretBytes());
    const sub = verified.payload.sub;
    const jti = String(verified.payload.jti ?? "");
    const jwtEmail = String(verified.payload.email ?? "").trim().toLowerCase();
    const jwtRole = String(verified.payload.role ?? "");
    if (!sub || !jti) return null;

    const sessionRow = await dbGet<{
      id: number;
      revoked: number;
      expires_at: string;
      user_id: number;
      name: string;
      email: string;
      phone: string;
      role: string;
      status: string;
      is_verified: number;
    }>(
      `SELECT s.id, s.revoked, s.expires_at, u.id AS user_id, u.name, u.email, u.phone, u.role, u.status, u.is_verified
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_jti = ? AND u.id = ?`,
      [jti, Number(sub)]
    );

    if (!sessionRow) {
      if (!isServerlessEphemeralDb() || !jwtEmail || !jwtRole) return null;
      const userRow = await dbGet<{
        id: number;
        name: string;
        email: string;
        phone: string;
        role: string;
        status: string;
        is_verified: number;
      }>(
        `SELECT id, name, email, phone, role, status, is_verified
         FROM users
         WHERE LOWER(email) = ? AND role = ?`,
        [jwtEmail, jwtRole]
      );
      if (!userRow || userRow.status !== "active") return null;
      return {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        phone: userRow.phone,
        role: userRow.role,
        status: userRow.status,
        isVerified: userRow.is_verified === 1,
        permissions: await getRolePermissions(userRow.role),
        jti,
      };
    }

    if (sessionRow.revoked === 1) return null;
    if (new Date(sessionRow.expires_at).getTime() <= Date.now()) return null;
    if (sessionRow.status !== "active") return null;

    await dbRun("UPDATE sessions SET last_active_at = datetime('now') WHERE id = ?", [
      sessionRow.id,
    ]);

    return {
      id: sessionRow.user_id,
      name: sessionRow.name,
      email: sessionRow.email,
      phone: sessionRow.phone,
      role: sessionRow.role,
      status: sessionRow.status,
      isVerified: sessionRow.is_verified === 1,
      permissions: await getRolePermissions(sessionRow.role),
      jti,
    };
  } catch {
    return null;
  }
}

export async function getSessionFromRequest(
  req: NextRequest
): Promise<AuthSessionUser | null> {
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return resolveToken(cookieToken);
}

export async function getServerSession(): Promise<AuthSessionUser | null> {
  const store = await cookies();
  const cookieToken = store.get(SESSION_COOKIE_NAME)?.value;
  return resolveToken(cookieToken);
}

export function isStaffRole(role: string): boolean {
  return ADMIN_ROLES.has(role);
}
