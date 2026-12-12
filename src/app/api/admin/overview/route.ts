import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/api-guard";

// SUM() over zero rows is NULL; the dashboard should show 0, not "null"
function nullToZero(row: Record<string, number | null>): Record<string, number> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value ?? 0]));
}

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req, { staffOnly: true });
  if (guard instanceof NextResponse) return guard;

  const db = getDb();

  const carStats = nullToZero(db
    .prepare(
      `SELECT
        COUNT(*) AS totalCars,
        SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS availableCars,
        SUM(CASE WHEN is_featured = 1 AND status = 'published' THEN 1 ELSE 0 END) AS featuredCars,
        SUM(CASE WHEN discounted_price IS NOT NULL AND discounted_price > 0 AND discounted_price < fixed_price AND status = 'published' THEN 1 ELSE 0 END) AS activeOfferCars,
        SUM(CASE WHEN status = 'sold' THEN 1 ELSE 0 END) AS soldCars,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draftCars
       FROM cars`
    )
    .get() as Record<string, number | null>);

  const userCount = (
    db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number }
  ).count;

  const activeSessions = (
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM sessions WHERE revoked = 0 AND datetime(expires_at) > datetime('now')"
      )
      .get() as { count: number }
  ).count;

  const bookingStats = nullToZero(db
    .prepare(
      `SELECT
        COUNT(*) AS totalBookings,
        SUM(CASE WHEN status IN ('pending','confirmed','inspection') THEN 1 ELSE 0 END) AS openBookings,
        SUM(CASE WHEN status = 'disputed' THEN 1 ELSE 0 END) AS disputedBookings
       FROM bookings`
    )
    .get() as Record<string, number | null>);

  const ticketStats = nullToZero(db
    .prepare(
      `SELECT
        COUNT(*) AS totalTickets,
        SUM(CASE WHEN status IN ('open','in_progress') THEN 1 ELSE 0 END) AS openTickets
       FROM tickets`
    )
    .get() as Record<string, number | null>);

  const txnStats = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) AS totalVolume,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN commission_amount ELSE 0 END), 0) AS totalCommission,
        COALESCE(SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END), 0) AS refundedAmount
       FROM transactions`
    )
    .get() as Record<string, number>;

  const moderationPending = (
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM reviews WHERE moderation_status IN ('pending','flagged')"
      )
      .get() as { count: number }
  ).count;

  const recentCars = db
    .prepare(
      `SELECT id, slug, brand, model, variant, manufacturing_year, fixed_price, discounted_price, status, is_featured, views_count, created_at
       FROM cars ORDER BY created_at DESC, id DESC LIMIT 6`
    )
    .all();

  const recentEnquiries = db
    .prepare(
      `SELECT e.id, e.customer_name, e.phone, e.enquiry_type, e.status, e.message, e.created_at, c.brand, c.model
       FROM enquiries e
       LEFT JOIN cars c ON c.id = e.car_id
       ORDER BY e.created_at DESC, e.id DESC LIMIT 6`
    )
    .all();

  const categoryBreakdown = db
    .prepare(
      `SELECT COALESCE(cat.name, c.body_type) AS label, COUNT(*) AS count
       FROM cars c
       LEFT JOIN categories cat ON cat.id = c.category_id
       GROUP BY COALESCE(cat.name, c.body_type)`
    )
    .all();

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
    { headers: guard.headers }
  );
}
