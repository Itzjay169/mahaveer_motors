import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseValidatedBody, requireAuth } from "@/lib/api-guard";
import { hashPassword } from "@/lib/auth";
import { getClientIp, jsonError, recordAuditLog, sanitizePlainText } from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true, permission: ["users:read", "users:manage"] });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const users = q
    ? db
        .prepare(
          `SELECT id, name, email, phone, role, status, is_verified, consent_dpdp, consent_analytics, last_login_at, created_at
           FROM users
           WHERE name LIKE ? OR email LIKE ? OR phone LIKE ?
           ORDER BY id DESC`
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare(
          `SELECT id, name, email, phone, role, status, is_verified, consent_dpdp, consent_analytics, last_login_at, created_at
           FROM users
           ORDER BY id DESC`
        )
        .all();

  const roles = db.prepare("SELECT * FROM roles ORDER BY id ASC").all();

  return NextResponse.json({ users, roles }, { headers: guard.headers });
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

  const db = getDb();
  const exists = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)")
    .get(d.email);
  if (exists) {
    return jsonError("Email already registered", 409, guard.headers);
  }

  const res = db
    .prepare(
      `INSERT INTO users (name, email, phone, password_hash, role, status, is_verified, consent_dpdp, consent_timestamp)
       VALUES (?, ?, ?, ?, ?, 'active', 1, 1, datetime('now'))`
    )
    .run(
      sanitizePlainText(d.name),
      d.email.toLowerCase(),
      sanitizePlainText(d.phone),
      hashPassword(d.password),
      d.role
    );

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "USER_CREATED_BY_ADMIN",
    entityType: "user",
    entityId: Number(res.lastInsertRowid),
    details: { role: d.role, email: d.email },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) }, { status: 201, headers: guard.headers });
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

  const db = getDb();
  if (d.type === "role" && d.permissions) {
    db.prepare("UPDATE roles SET permissions_json = ? WHERE id = ?").run(
      JSON.stringify(d.permissions),
      d.id
    );
    recordAuditLog({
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

  const target = db.prepare("SELECT role FROM users WHERE id = ?").get(d.id) as
    | { role: string }
    | undefined;
  if (!target) return jsonError("User not found", 404, guard.headers);

  // The platform must never end up with no active Super Admin (nobody could fix it afterwards)
  const losingSuperAdmin =
    target.role === "super_admin" &&
    ((d.role && d.role !== "super_admin") || (d.status && d.status !== "active"));
  if (losingSuperAdmin) {
    const others = (
      db
        .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'super_admin' AND status = 'active' AND id != ?")
        .get(d.id) as { count: number }
    ).count;
    if (others === 0) {
      return jsonError("At least one active Super Admin must remain", 400, guard.headers);
    }
  }

  db.prepare(
    `UPDATE users SET
      status = COALESCE(?, status),
      is_verified = COALESCE(?, is_verified),
      role = COALESCE(?, role)
     WHERE id = ?`
  ).run(
    d.status ?? null,
    d.isVerified === undefined ? null : d.isVerified ? 1 : 0,
    d.role ?? null,
    d.id
  );

  if (d.status && d.status !== "active") {
    db.prepare("UPDATE sessions SET revoked = 1 WHERE user_id = ?").run(d.id);
  }

  recordAuditLog({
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
