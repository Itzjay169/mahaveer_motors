import { NextRequest, NextResponse } from "next/server";
import { dbAll, dbGet } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";

// SUM()/COUNT() over zero rows is NULL or bigint strings in Postgres; coerce cleanly to number.
function nullToZero(row: Record<string, number | string | null> | undefined): Record<string, number> {
  if (!row) return {};
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value ?? 0)]));
}

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const nowIso = new Date().toISOString();

  const [
    carStatsRow,
    userCountRow,
    activeSessionsRow,
    bookingStatsRow,
    ticketStatsRow,
    txnStatsRow,
    moderationPendingRow,
    recentCars,
    recentEnquiries,
    categoryBreakdownRaw,
  ] = await Promise.all([
    dbGet<Record<string, number | string | null>>(
      `SELECT
        COUNT(*) AS "totalCars",
        SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS "availableCars",
        SUM(CASE WHEN is_featured = 1 AND status = 'published' THEN 1 ELSE 0 END) AS "featuredCars",
        SUM(CASE WHEN discounted_price IS NOT NULL AND discounted_price > 0 AND discounted_price < fixed_price AND status = 'published' THEN 1 ELSE 0 END) AS "activeOfferCars",
        SUM(CASE WHEN status = 'sold' THEN 1 ELSE 0 END) AS "soldCars",
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS "draftCars"
       FROM cars`
    ),
    dbGet<{ count: number | string }>("SELECT COUNT(*) AS count FROM users"),
    dbGet<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM sessions WHERE revoked = 0 AND expires_at > ?",
      [nowIso]
    ),
    dbGet<Record<string, number | string | null>>(
      `SELECT
        COUNT(*) AS "totalBookings",
        SUM(CASE WHEN status IN ('pending','confirmed','inspection') THEN 1 ELSE 0 END) AS "openBookings",
        SUM(CASE WHEN status = 'disputed' THEN 1 ELSE 0 END) AS "disputedBookings"
       FROM bookings`
    ),
    dbGet<Record<string, number | string | null>>(
      `SELECT
        COUNT(*) AS "totalTickets",
        SUM(CASE WHEN status IN ('open','in_progress') THEN 1 ELSE 0 END) AS "openTickets"
       FROM tickets`
    ),
    dbGet<Record<string, number | string | null>>(
      `SELECT
        COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) AS "totalVolume",
        COALESCE(SUM(CASE WHEN status = 'completed' THEN commission_amount ELSE 0 END), 0) AS "totalCommission",
        COALESCE(SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END), 0) AS "refundedAmount"
       FROM transactions`
    ),
    dbGet<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM reviews WHERE moderation_status IN ('pending','flagged')"
    ),
    dbAll(
      `SELECT id, slug, brand, model, variant, manufacturing_year, fixed_price, discounted_price, status, is_featured, views_count, created_at
       FROM cars ORDER BY created_at DESC, id DESC LIMIT 6`
    ),
    dbAll(
      `SELECT e.id, e.customer_name, e.phone, e.enquiry_type, e.status, e.message, e.created_at, c.brand, c.model
       FROM enquiries e
       LEFT JOIN cars c ON c.id = e.car_id
       ORDER BY e.created_at DESC, e.id DESC LIMIT 6`
    ),
    dbAll<{ label: string; count: number | string }>(
      `SELECT COALESCE(cat.name, c.body_type) AS label, COUNT(*) AS count
       FROM cars c
       LEFT JOIN categories cat ON cat.id = c.category_id
       GROUP BY COALESCE(cat.name, c.body_type)`
    ),
  ]);

  const carStats = nullToZero(carStatsRow);
  const userCount = Number(userCountRow?.count ?? 0);
  const activeSessions = Number(activeSessionsRow?.count ?? 0);
  const bookingStats = nullToZero(bookingStatsRow);
  const ticketStats = nullToZero(ticketStatsRow);
  const txnStats = nullToZero(txnStatsRow);
  const moderationPending = Number(moderationPendingRow?.count ?? 0);
  const categoryBreakdown = categoryBreakdownRaw.map((row) => ({
    label: row.label,
    count: Number(row.count ?? 0),
  }));

  return NextResponse.json(
    {
      kpis: {
        ...carStats,
        totalUsers: userCount,
        activeSessions,
        ...bookingStats,
        ...ticketStats,
        ...txnStats,
        moderationPending,
      },
      recentCars,
      recentEnquiries,
      categoryBreakdown,
    },
    { headers: { ...guard.headers, "Cache-Control": "no-store, max-age=0" } }
  );
}
