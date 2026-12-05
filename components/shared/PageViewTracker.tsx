"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getLocaleFromPath } from "@/lib/i18n/config";

export default function PageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastKey = useRef<string>("");

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;

    const search = searchParams?.toString();
    const fullPath = search ? `${pathname}?${search}` : pathname;
    if (fullPath === lastKey.current) return;
    lastKey.current = fullPath;

    const locale = getLocaleFromPath(pathname);
    const payload = {
      path: fullPath,
      locale,
      referrer: typeof document !== "undefined" ? document.referrer || null : null,
      user_agent:
        typeof navigator !== "undefined" ? navigator.userAgent || null : null,
    };

    const body = JSON.stringify(payload);
    try {
      if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
        const blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon("/api/analytics/page-view", blob);
        return;
      }
    } catch {
      // fall through to fetch
    }

    void fetch("/api/analytics/page-view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }, [pathname, searchParams]);

  return null;
}
