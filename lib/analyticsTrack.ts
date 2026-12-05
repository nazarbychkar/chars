"use client";

export type AnalyticsEventType =
  | "product_view"
  | "add_to_cart"
  | "remove_from_cart"
  | "wishlist_add"
  | "wishlist_remove"
  | "initiate_checkout";

type TrackPayload = {
  event_type: AnalyticsEventType;
  product_id?: number | null;
  product_name?: string | null;
  quantity?: number | null;
  value?: number | null;
  currency?: string | null;
  path?: string | null;
  locale?: string | null;
  meta?: Record<string, unknown> | null;
};

function getSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const key = "chars_analytics_sid";
    let sid = sessionStorage.getItem(key);
    if (!sid) {
      sid =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, sid);
    }
    return sid;
  } catch {
    return null;
  }
}

export function trackAnalyticsEvent(payload: TrackPayload): void {
  if (typeof window === "undefined") return;

  const body = JSON.stringify({
    ...payload,
    path:
      payload.path ||
      `${window.location.pathname}${window.location.search || ""}`,
    session_id: getSessionId(),
    referrer: document.referrer || null,
    user_agent: navigator.userAgent || null,
  });

  try {
    if ("sendBeacon" in navigator) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/analytics/event", blob);
      return;
    }
  } catch {
    // fall through
  }

  void fetch("/api/analytics/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
