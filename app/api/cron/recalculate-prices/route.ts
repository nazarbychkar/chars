import { NextRequest, NextResponse } from "next/server";
import { runRecalculateProductPrices } from "@/lib/recalculateProductPrices";

/**
 * Daily / scheduled recalculation of EUR & USD prices from UAH via NBU rates.
 * Protect with CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 *   or ?secret=<CRON_SECRET>
 */
function authorize(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization") || "";
  if (header === `Bearer ${secret}`) return true;

  const q = request.nextUrl.searchParams.get("secret");
  return q === secret;
}

export async function GET(request: NextRequest) {
  if (!authorize(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runRecalculateProductPrices({ dryRun: false });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("[GET /api/cron/recalculate-prices]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Cron recalculation failed",
        details: String(error),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
