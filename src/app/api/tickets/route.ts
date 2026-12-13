import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";
import { getSessionFromRequest, hasPermission, isStaffRole } from "@/lib/auth";
import { parseValidatedBody } from "@/lib/api-guard";
import { ticketSchema } from "@/lib/validation";
import { forwardToWebform } from "@/lib/webform";
import {
  checkRateLimit,
  generateCode,
  getClientIp,
  isAllowedOrigin,
  jsonError,
  recordAuditLog,
  sanitizePlainText,
} from "@/lib/security";
import { z } from "zod";

export async function GET(req: NextRequest) {
  ensureSeeded();
  const session = await getSessionFromRequest(req);
  if (!session) return jsonError("Authentication required", 401);

  const db = getDb();
  if (isStaffRole(session.role)) {
    if (!hasPermission(session, "tickets:manage")) {
      return jsonError("Insufficient role permissions", 403);
    }
    const tickets = db
      .prepare("SELECT * FROM tickets ORDER BY updated_at DESC, id DESC")
      .all();
    return NextResponse.json({ tickets });
  }

  // Lock #4: Customers only see their own support tickets
  const ownTickets = db
    .prepare("SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC, id DESC")
    .all(session.id);
  return NextResponse.json({ tickets: ownTickets });
}

export async function POST(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);

  const ip = getClientIp(req);
  const rate = checkRateLimit(`ticket:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.ok) {
    return jsonError(`Too many support requests. Retry in ${rate.retryAfterSeconds}s.`, 429);
  }

  const parsed = await parseValidatedBody(req, ticketSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const session = await getSessionFromRequest(req);
  const ticketCode = generateCode("TKT");
  const customerName = sanitizePlainText(d.customerName);
  const customerPhone = sanitizePlainText(d.customerPhone);
  const customerEmail = sanitizePlainText(d.customerEmail);
  const subject = sanitizePlainText(d.subject);
  const cleanMessage = sanitizePlainText(d.message);

  const initialMessages = [
    {
      sender: customerName,
      role: "customer",
      text: cleanMessage,
      at: new Date().toISOString().slice(0, 16).replace("T", " "),
    },
  ];

  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO tickets (ticket_code, user_id, customer_name, customer_phone, customer_email, subject, channel, priority, status, messages_json)
       VALUES (?, ?, ?, ?, ?, ?, 'web', ?, 'open', ?)`
    )
    .run(
      ticketCode,
      session?.id ?? null,
      customerName,
      customerPhone,
      customerEmail,
      subject,
      d.priority,
      JSON.stringify(initialMessages)
    );

  const webform = await forwardToWebform({
    subject: `Support Ticket ${ticketCode}: ${subject}`,
    name: customerName,
    phone: customerPhone,
    email: customerEmail,
    message: cleanMessage,
    extra: {
      ticket_code: ticketCode,
      priority: d.priority,
    },
  });

  recordAuditLog({
    actorId: session?.id ?? null,
    actorEmail: session?.email || d.customerEmail || "guest",
    actorRole: session?.role || "guest",
    action: "TICKET_CREATED",
    entityType: "ticket",
    entityId: ticketCode,
    details: { webformForwarded: webform.forwarded },
    ipAddress: ip,
  });

  return NextResponse.json(
    { ok: true, id: Number(res.lastInsertRowid), ticketCode },
    { status: 201 }
  );
}

const patchTicketSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  assignedTo: z.string().trim().max(80).optional(),
  replyText: z.string().trim().max(1200).optional(),
});

export async function PATCH(req: NextRequest) {
  ensureSeeded();
  if (!isAllowedOrigin(req)) return jsonError("Forbidden origin", 403);
  const session = await getSessionFromRequest(req);
  if (!session) return jsonError("Authentication required", 401);

  const parsed = await parseValidatedBody(req, patchTicketSchema);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const d = parsed.data;

  const db = getDb();
  const ticket = db
    .prepare("SELECT * FROM tickets WHERE id = ?")
    .get(d.id) as
    | {
        id: number;
        user_id: number | null;
        status: string;
        priority: string;
        assigned_to: string;
        messages_json: string;
      }
    | undefined;

  if (!ticket) return jsonError("Ticket not found", 404);

  const staff = isStaffRole(session.role);
  if (staff && !hasPermission(session, "tickets:manage")) {
    return jsonError("Insufficient role permissions", 403);
  }
  if (!staff && ticket.user_id !== session.id) {
    return jsonError("Forbidden", 403);
  }

  let messages: Array<{ sender: string; role: string; text: string; at: string }> = [];
  try {
    messages = JSON.parse(ticket.messages_json || "[]");
  } catch {
    messages = [];
  }

  if (d.replyText && d.replyText.trim().length > 0) {
    messages.push({
      sender: session.name,
      role: staff ? "staff" : "customer",
      text: sanitizePlainText(d.replyText),
      at: new Date().toISOString().slice(0, 16).replace("T", " "),
    });
  }

  db.prepare(
    `UPDATE tickets SET
      status = ?,
      priority = ?,
      assigned_to = ?,
      messages_json = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    staff && d.status ? d.status : ticket.status,
    staff && d.priority ? d.priority : ticket.priority,
    staff && d.assignedTo ? sanitizePlainText(d.assignedTo) : ticket.assigned_to,
    JSON.stringify(messages),
    ticket.id
  );

  recordAuditLog({
    actorId: session.id,
    actorEmail: session.email,
    actorRole: session.role,
    action: "TICKET_UPDATED",
    entityType: "ticket",
    entityId: ticket.id,
    details: { status: d.status, replied: Boolean(d.replyText) },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
