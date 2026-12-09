import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { getDb } from "@/lib/db";

export async function GET() {
  ensureSeeded();
  const db = getDb();
  const count = (
    db.prepare("SELECT COUNT(*) AS count FROM cars").get() as { count: number }
  ).count;
  return NextResponse.json({ status: "ok", inventoryCount: count });
}
