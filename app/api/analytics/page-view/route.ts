import { NextRequest, NextResponse } from "next/server";
import { sqlInsertPageView } from "@/lib/sql";

const BOT_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|preview|wget|curl|python-requests|headless/i;

function normalizePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const path = raw.trim().slice(0, 500);
  if (!path.startsWith("/")) return null;
  if (path.startsWith("/admin") || path.startsWith("/api")) return null;
  return path;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const path = normalizePath(body.path);
    if (!path) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const userAgent =
      typeof body.user_agent === "string"
        ? body.user_agent.slice(0, 400)
        : req.headers.get("user-agent")?.slice(0, 400) || null;

    if (userAgent && BOT_RE.test(userAgent)) {
      return NextResponse.json({ ok: true, skipped: "bot" });
    }

    const locale =
      typeof body.locale === "string" ? body.locale.slice(0, 8) : null;
    const referrer =
      typeof body.referrer === "string" ? body.referrer.slice(0, 500) : null;

    await sqlInsertPageView({
      path,
      locale,
      referrer,
      user_agent: userAgent,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/analytics/page-view]", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
