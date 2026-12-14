import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { dbGet, isPostgresEnabled } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const row = await dbGet<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM cars"
  );
  return NextResponse.json(
    {
      status: "ok",
      database: isPostgresEnabled() ? "postgres" : "sqlite",
      inventoryCount: Number(row?.count ?? 0),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
