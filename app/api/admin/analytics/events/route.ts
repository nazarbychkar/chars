import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { sqlGetAnalyticsEventsJournal } from "@/lib/sql";

export async function GET(request: NextRequest) {
  const authError = requireAdmin(request);
  if (authError) return authError;

  try {
    const sp = request.nextUrl.searchParams;
    const days = Number(sp.get("days") || 30);
    const eventType = sp.get("type");
    const q = sp.get("q");
    const locale = sp.get("locale");
    const productIdRaw = sp.get("product_id");
    const productId =
      productIdRaw && Number.isFinite(Number(productIdRaw))
        ? Number(productIdRaw)
        : null;
    const includePageViews =
      sp.get("include_page_views") === "1" || eventType === "page_view";
    const limit = Number(sp.get("limit") || 50);
    const offset = Number(sp.get("offset") || 0);

    const data = await sqlGetAnalyticsEventsJournal({
      days,
      eventType,
      q,
      locale,
      productId,
      includePageViews,
      limit,
      offset,
    });

    return NextResponse.json(data);
  } catch (error) {
    console.error("[GET /api/admin/analytics/events]", error);
    return NextResponse.json(
      { error: "Failed to load events journal" },
      { status: 500 }
    );
  }
}
