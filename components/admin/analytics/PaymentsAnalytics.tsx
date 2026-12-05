"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type PaymentsData = {
  days: number;
  counts: {
    paid: number;
    pending: number;
    canceled: number;
    other: number;
  };
  revenueByCurrency: {
    currency: string;
    paid_orders: number;
    items_total: number;
    certificate_discount_sum: number;
    promo_discount_sum: number;
    payable_total: number;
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
    created_at: string;
    items_total: number;
    certificate_discount: number;
    promo_discount: number;
    payable_total: number;
  }[];
};

function formatMoney(amount: number, currency: string | null): string {
  const cur = currency === "EUR" || currency === "USD" ? currency : "UAH";
  const symbol = cur === "EUR" ? "€" : cur === "USD" ? "$" : "₴";
  return `${amount.toLocaleString("uk-UA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ${symbol}`;
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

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

  const rows =
    data?.recent.filter((row) =>
      statusFilter === "all" ? true : row.payment_status === statusFilter
    ) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
            Оплати та клієнти
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Успішні, незавершені та скасовані оплати з контактами клієнтів
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                days === d
                  ? "bg-brand-500 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-300"
              }`}
            >
              {d} дн.
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-white/20"
          >
            Оновити
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && !data ? (
        <p className="text-sm text-gray-500">Завантаження...</p>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Оплачено",
                value: data.counts.paid,
                tone: "text-emerald-600 dark:text-emerald-400",
              },
              {
                label: "Очікують / не завершені",
                value: data.counts.pending,
                tone: "text-amber-600 dark:text-amber-400",
              },
              {
                label: "Скасовані / невдалі",
                value: data.counts.canceled,
                tone: "text-red-600 dark:text-red-400",
              },
              {
                label: "Усього спроб",
                value:
                  data.counts.paid +
                  data.counts.pending +
                  data.counts.canceled +
                  data.counts.other,
                tone: "text-gray-800 dark:text-white/90",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-gray-200 bg-white px-4 py-3 dark:border-white/[0.05] dark:bg-white/[0.03]"
              >
                <p className="text-xs uppercase tracking-wide text-gray-500">
                  {card.label}
                </p>
                <p className={`mt-1 text-2xl font-semibold ${card.tone}`}>
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-white/[0.05] dark:bg-white/[0.03]">
            <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white/90">
              Виручка (оплачені)
            </h3>
            {data.revenueByCurrency.length === 0 ? (
              <p className="text-sm text-gray-500">Немає оплачених замовлень</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.revenueByCurrency.map((row) => (
                  <div
                    key={row.currency}
                    className="rounded-lg border border-gray-100 px-3 py-3 dark:border-white/[0.05]"
                  >
                    <p className="text-xs uppercase tracking-wide text-gray-500">
                      {row.currency} · {row.paid_orders} замовл.
                    </p>
                    <p className="mt-1 text-xl font-semibold text-gray-800 dark:text-white/90">
                      {formatMoney(row.payable_total, row.currency)}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      товари {formatMoney(row.items_total, row.currency)}
                      {row.promo_discount_sum > 0
                        ? ` · промо −${formatMoney(row.promo_discount_sum, row.currency)}`
                        : ""}
                      {row.certificate_discount_sum > 0
                        ? ` · сертиф. −${formatMoney(row.certificate_discount_sum, row.currency)}`
                        : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-white/[0.05] dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 dark:border-white/[0.05]">
              <h3 className="text-sm font-semibold text-gray-800 dark:text-white/90">
                Замовлення та клієнти
              </h3>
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
            <div className="overflow-x-auto">
              <table className="min-w-[1100px] w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                    <th className="px-4 py-2">Дата</th>
                    <th className="px-4 py-2">Клієнт</th>
                    <th className="px-4 py-2">Контакти</th>
                    <th className="px-4 py-2">Статус</th>
                    <th className="px-4 py-2">Сума</th>
                    <th className="px-4 py-2">Оплата</th>
                    <th className="px-4 py-2">Коди</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-6 text-center text-gray-500"
                      >
                        Немає записів за фільтром
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-gray-50 dark:border-white/[0.03]"
                      >
                        <td className="whitespace-nowrap px-4 py-2 text-gray-500">
                          {formatDateTime(String(row.created_at))}
                        </td>
                        <td className="px-4 py-2 font-medium text-gray-800 dark:text-white/90">
                          {row.customer_name}
                        </td>
                        <td className="px-4 py-2 text-gray-600 dark:text-gray-300">
                          <div>{row.phone_number}</div>
                          <div className="text-xs text-gray-400">
                            {row.email || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass(
                              row.payment_status
                            )}`}
                          >
                            {statusLabel(row.payment_status)}
                          </span>
                        </td>
                        <td className="px-4 py-2 font-medium">
                          {formatMoney(row.payable_total, row.currency)}
                        </td>
                        <td className="px-4 py-2 text-gray-600 dark:text-gray-300">
                          {row.payment_type}
                          <div className="text-xs text-gray-400">
                            {row.currency || "UAH"}
                            {row.locale ? ` · ${row.locale}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-xs text-gray-500">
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
                        <td className="px-4 py-2">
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
          </div>
        </>
      ) : null}
    </div>
  );
}
