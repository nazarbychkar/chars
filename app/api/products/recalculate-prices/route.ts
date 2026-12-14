import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { fetchNbuRates } from "@/lib/nbuRates";
import { runRecalculateProductPrices } from "@/lib/recalculateProductPrices";

export async function GET(request: NextRequest) {
  const authError = requireAdmin(request);
  if (authError) return authError;

  try {
    const rates = await fetchNbuRates();
    return NextResponse.json({ success: true, rates });
  } catch (error) {
    console.error("[GET /api/products/recalculate-prices]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to fetch NBU rates",
        details: String(error),
      },
      { status: 502 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authError = requireAdmin(request);
  if (authError) return authError;

  try {
    const body = await request.json().catch(() => ({}));
    const dryRun = Boolean(body?.dryRun);

    const result = await runRecalculateProductPrices({ dryRun });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("[POST /api/products/recalculate-prices]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Price recalculation failed",
        details: String(error),
      },
      { status: 500 }
    );
  }
}
