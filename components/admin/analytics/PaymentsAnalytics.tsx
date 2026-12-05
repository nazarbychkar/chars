"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { ApexOptions } from "apexcharts";
import {
  AnalyticsHeader,
  AnalyticsNav,
  PeriodButtons,
  Panel,
  StatCard,
  changeLabel,
  changeTone,
  formatDateTime,
  formatDayLabel,
  formatMoney,
} from "@/components/admin/analytics/shared";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

type CompareMetric = {
  current: number;
  previous: number;
  change_pct: number | null;
};

type PaymentsData = {
  days: number;
  counts: {
    paid: number;
    pending: number;
    canceled: number;
    other: number;
  };
  conversion_rate: number;
  comparison: {
    previous_days: number;
    paid: CompareMetric;
    pending: CompareMetric;
    canceled: CompareMetric;
    attempts: CompareMetric;
    revenue: CompareMetric & { currency: string };
    conversion_rate: CompareMetric;
  };
  revenueByCurrency: {
    currency: string;
    paid_orders: number;
    items_total: number;
    certificate_discount_sum: number;
    promo_discount_sum: number;
    payable_total: number;
    aov: number;
  }[];
  daily: {
    day: string;
    paid: number;
    pending: number;
    canceled: number;
    paid_revenue: number;
  }[];
  byPaymentType: {
    payment_type: string;
    payment_status: string;
    count: number;
  }[];
  byDelivery: { delivery_method: string; count: number }[];
  topCustomers: {
    customer_name: string;
    phone_number: string;
    email: string | null;
    currency: string;
    orders_count: number;
    total_spent: number;
  }[];
  topProducts: {
    product_name: string;
    product_id: number;
    quantity_sold: number;
    revenue: number;
  }[];
  recent: {
    id: number;
    customer_name: string;
    phone_number: string;
    email: string | null;
    payment_status: string;
    payment_type: string;
    currency: string | null;
    locale: string | null;
    invoice_id: string;
    promo_code: string | null;
    gift_certificate_code: string | null;
    delivery_method: string | null;
    city: string | null;
    post_office: string | null;
    comment: string | null;
    created_at: string;
    items_total: number;
    items_count: number;
    certificate_discount: number;
    promo_discount: number;
    payable_total: number;
  }[];
};

function statusLabel(status: string): string {
  if (status === "paid") return "Оплачено";
  if (status === "pending") return "Очікує / не завершено";
  if (status === "canceled") return "Скасовано / невдале";
  return status;
}

function statusClass(status: string): string {
  if (status === "paid")
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300";
  if (status === "pending")
    return "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300";
  if (status === "canceled")
    return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300";
  return "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300";
}

export default function PaymentsAnalytics() {
  const [days, setDays] = useState(30);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "paid" | "pending" | "canceled"
  >("all");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<PaymentsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics/payments?days=${days}`);
      if (!res.ok) throw new Error("fetch failed");
      const json = (await res.json()) as PaymentsData;
      setData(json);
    } catch {
      setError("Не вдалося завантажити аналітику оплат");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalAttempts = data
    ? data.counts.paid +
      data.counts.pending +
      data.counts.canceled +
      data.counts.other
    : 0;

  const primaryCurrency = data?.revenueByCurrency[0] ?? null;

  const chartOptions: ApexOptions = useMemo(
    () => ({
      chart: {
        fontFamily: "Outfit, sans-serif",
        type: "line",
        height: 280,
        toolbar: { show: false },
        zoom: { enabled: false },
      },
      colors: ["#12b76a", "#f79009", "#f04438", "#465fff"],
      stroke: { width: [0, 0, 0, 3], curve: "smooth" },
      plotOptions: {
        bar: {
          columnWidth: "55%",
          borderRadius: 3,
          borderRadiusApplication: "end",
        },
      },
      dataLabels: { enabled: false },
      grid: {
        borderColor: "#f1f1f1",
        strokeDashArray: 4,
      },
      xaxis: {
        categories: (data?.daily ?? []).map((d) => formatDayLabel(d.day)),
        labels: {
          style: { colors: "#98a2b3", fontSize: "11px" },
          hideOverlappingLabels: true,
        },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: [
        {
          title: { text: undefined },
          labels: {
            style: { colors: "#98a2b3", fontSize: "11px" },
            formatter: (v) => `${Math.round(v)}`,
          },
        },
        {
          opposite: true,
          labels: {
            style: { colors: "#98a2b3", fontSize: "11px" },
            formatter: (v) => `${Math.round(v)}`,
          },
        },
      ],
      legend: {
        position: "top",
        horizontalAlign: "left",
        fontSize: "12px",
      },
      tooltip: { shared: true, intersect: false },
    }),
    [data]
  );

  const chartSeries = useMemo(() => {
    if (!data) return [];
    return [
      { name: "Оплачено", type: "column", data: data.daily.map((d) => d.paid) },
      {
        name: "Очікують",
        type: "column",
        data: data.daily.map((d) => d.pending),
      },
      {
        name: "Скасовані",
        type: "column",
        data: data.daily.map((d) => d.canceled),
      },
      {
        name: "Виручка",
        type: "line",
        data: data.daily.map((d) => d.paid_revenue),
      },
    ];
  }, [data]);

  const paymentTypeGrouped = useMemo(() => {
    if (!data) return [];
    const map = new Map<
      string,
      { payment_type: string; paid: number; pending: number; canceled: number; other: number; total: number }
    >();
    for (const row of data.byPaymentType) {
      const cur = map.get(row.payment_type) || {
        payment_type: row.payment_type,
        paid: 0,
        pending: 0,
        canceled: 0,
        other: 0,
        total: 0,
      };
      if (row.payment_status === "paid") cur.paid += row.count;
      else if (row.payment_status === "pending") cur.pending += row.count;
      else if (row.payment_status === "canceled") cur.canceled += row.count;
      else cur.other += row.count;
      cur.total += row.count;
      map.set(row.payment_type, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [data]);

  const rows = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.recent.filter((row) => {
      if (statusFilter !== "all" && row.payment_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.customer_name.toLowerCase().includes(q) ||
        row.phone_number.toLowerCase().includes(q) ||
        (row.email || "").toLowerCase().includes(q) ||
        String(row.id).includes(q) ||
        (row.invoice_id || "").toLowerCase().includes(q) ||
        (row.promo_code || "").toLowerCase().includes(q) ||
        (row.city || "").toLowerCase().includes(q) ||
        (row.delivery_method || "").toLowerCase().includes(q)
      );
    });
  }, [data, statusFilter, query]);

  return (
    <div className="space-y-5">
      <AnalyticsNav />
      <AnalyticsHeader
        title="Оплати та клієнти"
        subtitle="Виручка, конверсія, топ клієнтів і повна історія замовлень"
        actions={
          <PeriodButtons
            days={days}
            onChange={setDays}
            onRefresh={() => void load()}
            refreshing={loading}
          />
        }
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-white/5"
            />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Оплачено"
              value={data.counts.paid}
              tone="text-emerald-600 dark:text-emerald-400"
              hint={
                <>
                  {primaryCurrency
                    ? formatMoney(
                        primaryCurrency.payable_total,
                        primaryCurrency.currency
                      )
                    : "немає оплат"}
                  <br />
                  <span className={changeTone(data.comparison?.paid?.change_pct ?? null)}>
                    {changeLabel(data.comparison?.paid?.change_pct ?? null)} vs{" "}
                    {data.comparison?.paid?.previous ?? 0}
                  </span>
                </>
              }
              onClick={() => setStatusFilter("paid")}
              active={statusFilter === "paid"}
            />
            <StatCard
              label="Очікують"
              value={data.counts.pending}
              tone="text-amber-600 dark:text-amber-400"
              hint={
                <span className={changeTone(data.comparison?.pending?.change_pct ?? null)}>
                  {changeLabel(data.comparison?.pending?.change_pct ?? null)} vs{" "}
                  {data.comparison?.pending?.previous ?? 0}
                </span>
              }
              onClick={() => setStatusFilter("pending")}
              active={statusFilter === "pending"}
            />
            <StatCard
              label="Скасовані / невдалі"
              value={data.counts.canceled}
              tone="text-red-600 dark:text-red-400"
              hint={
                <span className={changeTone(data.comparison?.canceled?.change_pct ?? null)}>
                  {changeLabel(data.comparison?.canceled?.change_pct ?? null)} vs{" "}
                  {data.comparison?.canceled?.previous ?? 0}
                </span>
              }
              onClick={() => setStatusFilter("canceled")}
              active={statusFilter === "canceled"}
            />
            <StatCard
              label="Конверсія оплат"
              value={`${data.conversion_rate}%`}
              hint={
                <>
                  {data.counts.paid} з {totalAttempts} спроб
                  <br />
                  <span
                    className={changeTone(
                      data.comparison?.conversion_rate?.change_pct ?? null
                    )}
                  >
                    було {data.comparison?.conversion_rate?.previous ?? 0}% ·{" "}
                    {changeLabel(
                      data.comparison?.conversion_rate?.change_pct ?? null
                    )}
                  </span>
                </>
              }
              onClick={() => setStatusFilter("all")}
              active={statusFilter === "all"}
            />
            <StatCard
              label="Середній чек"
              value={
                primaryCurrency
                  ? formatMoney(primaryCurrency.aov, primaryCurrency.currency)
                  : "—"
              }
              hint={
                primaryCurrency
                  ? `${primaryCurrency.paid_orders} оплачених · ${primaryCurrency.currency}`
                  : "немає даних"
              }
            />
          </div>

          {data.comparison && (
            <Panel
              title={`Порівняння з попередніми ${data.comparison.previous_days} днями`}
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-gray-100 px-3 py-2.5 dark:border-white/[0.05]">
                  <p className="text-[11px] uppercase tracking-wide text-gray-500">
                    Виручка
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {formatMoney(
                      data.comparison.revenue.current,
                      data.comparison.revenue.currency
                    )}
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${changeTone(
                      data.comparison.revenue.change_pct
                    )}`}
                  >
                    було{" "}
                    {formatMoney(
                      data.comparison.revenue.previous,
                      data.comparison.revenue.currency
                    )}{" "}
                    · {changeLabel(data.comparison.revenue.change_pct)}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-100 px-3 py-2.5 dark:border-white/[0.05]">
                  <p className="text-[11px] uppercase tracking-wide text-gray-500">
                    Спроби оплати
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {data.comparison.attempts.current}
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${changeTone(
                      data.comparison.attempts.change_pct
                    )}`}
                  >
                    було {data.comparison.attempts.previous} ·{" "}
                    {changeLabel(data.comparison.attempts.change_pct)}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-100 px-3 py-2.5 dark:border-white/[0.05]">
                  <p className="text-[11px] uppercase tracking-wide text-gray-500">
                    Успішні
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {data.comparison.paid.current}
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${changeTone(
                      data.comparison.paid.change_pct
                    )}`}
                  >
                    було {data.comparison.paid.previous} ·{" "}
                    {changeLabel(data.comparison.paid.change_pct)}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-100 px-3 py-2.5 dark:border-white/[0.05]">
                  <p className="text-[11px] uppercase tracking-wide text-gray-500">
                    Невдалі
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-red-600 dark:text-red-400">
                    {data.comparison.canceled.current}
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${changeTone(
                      data.comparison.canceled.change_pct
                    )}`}
                  >
                    було {data.comparison.canceled.previous} ·{" "}
                    {changeLabel(data.comparison.canceled.change_pct)}
                  </p>
                </div>
              </div>
            </Panel>
          )}

          {data.revenueByCurrency.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.revenueByCurrency.map((row) => (
                <div
                  key={row.currency}
                  className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-white/[0.05] dark:bg-white/[0.03]"
                >
                  <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500">
                    Виручка · {row.currency}
                  </p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-800 dark:text-white/90">
                    {formatMoney(row.payable_total, row.currency)}
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-gray-500">
                    <p>
                      товари {formatMoney(row.items_total, row.currency)} ·{" "}
                      {row.paid_orders} замовл.
                    </p>
                    {(row.promo_discount_sum > 0 ||
                      row.certificate_discount_sum > 0) && (
                      <p>
                        {row.promo_discount_sum > 0
                          ? `промо −${formatMoney(row.promo_discount_sum, row.currency)}`
                          : ""}
                        {row.promo_discount_sum > 0 &&
                        row.certificate_discount_sum > 0
                          ? " · "
                          : ""}
                        {row.certificate_discount_sum > 0
                          ? `серт. −${formatMoney(row.certificate_discount_sum, row.currency)}`
                          : ""}
                      </p>
                    )}
                    <p>AOV {formatMoney(row.aov, row.currency)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Panel title="Динаміка замовлень і виручки">
            {data.daily.length === 0 ? (
              <p className="text-sm text-gray-500">Поки немає даних</p>
            ) : (
              <ReactApexChart
                options={chartOptions}
                series={chartSeries}
                type="line"
                height={280}
              />
            )}
          </Panel>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Способи оплати">
              {paymentTypeGrouped.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <div className="space-y-3">
                  {paymentTypeGrouped.map((row) => (
                    <div key={row.payment_type} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-gray-800 dark:text-white/90">
                          {row.payment_type}
                        </span>
                        <span className="tabular-nums text-gray-500">
                          {row.total}
                        </span>
                      </div>
                      <div className="flex h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                        {row.paid > 0 && (
                          <div
                            className="bg-emerald-500"
                            style={{
                              width: `${(row.paid / row.total) * 100}%`,
                            }}
                            title={`Оплачено: ${row.paid}`}
                          />
                        )}
                        {row.pending > 0 && (
                          <div
                            className="bg-amber-400"
                            style={{
                              width: `${(row.pending / row.total) * 100}%`,
                            }}
                            title={`Очікують: ${row.pending}`}
                          />
                        )}
                        {row.canceled > 0 && (
                          <div
                            className="bg-red-400"
                            style={{
                              width: `${(row.canceled / row.total) * 100}%`,
                            }}
                            title={`Скасовані: ${row.canceled}`}
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-gray-400">
                        оплачено {row.paid} · очікують {row.pending} · скасовані{" "}
                        {row.canceled}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Доставка (оплачені)">
              {data.byDelivery.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <ul className="space-y-2.5">
                  {data.byDelivery.map((row) => {
                    const max = Math.max(
                      1,
                      ...data.byDelivery.map((d) => d.count)
                    );
                    return (
                      <li key={row.delivery_method} className="space-y-1">
                        <div className="flex justify-between gap-2 text-sm">
                          <span className="truncate text-gray-700 dark:text-gray-300">
                            {row.delivery_method}
                          </span>
                          <span className="tabular-nums font-medium">
                            {row.count}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-brand-500"
                            style={{
                              width: `${Math.max(4, (row.count / max) * 100)}%`,
                            }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel title="Топ товари">
              {data.topProducts.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <ul className="space-y-2.5">
                  {data.topProducts.slice(0, 10).map((row, i) => (
                    <li
                      key={`${row.product_id}-${i}`}
                      className="flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-800 dark:text-white/90">
                          {row.product_name}
                        </p>
                        <p className="text-xs text-gray-400">
                          #{row.product_id} · {row.quantity_sold} шт.
                        </p>
                      </div>
                      <span className="shrink-0 tabular-nums text-gray-600 dark:text-gray-300">
                        {formatMoney(row.revenue, primaryCurrency?.currency || "UAH")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="Топ клієнти" bodyClassName="p-0">
            {data.topCustomers.length === 0 ? (
              <p className="p-4 text-sm text-gray-500">Поки немає даних</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">Клієнт</th>
                      <th className="px-4 py-2.5">Контакти</th>
                      <th className="px-4 py-2.5">Замовлень</th>
                      <th className="px-4 py-2.5">Витрачено</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topCustomers.map((row, i) => (
                      <tr
                        key={`${row.phone_number}-${i}`}
                        className="border-b border-gray-50 dark:border-white/[0.03]"
                      >
                        <td className="px-4 py-2.5 text-gray-400">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium text-gray-800 dark:text-white/90">
                          {row.customer_name}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                          <div>{row.phone_number}</div>
                          <div className="text-xs text-gray-400">
                            {row.email || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {row.orders_count}
                        </td>
                        <td className="px-4 py-2.5 font-medium tabular-nums">
                          {formatMoney(row.total_spent, row.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel
            title="Замовлення та клієнти"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Пошук: імʼя, телефон, email, місто…"
                  className="w-56 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-brand-400 dark:border-white/10 dark:bg-transparent"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", "Усі"],
                      ["paid", "Оплачені"],
                      ["pending", "Незавершені"],
                      ["canceled", "Невдалі"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`rounded-lg px-2.5 py-1 text-xs ${
                        statusFilter === key
                          ? "bg-brand-500 text-white"
                          : "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-gray-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            }
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="min-w-[1280px] w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                    <th className="px-4 py-2.5">Дата</th>
                    <th className="px-4 py-2.5">Клієнт</th>
                    <th className="px-4 py-2.5">Контакти</th>
                    <th className="px-4 py-2.5">Статус</th>
                    <th className="px-4 py-2.5">Сума</th>
                    <th className="px-4 py-2.5">Товари</th>
                    <th className="px-4 py-2.5">Оплата</th>
                    <th className="px-4 py-2.5">Доставка</th>
                    <th className="px-4 py-2.5">Коди</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-8 text-center text-gray-500"
                      >
                        Немає записів за фільтром
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-gray-50 hover:bg-gray-50/70 dark:border-white/[0.03] dark:hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                          {formatDateTime(String(row.created_at))}
                          <div className="text-[11px] text-gray-400">
                            #{row.id}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-medium text-gray-800 dark:text-white/90">
                          {row.customer_name}
                          {row.comment ? (
                            <div
                              className="mt-0.5 max-w-[160px] truncate text-[11px] font-normal text-gray-400"
                              title={row.comment}
                            >
                              {row.comment}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                          <a
                            href={`tel:${row.phone_number}`}
                            className="hover:text-brand-500"
                          >
                            {row.phone_number}
                          </a>
                          <div className="text-xs text-gray-400">
                            {row.email ? (
                              <a
                                href={`mailto:${row.email}`}
                                className="hover:text-brand-500"
                              >
                                {row.email}
                              </a>
                            ) : (
                              "—"
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass(
                              row.payment_status
                            )}`}
                          >
                            {statusLabel(row.payment_status)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium tabular-nums">
                            {formatMoney(row.payable_total, row.currency)}
                          </div>
                          {(row.promo_discount > 0 ||
                            row.certificate_discount > 0) && (
                            <div className="text-[11px] text-gray-400">
                              було {formatMoney(row.items_total, row.currency)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-gray-600 dark:text-gray-300">
                          {row.items_count} шт.
                        </td>
                        <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                          {row.payment_type}
                          <div className="text-xs text-gray-400">
                            {row.currency || "UAH"}
                            {row.locale ? ` · ${row.locale}` : ""}
                          </div>
                          {row.invoice_id ? (
                            <div
                              className="max-w-[120px] truncate text-[11px] text-gray-400"
                              title={row.invoice_id}
                            >
                              {row.invoice_id}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                          <div>{row.delivery_method || "—"}</div>
                          <div className="text-xs text-gray-400">
                            {[row.city, row.post_office]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-gray-500">
                          {row.promo_code ? (
                            <div>промо: {row.promo_code}</div>
                          ) : null}
                          {row.gift_certificate_code ? (
                            <div>серт: {row.gift_certificate_code}</div>
                          ) : null}
                          {!row.promo_code && !row.gift_certificate_code
                            ? "—"
                            : null}
                        </td>
                        <td className="px-4 py-2.5">
                          <Link
                            href={`/admin/orders/${row.id}/edit`}
                            className="text-brand-500 hover:underline"
                          >
                            Відкрити
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-400 dark:border-white/[0.05]">
              Показано {rows.length} з {data.recent.length} останніх замовлень
            </p>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
