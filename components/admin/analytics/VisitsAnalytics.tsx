"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { ApexOptions } from "apexcharts";
import {
  AnalyticsHeader,
  AnalyticsNav,
  PeriodButtons,
  Panel,
  StatCard,
  changeLabel,
  changeTone,
  eventTypeLabel,
  formatDateTime,
  formatDayLabel,
  pct,
} from "@/components/admin/analytics/shared";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

type CompareMetric = {
  current: number;
  previous: number;
  change_pct: number | null;
};

type VisitsData = {
  days: number;
  totals: {
    total: number;
    today: number;
    yesterday: number;
    last_7_days: number;
    unique_paths: number;
    product_views: number;
    catalog_views: number;
    checkout_views: number;
    with_referrer: number;
    avg_per_day: number;
    today_vs_yesterday: number | null;
  };
  comparison: {
    previous_days: number;
    views: CompareMetric;
    product_view: CompareMetric;
    add_to_cart: CompareMetric;
    wishlist_add: CompareMetric;
    initiate_checkout: CompareMetric;
  };
  engagement: {
    product_view: number;
    add_to_cart: number;
    remove_from_cart: number;
    wishlist_add: number;
    wishlist_remove: number;
    initiate_checkout: number;
  };
  eventsDaily: {
    day: string;
    product_views: number;
    add_to_cart: number;
    wishlist_add: number;
    initiate_checkout: number;
  }[];
  popularProducts: {
    product_id: number;
    product_name: string;
    views: number;
    add_to_cart: number;
    wishlist_add: number;
    remove_from_cart: number;
    quantity_sold: number;
    score: number;
  }[];
  recentProductViews: {
    id: number;
    product_id: number;
    product_name: string;
    locale: string | null;
    path: string | null;
    created_at: string;
  }[];
  recentCartEvents: {
    id: number;
    event_type: string;
    product_id: number | null;
    product_name: string;
    quantity: number | null;
    value: number | null;
    currency: string | null;
    locale: string | null;
    created_at: string;
  }[];
  topPages: { path: string; views: number }[];
  daily: { day: string; views: number }[];
  hourly: { hour: number; views: number }[];
  byLocale: { locale: string; views: number }[];
  topReferrers: { source: string; views: number }[];
  devices: { device: string; views: number }[];
  recent: {
    id: number;
    path: string;
    locale: string | null;
    referrer: string | null;
    user_agent: string | null;
    created_at: string;
  }[];
};

function deviceLabel(device: string): string {
  if (device === "mobile") return "Мобільні";
  if (device === "tablet") return "Планшети";
  if (device === "desktop") return "Десктоп";
  return "Невідомо";
}

function guessDevice(ua: string | null): string {
  if (!ua) return "—";
  const v = ua.toLowerCase();
  if (/ipad|tablet/.test(v)) return "tablet";
  if (/mobile|android|iphone|ipod|webos|blackberry|iemobile|opera mini/.test(v))
    return "mobile";
  return "desktop";
}

function shortUa(ua: string | null): string {
  if (!ua) return "—";
  if (/edg\//i.test(ua)) return "Edge";
  if (/chrome|crios/i.test(ua) && !/edg\//i.test(ua)) return "Chrome";
  if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) return "Safari";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/opera|opr\//i.test(ua)) return "Opera";
  return ua.slice(0, 40);
}

function RankBars({
  rows,
  labelKey,
  valueKey,
  mono,
}: {
  rows: { [k: string]: string | number }[];
  labelKey: string;
  valueKey: string;
  mono?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => Number(r[valueKey]) || 0));
  if (!rows.length) {
    return <p className="text-sm text-gray-500">Поки немає даних</p>;
  }
  return (
    <div className="space-y-2.5">
      {rows.map((row, i) => {
        const value = Number(row[valueKey]) || 0;
        const label = String(row[labelKey] ?? "");
        return (
          <div key={`${label}-${i}`} className="space-y-1">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span
                className={`min-w-0 truncate text-gray-700 dark:text-gray-300 ${
                  mono ? "font-mono text-xs" : ""
                }`}
                title={label}
              >
                {label}
              </span>
              <span className="shrink-0 tabular-nums font-medium text-gray-800 dark:text-white/90">
                {value.toLocaleString("uk-UA")}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-brand-500"
                style={{ width: `${Math.max(3, (value / max) * 100)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function VisitsAnalytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<VisitsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pathQuery, setPathQuery] = useState("");
  const [localeFilter, setLocaleFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics/visits?days=${days}`);
      if (!res.ok) throw new Error("fetch failed");
      const json = (await res.json()) as VisitsData;
      setData(json);
    } catch {
      setError("Не вдалося завантажити аналітику відвідувань");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const hourlyFilled = useMemo(() => {
    const map = new Map((data?.hourly ?? []).map((h) => [h.hour, h.views]));
    return Array.from({ length: 24 }, (_, hour) => ({
      hour,
      views: map.get(hour) ?? 0,
    }));
  }, [data]);

  const dailyOptions: ApexOptions = useMemo(
    () => ({
      chart: {
        fontFamily: "Outfit, sans-serif",
        type: "area",
        height: 260,
        toolbar: { show: false },
        zoom: { enabled: false },
      },
      colors: ["#465fff"],
      dataLabels: { enabled: false },
      stroke: { curve: "smooth", width: 2.5 },
      fill: {
        type: "gradient",
        gradient: {
          shadeIntensity: 1,
          opacityFrom: 0.35,
          opacityTo: 0.05,
          stops: [0, 90, 100],
        },
      },
      grid: {
        borderColor: "#f1f1f1",
        strokeDashArray: 4,
        yaxis: { lines: { show: true } },
      },
      xaxis: {
        categories: (data?.daily ?? []).map((d) => formatDayLabel(d.day)),
        labels: {
          style: { colors: "#98a2b3", fontSize: "11px" },
          rotate: 0,
          hideOverlappingLabels: true,
        },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: {
          style: { colors: "#98a2b3", fontSize: "11px" },
          formatter: (v) => `${Math.round(v)}`,
        },
      },
      tooltip: {
        y: { formatter: (v) => `${v} переглядів` },
      },
    }),
    [data]
  );

  const hourlyOptions: ApexOptions = useMemo(
    () => ({
      chart: {
        fontFamily: "Outfit, sans-serif",
        type: "bar",
        height: 220,
        toolbar: { show: false },
      },
      colors: ["#7592ff"],
      plotOptions: {
        bar: {
          borderRadius: 4,
          columnWidth: "55%",
          borderRadiusApplication: "end",
        },
      },
      dataLabels: { enabled: false },
      grid: {
        borderColor: "#f1f1f1",
        strokeDashArray: 4,
      },
      xaxis: {
        categories: hourlyFilled.map((h) => `${h.hour}:00`),
        labels: {
          style: { colors: "#98a2b3", fontSize: "10px" },
          rotate: -45,
        },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: {
          style: { colors: "#98a2b3", fontSize: "11px" },
          formatter: (v) => `${Math.round(v)}`,
        },
      },
      tooltip: {
        y: { formatter: (v) => `${v} переглядів` },
      },
    }),
    [hourlyFilled]
  );

  const filteredRecent = useMemo(() => {
    if (!data) return [];
    const q = pathQuery.trim().toLowerCase();
    return data.recent.filter((row) => {
      if (localeFilter !== "all" && (row.locale || "—") !== localeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.path.toLowerCase().includes(q) ||
        (row.referrer || "").toLowerCase().includes(q) ||
        (row.user_agent || "").toLowerCase().includes(q)
      );
    });
  }, [data, pathQuery, localeFilter]);

  const totalViews = data?.totals.total ?? 0;
  const delta = data?.totals.today_vs_yesterday;

  return (
    <div className="space-y-5">
      <AnalyticsNav />
      <AnalyticsHeader
        title="Відвідування сайту"
        subtitle="Перегляди, кошик, обране, популярність і порівняння періодів"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PeriodButtons
              days={days}
              onChange={setDays}
              onRefresh={() => void load()}
              refreshing={loading}
            />
            <Link
              href="/admin/analytics/events"
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/5"
            >
              Журнал подій
            </Link>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-white/5"
            />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Усього переглядів"
              value={data.totals.total.toLocaleString("uk-UA")}
              hint={
                <>
                  ~{data.totals.avg_per_day} / день · {data.days} дн.
                  <br />
                  {changeLabel(data.comparison?.views?.change_pct ?? null, true)}
                </>
              }
              tone={changeTone(data.comparison?.views?.change_pct ?? null)}
            />
            <StatCard
              label="Сьогодні"
              value={data.totals.today.toLocaleString("uk-UA")}
              hint={
                delta == null
                  ? `Вчора: ${data.totals.yesterday}`
                  : `Вчора: ${data.totals.yesterday} · ${delta > 0 ? "+" : ""}${delta}%`
              }
              tone={
                delta == null
                  ? undefined
                  : delta >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
              }
            />
            <StatCard
              label="За 7 днів"
              value={data.totals.last_7_days.toLocaleString("uk-UA")}
              hint={`${data.totals.unique_paths} унікальних шляхів`}
            />
            <StatCard
              label="З referrer"
              value={data.totals.with_referrer.toLocaleString("uk-UA")}
              hint={pct(data.totals.with_referrer, totalViews)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              label="Каталог"
              value={data.totals.catalog_views.toLocaleString("uk-UA")}
              hint={pct(data.totals.catalog_views, totalViews)}
            />
            <StatCard
              label="Сторінки товарів"
              value={data.totals.product_views.toLocaleString("uk-UA")}
              hint={pct(data.totals.product_views, totalViews)}
            />
            <StatCard
              label="Checkout / сертифікати"
              value={data.totals.checkout_views.toLocaleString("uk-UA")}
              hint={pct(data.totals.checkout_views, totalViews)}
            />
          </div>

          <Panel
            title={`Порівняння з попередніми ${data.comparison?.previous_days ?? data.days} днями`}
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {(
                [
                  ["Перегляди", data.comparison?.views],
                  ["Перегляди товарів", data.comparison?.product_view],
                  ["В кошик", data.comparison?.add_to_cart],
                  ["В обране", data.comparison?.wishlist_add],
                  ["Checkout", data.comparison?.initiate_checkout],
                ] as const
              ).map(([label, metric]) => (
                <div
                  key={label}
                  className="rounded-lg border border-gray-100 px-3 py-2.5 dark:border-white/[0.05]"
                >
                  <p className="text-[11px] uppercase tracking-wide text-gray-500">
                    {label}
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-gray-800 dark:text-white/90">
                    {(metric?.current ?? 0).toLocaleString("uk-UA")}
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${
                      changeTone(metric?.change_pct ?? null) || "text-gray-400"
                    }`}
                  >
                    було {(metric?.previous ?? 0).toLocaleString("uk-UA")} ·{" "}
                    {changeLabel(metric?.change_pct ?? null, true)}
                  </p>
                </div>
              ))}
            </div>
          </Panel>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Перегляди товарів (події)"
              value={(data.engagement?.product_view ?? 0).toLocaleString("uk-UA")}
              hint={changeLabel(
                data.comparison?.product_view?.change_pct ?? null,
                true
              )}
              tone={changeTone(data.comparison?.product_view?.change_pct ?? null)}
            />
            <StatCard
              label="Додано в кошик"
              value={(data.engagement?.add_to_cart ?? 0).toLocaleString("uk-UA")}
              hint={
                <>
                  знято: {data.engagement?.remove_from_cart ?? 0}
                  <br />
                  {changeLabel(
                    data.comparison?.add_to_cart?.change_pct ?? null,
                    true
                  )}
                </>
              }
              tone={changeTone(data.comparison?.add_to_cart?.change_pct ?? null)}
            />
            <StatCard
              label="Додано в обране"
              value={(data.engagement?.wishlist_add ?? 0).toLocaleString("uk-UA")}
              hint={
                <>
                  знято: {data.engagement?.wishlist_remove ?? 0}
                  <br />
                  checkout: {data.engagement?.initiate_checkout ?? 0}
                </>
              }
              tone={changeTone(data.comparison?.wishlist_add?.change_pct ?? null)}
            />
          </div>

          <Panel title="Воронка взаємодії">
            {(() => {
              const steps = [
                {
                  label: "Перегляд товару",
                  value: data.engagement?.product_view ?? 0,
                },
                {
                  label: "В кошик",
                  value: data.engagement?.add_to_cart ?? 0,
                },
                {
                  label: "В обране",
                  value: data.engagement?.wishlist_add ?? 0,
                },
                {
                  label: "Checkout",
                  value: data.engagement?.initiate_checkout ?? 0,
                },
              ];
              const maxStep = Math.max(1, ...steps.map((s) => s.value));
              return (
                <div className="space-y-3">
                  {steps.map((step, i) => (
                    <div key={step.label} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-700 dark:text-gray-300">
                          {i + 1}. {step.label}
                        </span>
                        <span className="tabular-nums font-medium">
                          {step.value.toLocaleString("uk-UA")}
                          {i > 0 && steps[0].value > 0 ? (
                            <span className="ml-2 text-xs font-normal text-gray-400">
                              {pct(step.value, steps[0].value)} від переглядів
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{
                            width: `${Math.max(3, (step.value / maxStep) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </Panel>

          <div className="grid gap-4 xl:grid-cols-5">
            <Panel title="Перегляди по днях" className="xl:col-span-3">
              {data.daily.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <ReactApexChart
                  options={dailyOptions}
                  series={[
                    {
                      name: "Перегляди",
                      data: data.daily.map((d) => d.views),
                    },
                  ]}
                  type="area"
                  height={260}
                />
              )}
            </Panel>
            <Panel title="Активність по годинах" className="xl:col-span-2">
              <ReactApexChart
                options={hourlyOptions}
                series={[
                  {
                    name: "Перегляди",
                    data: hourlyFilled.map((h) => h.views),
                  },
                ]}
                type="bar"
                height={220}
              />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
            <Panel title="Топ сторінок">
              <RankBars
                rows={data.topPages.slice(0, 12)}
                labelKey="path"
                valueKey="views"
                mono
              />
            </Panel>
            <Panel title="Джерела трафіку">
              <RankBars
                rows={data.topReferrers}
                labelKey="source"
                valueKey="views"
              />
            </Panel>
            <Panel title="Пристрої">
              {data.devices.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <div className="space-y-3">
                  {data.devices.map((row) => (
                    <div
                      key={row.device}
                      className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-white/[0.04]"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-800 dark:text-white/90">
                          {deviceLabel(row.device)}
                        </p>
                        <p className="text-xs text-gray-500">
                          {pct(row.views, totalViews)}
                        </p>
                      </div>
                      <p className="text-lg font-semibold tabular-nums text-gray-800 dark:text-white/90">
                        {row.views.toLocaleString("uk-UA")}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
            <Panel title="Мови">
              {data.byLocale.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <ul className="space-y-2">
                  {data.byLocale.map((row) => (
                    <li
                      key={row.locale}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="uppercase tracking-wide text-gray-600 dark:text-gray-300">
                        {row.locale}
                      </span>
                      <span className="tabular-nums font-medium">
                        {row.views.toLocaleString("uk-UA")}
                        <span className="ml-2 text-xs font-normal text-gray-400">
                          {pct(row.views, totalViews)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel
            title="Популярність товарів"
            bodyClassName="p-0"
            action={
              <Link
                href="/admin/analytics/events"
                className="text-xs text-brand-500 hover:underline"
              >
                Відкрити журнал
              </Link>
            }
          >
            {(data.popularProducts?.length ?? 0) === 0 ? (
              <p className="p-4 text-sm text-gray-500">
                Поки немає даних — зʼявляться після переглядів, кошика та продажів
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[900px] w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">Товар</th>
                      <th className="px-4 py-2.5">Перегляди</th>
                      <th className="px-4 py-2.5">В кошик</th>
                      <th className="px-4 py-2.5">Обране</th>
                      <th className="px-4 py-2.5">Продано</th>
                      <th className="px-4 py-2.5">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.popularProducts.map((row, i) => (
                      <tr
                        key={row.product_id}
                        className="border-b border-gray-50 dark:border-white/[0.03]"
                      >
                        <td className="px-4 py-2.5 text-gray-400">{i + 1}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-gray-800 dark:text-white/90">
                            {row.product_name}
                          </div>
                          <div className="text-xs text-gray-400">
                            #{row.product_id}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">{row.views}</td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.add_to_cart}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.wishlist_add}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.quantity_sold}
                        </td>
                        <td className="px-4 py-2.5 font-semibold tabular-nums text-brand-500">
                          {row.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel title="Останні переглянуті товари" bodyClassName="p-0">
              {(data.recentProductViews?.length ?? 0) === 0 ? (
                <p className="p-4 text-sm text-gray-500">Поки немає подій</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                        <th className="px-4 py-2.5">Час</th>
                        <th className="px-4 py-2.5">Товар</th>
                        <th className="px-4 py-2.5">Мова</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentProductViews.map((row) => (
                        <tr
                          key={row.id}
                          className="border-b border-gray-50 dark:border-white/[0.03]"
                        >
                          <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                            {formatDateTime(String(row.created_at))}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium">{row.product_name}</div>
                            <div className="text-xs text-gray-400">
                              #{row.product_id}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 uppercase text-gray-500">
                            {row.locale || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel title="Кошик / обране / checkout" bodyClassName="p-0">
              {(data.recentCartEvents?.length ?? 0) === 0 ? (
                <p className="p-4 text-sm text-gray-500">Поки немає подій</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                        <th className="px-4 py-2.5">Час</th>
                        <th className="px-4 py-2.5">Подія</th>
                        <th className="px-4 py-2.5">Товар</th>
                        <th className="px-4 py-2.5">К-сть</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentCartEvents.map((row) => (
                        <tr
                          key={row.id}
                          className="border-b border-gray-50 dark:border-white/[0.03]"
                        >
                          <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                            {formatDateTime(String(row.created_at))}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="inline-flex rounded-full bg-gray-100 px-2 py-0.5 text-xs dark:bg-white/10">
                              {eventTypeLabel(row.event_type)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="max-w-[200px] truncate font-medium">
                              {row.product_name || "—"}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 tabular-nums text-gray-500">
                            {row.quantity ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>

          <Panel
            title="Останні перегляди сторінок"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={pathQuery}
                  onChange={(e) => setPathQuery(e.target.value)}
                  placeholder="Пошук: шлях, referrer, UA…"
                  className="w-52 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-brand-400 dark:border-white/10 dark:bg-transparent"
                />
                <select
                  value={localeFilter}
                  onChange={(e) => setLocaleFilter(e.target.value)}
                  className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-transparent"
                >
                  <option value="all">Усі мови</option>
                  {data.byLocale.map((l) => (
                    <option key={l.locale} value={l.locale}>
                      {l.locale}
                    </option>
                  ))}
                </select>
              </div>
            }
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="min-w-[980px] w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                    <th className="px-4 py-2.5">Час</th>
                    <th className="px-4 py-2.5">Шлях</th>
                    <th className="px-4 py-2.5">Мова</th>
                    <th className="px-4 py-2.5">Пристрій</th>
                    <th className="px-4 py-2.5">Браузер</th>
                    <th className="px-4 py-2.5">Referrer</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecent.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-gray-500"
                      >
                        Немає записів за фільтром
                      </td>
                    </tr>
                  ) : (
                    filteredRecent.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-gray-50 hover:bg-gray-50/70 dark:border-white/[0.03] dark:hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                          {formatDateTime(String(row.created_at))}
                        </td>
                        <td
                          className="max-w-[280px] truncate px-4 py-2.5 font-mono text-xs"
                          title={row.path}
                        >
                          {row.path}
                        </td>
                        <td className="px-4 py-2.5 uppercase text-gray-600 dark:text-gray-300">
                          {row.locale || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                          {deviceLabel(guessDevice(row.user_agent))}
                        </td>
                        <td
                          className="max-w-[140px] truncate px-4 py-2.5 text-gray-500"
                          title={row.user_agent || undefined}
                        >
                          {shortUa(row.user_agent)}
                        </td>
                        <td
                          className="max-w-[220px] truncate px-4 py-2.5 text-gray-500"
                          title={row.referrer || undefined}
                        >
                          {row.referrer || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-400 dark:border-white/[0.05]">
              Показано {filteredRecent.length} з {data.recent.length} останніх
              записів
            </p>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
