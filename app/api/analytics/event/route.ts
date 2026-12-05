import { NextRequest, NextResponse } from "next/server";
import { sqlInsertAnalyticsEvent } from "@/lib/sql";

const BOT_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|preview|wget|curl|python-requests|headless/i;

const ALLOWED_EVENTS = new Set([
  "product_view",
  "add_to_cart",
  "remove_from_cart",
  "wishlist_add",
  "wishlist_remove",
  "initiate_checkout",
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const eventType =
      typeof body.event_type === "string" ? body.event_type.trim() : "";
    if (!ALLOWED_EVENTS.has(eventType)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const userAgent =
      typeof body.user_agent === "string"
        ? body.user_agent.slice(0, 400)
        : req.headers.get("user-agent")?.slice(0, 400) || null;

    if (userAgent && BOT_RE.test(userAgent)) {
      return NextResponse.json({ ok: true, skipped: "bot" });
    }

    const productIdRaw = body.product_id;
    const productId =
      productIdRaw == null || productIdRaw === ""
        ? null
        : Number.isFinite(Number(productIdRaw))
          ? Math.floor(Number(productIdRaw))
          : null;

    await sqlInsertAnalyticsEvent({
      event_type: eventType,
      product_id: productId,
      product_name:
        typeof body.product_name === "string"
          ? body.product_name.slice(0, 300)
          : null,
      quantity:
        body.quantity == null || body.quantity === ""
          ? null
          : Math.max(0, Math.floor(Number(body.quantity)) || 0),
      value:
        body.value == null || body.value === ""
          ? null
          : Number.isFinite(Number(body.value))
            ? Number(body.value)
            : null,
      currency:
        typeof body.currency === "string"
          ? body.currency.slice(0, 8).toUpperCase()
          : null,
      path:
        typeof body.path === "string" ? body.path.slice(0, 500) : null,
      locale:
        typeof body.locale === "string" ? body.locale.slice(0, 8) : null,
      session_id:
        typeof body.session_id === "string"
          ? body.session_id.slice(0, 80)
          : null,
      referrer:
        typeof body.referrer === "string"
          ? body.referrer.slice(0, 500)
          : null,
      user_agent: userAgent,
      meta:
        body.meta && typeof body.meta === "object" && !Array.isArray(body.meta)
          ? body.meta
          : null,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/analytics/event]", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
