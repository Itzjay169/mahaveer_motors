import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";
import { getClientIp, jsonError, recordAuditLog } from "@/lib/security";

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\n");
}

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const type = req.nextUrl.searchParams.get("type") || "inventory";
  const format = req.nextUrl.searchParams.get("format") || "json";
  const db = getDb();

  let rows: Record<string, unknown>[] = [];
  if (type === "inventory") {
    rows = db
      .prepare(
        `SELECT id, brand, model, variant, manufacturing_year, fuel_type, transmission, km_driven, exterior_color, fixed_price, discounted_price, status, is_featured, registration_number, created_at
         FROM cars ORDER BY id DESC`
      )
      .all() as Record<string, unknown>[];
  } else if (type === "transactions") {
    rows = db
      .prepare(
        `SELECT id, txn_code, customer_name, amount, commission_amount, txn_type, payment_method, status, created_at
         FROM transactions ORDER BY id DESC`
      )
      .all() as Record<string, unknown>[];
  } else if (type === "enquiries") {
    rows = db
      .prepare(
        `SELECT id, customer_name, phone, email, enquiry_type, status, assigned_to, message, created_at
         FROM enquiries ORDER BY id DESC`
      )
      .all() as Record<string, unknown>[];
  } else if (type === "audit") {
    rows = db
      .prepare(
        `SELECT id, actor_email, actor_role, action, entity_type, entity_id, ip_address, created_at
         FROM audit_logs ORDER BY id DESC LIMIT 250`
      )
      .all() as Record<string, unknown>[];
  } else {
    return jsonError("Unknown report type", 400, guard.headers);
  }

  recordAuditLog({
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    actorRole: guard.user.role,
    action: "REPORT_EXPORTED",
    entityType: "report",
    entityId: `${type}:${format}`,
    ipAddress: getClientIp(req),
  });

  if (format === "csv") {
    const csv = toCsv(rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        ...guard.headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mahaveer-${type}-report.csv"`,
      },
    });
  }

  return NextResponse.json({ type, count: rows.length, rows }, { headers: guard.headers });
}
