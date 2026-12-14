import { NextRequest, NextResponse } from "next/server";
import { dbAll, dbGet, dbInsert, dbRun } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { hashPassword } from "@/lib/auth";
import { getClientIp, jsonError, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: ["users:read", "users:manage"] });
  if (guard instanceof NextResponse) return guard;

  const q = req.nextUrl.searchParams.get("q")?.trim();
  const users = q
    ? await dbAll(
        `SELECT id, name, email, phone, role, status, is_verified, consent_dpdp, consent_analytics, last_login_at, created_at
         FROM users
         WHERE LOWER(name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?) OR LOWER(phone) LIKE LOWER(?)
         ORDER BY id DESC`,
        [`%${q}%`, `%${q}%`, `%${q}%`]
      )
    : await dbAll(
        `SELECT id, name, email, phone, role, status, is_verified, consent_dpdp, consent_analytics, last_login_at, created_at
         FROM users
         ORDER BY id DESC`
      );

  const roles = await dbAll("SELECT * FROM roles ORDER BY id ASC");

  return NextResponse.json(
    { users, roles },
    { headers: { ...guard.headers, "Cache-Control": "no-store, max-age=0" } }
  );
}

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(8).max(20),
  password: z.string().min(8).max(128),
  role: z.enum([
    "super_admin",
    "inventory_manager",
    "finance_officer",
    "support_agent",
    "vendor_partner",
    "customer",
  ]),
});

export async function POST(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "users:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, createStaffSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const exists = await dbGet("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", [d.email]);
  if (exists) {
    return jsonError("Email already registered", 409, guard.headers);
  }

  const id = await dbInsert(
    `INSERT INTO users (name, email, phone, password_hash, role, status, is_verified, consent_dpdp, consent_timestamp)
     VALUES (?, ?, ?, ?, ?, 'active', 1, 1, datetime('now'))`,
    [
      sanitizePlainText(d.name),
      d.email.toLowerCase(),
      sanitizePlainText(d.phone),
      hashPassword(d.password),
      d.role,
    ]
  );

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "USER_CREATED_BY_ADMIN",
    entityType: "user",
    entityId: id,
    details: { role: d.role, email: d.email },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, id }, { status: 201, headers: guard.headers });
}

const patchUserSchema = z.object({
  type: z.enum(["user", "role"]).default("user"),
  id: z.coerce.number().int().positive(),
  status: z.enum(["active", "suspended", "blocked"]).optional(),
  isVerified: z.boolean().optional(),
  role: z
    .enum([
      "super_admin",
      "inventory_manager",
      "finance_officer",
      "support_agent",
      "vendor_partner",
      "customer",
    ])
    .optional(),
  permissions: z.array(z.string().trim().max(50)).optional(),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: "users:manage" });
  if (guard instanceof NextResponse) return guard;

  const parsed = await parseValidatedBody(req, patchUserSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  if (d.type === "role" && d.permissions) {
    await dbRun("UPDATE roles SET permissions_json = ? WHERE id = ?", [
      JSON.stringify(d.permissions),
      d.id,
    ]);
    await recordAuditLog({
      actorId: guard.user.id,
      actorEmail: guard.user.email,
      actorRole: guard.user.role,
      action: "ROLE_PERMISSIONS_UPDATED",
      entityType: "role",
      entityId: d.id,
      details: { permissions: d.permissions },
      ipAddress: getClientIp(req),
    });
    return NextResponse.json({ ok: true }, { headers: guard.headers });
  }

  if (d.type === "role") {
    // a role edit without a permission list used to fall through and modify a *user* with that id
    return jsonError("Permissions list is required to edit a role", 400, guard.headers);
  }

  if (d.id === guard.user.id && d.status && d.status !== "active") {
    return jsonError("Cannot suspend or block your own active admin account", 400, guard.headers);
  }
  if (d.id === guard.user.id && d.role && d.role !== guard.user.role) {
    return jsonError("You cannot change your own role", 400, guard.headers);
  }

  const target = await dbGet<{ role: string }>("SELECT role FROM users WHERE id = ?", [d.id]);
  if (!target) return jsonError("User not found", 404, guard.headers);

  // The platform must never end up with no active Super Admin (nobody could fix it afterwards)
  const losingSuperAdmin =
    target.role === "super_admin" &&
    ((d.role && d.role !== "super_admin") || (d.status && d.status !== "active"));
  if (losingSuperAdmin) {
    const othersRow = await dbGet<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'super_admin' AND status = 'active' AND id != ?",
      [d.id]
    );
    const others = Number(othersRow?.count ?? 0);
    if (others === 0) {
      return jsonError("At least one active Super Admin must remain", 400, guard.headers);
    }
  }

  await dbRun(
    `UPDATE users SET
      status = COALESCE(?, status),
      is_verified = COALESCE(?, is_verified),
      role = COALESCE(?, role)
     WHERE id = ?`,
    [
      d.status ?? null,
      d.isVerified === undefined ? null : d.isVerified ? 1 : 0,
      d.role ?? null,
      d.id,
    ]
  );

  if (d.status && d.status !== "active") {
    await dbRun("UPDATE sessions SET revoked = 1 WHERE user_id = ?", [d.id]);
  }

  await recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "USER_UPDATED",
    entityType: "user",
    entityId: d.id,
    details: { status: d.status, isVerified: d.isVerified, role: d.role },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true }, { headers: guard.headers });
}
