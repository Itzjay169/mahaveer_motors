import { NextResponse } from "next/server";
import { getPublicSiteContent } from "@/lib/server-content";

export const dynamic = "force-dynamic";

// Same data the storefront pages render with (expired offers/coupons already filtered out).
export async function GET() {
  return NextResponse.json(getPublicSiteContent());
}
