"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AnalyticsHeader,
  AnalyticsNav,
  EVENT_TYPE_FILTERS,
  PeriodButtons,
  Panel,
  StatCard,
  eventTypeBadgeClass,
  eventTypeLabel,
  formatDateTime,
  formatMoney,
} from "@/components/admin/analytics/shared";

type JournalEvent = {
  id: number;
  source: string;
  event_type: string;
  product_id: number | null;
  product_name: string | null;
  quantity: number | null;
  value: number | null;
  currency: string | null;
  path: string | null;
  locale: string | null;
  session_id: string | null;
  referrer: string | null;
  user_agent: string | null;
  meta: Record<string, unknown> | null;
  created_at: string;
};

type JournalData = {
  days: number;
  limit: number;
  offset: number;
  total: number;
  has_more: boolean;
  summary: { event_type: string; count: number }[];
  locales: string[];
  events: JournalEvent[];
};

function shortUa(ua: string | null): string {
  if (!ua) return "—";
  if (/edg\//i.test(ua)) return "Edge";
  if (/chrome|crios/i.test(ua) && !/edg\//i.test(ua)) return "Chrome";
  if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) return "Safari";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  return ua.slice(0, 36);
}

function metaPreview(meta: Record<string, unknown> | null): string {
  if (!meta) return "";
  const bits: string[] = [];
  if (meta.size) bits.push(`розмір: ${String(meta.size)}`);
  if (meta.color) bits.push(`колір: ${String(meta.color)}`);
  if (Array.isArray(meta.content_ids)) {
    bits.push(`товарів: ${meta.content_ids.length}`);
  }
  return bits.join(" · ");
}

export default function EventsJournal() {
  const [days, setDays] = useState(30);
  const [eventType, setEventType] = useState("all");
  const [locale, setLocale] = useState("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [includePageViews, setIncludePageViews] = useState(false);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<JournalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const limit = 50;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setOffset(0);
  }, [days, eventType, locale, debouncedQuery, includePageViews]);

  const buildUrl = useCallback(
    (nextOffset: number) => {
      const sp = new URLSearchParams();
      sp.set("days", String(days));
      sp.set("limit", String(limit));
      sp.set("offset", String(nextOffset));
      if (eventType !== "all") sp.set("type", eventType);
      if (locale !== "all") sp.set("locale", locale);
      if (debouncedQuery) sp.set("q", debouncedQuery);
      if (includePageViews || eventType === "page_view") {
        sp.set("include_page_views", "1");
      }
      return `/api/admin/analytics/events?${sp.toString()}`;
    },
    [days, eventType, locale, debouncedQuery, includePageViews]
  );

  const load = useCallback(
    async (opts?: { append?: boolean; silent?: boolean }) => {
      const append = Boolean(opts?.append);
      const nextOffset = append ? offset : 0;
      if (append) setLoadingMore(true);
      else if (!opts?.silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(buildUrl(nextOffset));
        if (!res.ok) throw new Error("fetch failed");
        const json = (await res.json()) as JournalData;
        setData((prev) => {
          if (append && prev) {
            return {
              ...json,
              events: [...prev.events, ...json.events],
              offset: nextOffset,
            };
          }
          return { ...json, offset: nextOffset };
        });
        if (!append) setOffset(0);
      } catch {
        setError("Не вдалося завантажити журнал подій");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [buildUrl, offset]
  );

  useEffect(() => {
    void load();
    // intentionally reload when filters change (offset reset handled above)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, eventType, locale, debouncedQuery, includePageViews]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      void load({ silent: true });
    }, 15000);
    return () => clearInterval(id);
  }, [autoRefresh, load]);

  const summaryMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of data?.summary ?? []) map.set(row.event_type, row.count);
    return map;
  }, [data]);

  const totalEvents = useMemo(() => {
    let sum = 0;
    for (const [, count] of summaryMap) sum += count;
    return sum;
  }, [summaryMap]);

  const loadMore = async () => {
    if (!data?.has_more || loadingMore) return;
    const next = (data.offset || 0) + limit;
    setOffset(next);
    setLoadingMore(true);
    setError(null);
    try {
      const res = await fetch(buildUrl(next));
      if (!res.ok) throw new Error("fetch failed");
      const json = (await res.json()) as JournalData;
      setData((prev) =>
        prev
          ? {
              ...json,
              events: [...prev.events, ...json.events],
              offset: next,
            }
          : { ...json, offset: next }
      );
    } catch {
      setError("Не вдалося підвантажити ще події");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-5">
      <AnalyticsNav />

      <AnalyticsHeader
        title="Журнал подій"
        subtitle="Live-стрічка дій: перегляди товарів, кошик, обране, checkout і сторінки"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PeriodButtons
              days={days}
              onChange={setDays}
              onRefresh={() => void load()}
              refreshing={loading}
            />
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 dark:border-white/15 dark:text-gray-300">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-gray-300"
              />
              Авто 15с
            </label>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Усього подій"
          value={totalEvents.toLocaleString("uk-UA")}
          hint={`за ${days} дн.`}
          onClick={() => setEventType("all")}
          active={eventType === "all"}
        />
        <StatCard
          label="В кошик"
          value={(summaryMap.get("add_to_cart") || 0).toLocaleString("uk-UA")}
          tone="text-emerald-600 dark:text-emerald-400"
          onClick={() => setEventType("add_to_cart")}
          active={eventType === "add_to_cart"}
        />
        <StatCard
          label="Обране"
          value={(summaryMap.get("wishlist_add") || 0).toLocaleString("uk-UA")}
          tone="text-pink-600 dark:text-pink-400"
          onClick={() => setEventType("wishlist_add")}
          active={eventType === "wishlist_add"}
        />
        <StatCard
          label="Перегляди товарів"
          value={(summaryMap.get("product_view") || 0).toLocaleString("uk-UA")}
          tone="text-sky-600 dark:text-sky-400"
          onClick={() => setEventType("product_view")}
          active={eventType === "product_view"}
        />
      </div>

      <Panel
        title="Фільтри"
        action={
          <button
            type="button"
            onClick={() => {
              setEventType("all");
              setLocale("all");
              setQuery("");
              setIncludePageViews(false);
            }}
            className="text-xs text-brand-500 hover:underline"
          >
            Скинути
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Пошук: товар, шлях, session, referrer…"
            className="min-w-[220px] flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 dark:border-white/10 dark:bg-transparent"
          />
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-transparent"
          >
            {EVENT_TYPE_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            value={locale}
            onChange={(e) => setLocale(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-transparent"
          >
            <option value="all">Усі мови</option>
            {(data?.locales ?? []).map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 dark:border-white/15 dark:text-gray-300">
            <input
              type="checkbox"
              checked={includePageViews || eventType === "page_view"}
              onChange={(e) => setIncludePageViews(e.target.checked)}
              disabled={eventType === "page_view"}
              className="rounded border-gray-300"
            />
            + сторінки
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {EVENT_TYPE_FILTERS.filter((f) => f.value !== "all").map((f) => {
            const count = summaryMap.get(f.value) || 0;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setEventType(f.value)}
                className={`rounded-full px-2.5 py-1 text-xs transition ${
                  eventType === f.value
                    ? eventTypeBadgeClass(f.value) + " ring-1 ring-black/10"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-300"
                }`}
              >
                {f.label}
                <span className="ml-1 tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel
        title={`Стрічка · ${data?.events.length ?? 0} з ${data?.total ?? 0}`}
        bodyClassName="p-0"
        action={
          <Link
            href="/admin/analytics/visits"
            className="text-xs text-brand-500 hover:underline"
          >
            До дашборду
          </Link>
        }
      >
        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-lg bg-gray-100 dark:bg-white/5"
              />
            ))}
          </div>
        ) : !data?.events.length ? (
          <p className="px-4 py-10 text-center text-sm text-gray-500">
            Подій за фільтром немає. Відкрийте товар на сайті або додайте в
            кошик / обране — події зʼявляться тут.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[1100px] w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                    <th className="px-4 py-2.5">Час</th>
                    <th className="px-4 py-2.5">Подія</th>
                    <th className="px-4 py-2.5">Товар / шлях</th>
                    <th className="px-4 py-2.5">Деталі</th>
                    <th className="px-4 py-2.5">Мова</th>
                    <th className="px-4 py-2.5">Сесія</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((row) => {
                    const rowKey = `${row.source}-${row.id}`;
                    const open = expandedId === rowKey;
                    return (
                      <React.Fragment key={rowKey}>
                        <tr className="border-b border-gray-50 hover:bg-gray-50/70 dark:border-white/[0.03] dark:hover:bg-white/[0.02]">
                          <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                            {formatDateTime(String(row.created_at))}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${eventTypeBadgeClass(
                                row.event_type
                              )}`}
                            >
                              {eventTypeLabel(row.event_type)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            {row.product_name ? (
                              <div>
                                <div className="font-medium text-gray-800 dark:text-white/90">
                                  {row.product_name}
                                </div>
                                <div className="text-xs text-gray-400">
                                  #{row.product_id}
                                  {row.path ? ` · ${row.path}` : ""}
                                </div>
                              </div>
                            ) : (
                              <div
                                className="max-w-[280px] truncate font-mono text-xs text-gray-600 dark:text-gray-300"
                                title={row.path || undefined}
                              >
                                {row.path || "—"}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                            {row.quantity != null ? (
                              <div className="tabular-nums">
                                ×{row.quantity}
                              </div>
                            ) : null}
                            {row.value != null ? (
                              <div className="text-xs tabular-nums text-gray-400">
                                {formatMoney(row.value, row.currency)}
                              </div>
                            ) : null}
                            {metaPreview(row.meta) ? (
                              <div className="text-xs text-gray-400">
                                {metaPreview(row.meta)}
                              </div>
                            ) : null}
                            {!row.quantity &&
                            row.value == null &&
                            !metaPreview(row.meta)
                              ? "—"
                              : null}
                          </td>
                          <td className="px-4 py-2.5 uppercase text-gray-500">
                            {row.locale || "—"}
                          </td>
                          <td
                            className="max-w-[120px] truncate px-4 py-2.5 font-mono text-[11px] text-gray-400"
                            title={row.session_id || undefined}
                          >
                            {row.session_id
                              ? row.session_id.slice(0, 8)
                              : "—"}
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(open ? null : rowKey)
                              }
                              className="text-xs text-brand-500 hover:underline"
                            >
                              {open ? "Сховати" : "Деталі"}
                            </button>
                          </td>
                        </tr>
                        {open ? (
                          <tr className="border-b border-gray-50 bg-gray-50/50 dark:border-white/[0.03] dark:bg-white/[0.02]">
                            <td colSpan={7} className="px-4 py-3">
                              <div className="grid gap-3 text-xs text-gray-600 dark:text-gray-300 sm:grid-cols-2 lg:grid-cols-3">
                                <div>
                                  <p className="mb-1 font-medium text-gray-800 dark:text-white/90">
                                    Referrer
                                  </p>
                                  <p className="break-all">
                                    {row.referrer || "—"}
                                  </p>
                                </div>
                                <div>
                                  <p className="mb-1 font-medium text-gray-800 dark:text-white/90">
                                    User-Agent
                                  </p>
                                  <p title={row.user_agent || undefined}>
                                    {shortUa(row.user_agent)}
                                  </p>
                                  <p className="mt-1 break-all text-gray-400">
                                    {row.user_agent || "—"}
                                  </p>
                                </div>
                                <div>
                                  <p className="mb-1 font-medium text-gray-800 dark:text-white/90">
                                    Meta / шлях
                                  </p>
                                  <p className="break-all font-mono">
                                    {row.path || "—"}
                                  </p>
                                  <pre className="mt-1 overflow-x-auto rounded-lg bg-white p-2 text-[11px] dark:bg-black/20">
                                    {row.meta
                                      ? JSON.stringify(row.meta, null, 2)
                                      : "—"}
                                  </pre>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 dark:border-white/[0.05]">
              <p className="text-xs text-gray-400">
                Показано {data.events.length} з {data.total}
              </p>
              {data.has_more ? (
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm text-white hover:bg-brand-600 disabled:opacity-60"
                >
                  {loadingMore ? "Завантаження…" : "Показати ще"}
                </button>
              ) : (
                <span className="text-xs text-gray-400">Усі події завантажено</span>
              )}
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
