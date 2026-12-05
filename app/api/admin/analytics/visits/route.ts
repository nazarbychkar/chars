import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { sqlGetPageViewsAnalytics } from "@/lib/sql";

export async function GET(request: NextRequest) {
  const authError = requireAdmin(request);
  if (authError) return authError;

  try {
    const daysParam = Number(request.nextUrl.searchParams.get("days") || 30);
    const data = await sqlGetPageViewsAnalytics(daysParam);
    return NextResponse.json(data);
  } catch (error) {
    console.error("[GET /api/admin/analytics/visits]", error);
    return NextResponse.json(
      { error: "Failed to load visits analytics" },
      { status: 500 }
    );
  }
}
