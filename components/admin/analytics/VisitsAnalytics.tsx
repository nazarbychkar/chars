"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";

type VisitsData = {
  days: number;
  totals: {
    total: number;
    today: number;
    last_7_days: number;
    unique_paths: number;
  };
  topPages: { path: string; views: number }[];
  daily: { day: string; views: number }[];
  byLocale: { locale: string; views: number }[];
  recent: {
    id: number;
    path: string;
    locale: string | null;
    referrer: string | null;
    created_at: string;
  }[];
};

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function VisitsAnalytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<VisitsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const maxDaily = useMemo(() => {
    if (!data?.daily?.length) return 1;
    return Math.max(1, ...data.daily.map((d) => d.views));
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
            Відвідування сайту
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Перегляди сторінок за вибраний період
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
              { label: "Усього переглядів", value: data.totals.total },
              { label: "Сьогодні", value: data.totals.today },
              { label: "За 7 днів", value: data.totals.last_7_days },
              { label: "Унікальних шляхів", value: data.totals.unique_paths },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-gray-200 bg-white px-4 py-3 dark:border-white/[0.05] dark:bg-white/[0.03]"
              >
                <p className="text-xs uppercase tracking-wide text-gray-500">
                  {card.label}
                </p>
                <p className="mt-1 text-2xl font-semibold text-gray-800 dark:text-white/90">
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-white/[0.05] dark:bg-white/[0.03]">
            <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white/90">
              Перегляди по днях
            </h3>
            {data.daily.length === 0 ? (
              <p className="text-sm text-gray-500">Поки немає даних</p>
            ) : (
              <div className="space-y-2">
                {data.daily.map((row) => (
                  <div key={row.day} className="flex items-center gap-3 text-sm">
                    <span className="w-24 shrink-0 text-gray-500">{row.day}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{
                          width: `${Math.max(4, (row.views / maxDaily) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="w-10 text-right font-medium text-gray-800 dark:text-white/90">
                      {row.views}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-white/[0.05] dark:bg-white/[0.03]">
              <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white/90">
                Топ сторінок
              </h3>
              {data.topPages.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                        <th className="py-2 pr-3">Шлях</th>
                        <th className="py-2">Перегляди</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topPages.map((row) => (
                        <tr
                          key={row.path}
                          className="border-b border-gray-50 dark:border-white/[0.03]"
                        >
                          <td className="max-w-[280px] truncate py-2 pr-3 font-mono text-xs">
                            {row.path}
                          </td>
                          <td className="py-2 font-medium">{row.views}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-white/[0.05] dark:bg-white/[0.03]">
              <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white/90">
                Мови
              </h3>
              {data.byLocale.length === 0 ? (
                <p className="text-sm text-gray-500">Поки немає даних</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {data.byLocale.map((row) => (
                    <li
                      key={row.locale}
                      className="flex items-center justify-between"
                    >
                      <span className="uppercase text-gray-600 dark:text-gray-300">
                        {row.locale}
                      </span>
                      <span className="font-medium">{row.views}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-white/[0.05] dark:bg-white/[0.03]">
            <div className="border-b border-gray-200 px-4 py-3 dark:border-white/[0.05]">
              <h3 className="text-sm font-semibold text-gray-800 dark:text-white/90">
                Останні перегляди
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-white/[0.05]">
                    <th className="px-4 py-2">Час</th>
                    <th className="px-4 py-2">Шлях</th>
                    <th className="px-4 py-2">Мова</th>
                    <th className="px-4 py-2">Referrer</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-gray-50 dark:border-white/[0.03]"
                    >
                      <td className="whitespace-nowrap px-4 py-2 text-gray-500">
                        {formatDateTime(String(row.created_at))}
                      </td>
                      <td className="max-w-[260px] truncate px-4 py-2 font-mono text-xs">
                        {row.path}
                      </td>
                      <td className="px-4 py-2 uppercase">{row.locale || "—"}</td>
                      <td className="max-w-[220px] truncate px-4 py-2 text-gray-500">
                        {row.referrer || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
