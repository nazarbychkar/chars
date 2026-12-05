"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const ANALYTICS_TABS = [
  {
    href: "/admin/analytics/visits",
    label: "Відвідування",
    hint: "трафік і воронка",
  },
  {
    href: "/admin/analytics/payments",
    label: "Оплати",
    hint: "виручка і клієнти",
  },
  {
    href: "/admin/analytics/events",
    label: "Журнал подій",
    hint: "live-стрічка",
  },
] as const;

export function AnalyticsNav() {
  const pathname = usePathname();

  return (
    <div className="mb-5 flex flex-wrap gap-1.5 rounded-xl border border-gray-200 bg-white p-1.5 dark:border-white/[0.05] dark:bg-white/[0.03]">
      {ANALYTICS_TABS.map((tab) => {
        const active = pathname === tab.href || pathname?.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`min-w-[140px] flex-1 rounded-lg px-3 py-2 transition ${
              active
                ? "bg-brand-500 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/[0.04]"
            }`}
          >
            <span className="block text-sm font-medium">{tab.label}</span>
            <span
              className={`block text-[11px] ${
                active ? "text-white/80" : "text-gray-400"
              }`}
            >
              {tab.hint}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDayLabel(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString("uk-UA", {
    day: "2-digit",
    month: "short",
  });
}

export function formatMoney(amount: number, currency: string | null): string {
  const cur = currency === "EUR" || currency === "USD" ? currency : "UAH";
  const symbol = cur === "EUR" ? "€" : cur === "USD" ? "$" : "₴";
  return `${amount.toLocaleString("uk-UA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ${symbol}`;
}

export function pct(part: number, total: number): string {
  if (!total) return "0%";
  return `${Math.round((part / total) * 1000) / 10}%`;
}

export function changeLabel(change: number | null, withPeriod = false): string {
  if (change == null) return "немає бази";
  const sign = change > 0 ? "+" : "";
  return withPeriod
    ? `${sign}${change}% vs попередній період`
    : `${sign}${change}%`;
}

export function changeTone(change: number | null): string {
  if (change == null) return "text-gray-400";
  if (change > 0) return "text-emerald-600 dark:text-emerald-400";
  if (change < 0) return "text-red-600 dark:text-red-400";
  return "text-gray-400";
}

export function eventTypeLabel(type: string): string {
  switch (type) {
    case "add_to_cart":
      return "В кошик";
    case "remove_from_cart":
      return "З кошика";
    case "wishlist_add":
      return "В обране";
    case "wishlist_remove":
      return "З обраного";
    case "initiate_checkout":
      return "Checkout";
    case "product_view":
      return "Перегляд товару";
    case "page_view":
      return "Сторінка";
    default:
      return type;
  }
}

export function eventTypeBadgeClass(type: string): string {
  switch (type) {
    case "add_to_cart":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300";
    case "remove_from_cart":
      return "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300";
    case "wishlist_add":
      return "bg-pink-100 text-pink-800 dark:bg-pink-900/30 dark:text-pink-300";
    case "wishlist_remove":
      return "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300";
    case "initiate_checkout":
      return "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300";
    case "product_view":
      return "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300";
    case "page_view":
      return "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300";
    default:
      return "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300";
  }
}

export const EVENT_TYPE_FILTERS = [
  { value: "all", label: "Усі події" },
  { value: "product_view", label: "Перегляд товару" },
  { value: "add_to_cart", label: "В кошик" },
  { value: "remove_from_cart", label: "З кошика" },
  { value: "wishlist_add", label: "В обране" },
  { value: "wishlist_remove", label: "З обраного" },
  { value: "initiate_checkout", label: "Checkout" },
  { value: "page_view", label: "Перегляд сторінки" },
] as const;

export function PeriodButtons({
  days,
  onChange,
  onRefresh,
  refreshing,
}: {
  days: number;
  onChange: (days: number) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {[7, 30, 90].map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => onChange(d)}
          className={`rounded-lg px-3 py-1.5 text-sm transition ${
            days === d
              ? "bg-brand-500 text-white shadow-sm"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-300"
          }`}
        >
          {d} дн.
        </button>
      ))}
      {onRefresh ? (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/5"
        >
          {refreshing ? "Оновлення…" : "Оновити"}
        </button>
      ) : null}
    </div>
  );
}

export function AnalyticsHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          {title}
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
      </div>
      {actions}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone,
  onClick,
  active,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const className = `rounded-xl border bg-white px-4 py-3.5 text-left transition dark:bg-white/[0.03] ${
    active
      ? "border-brand-400 ring-2 ring-brand-500/20"
      : "border-gray-200 dark:border-white/[0.05]"
  } ${onClick ? "hover:border-brand-300 cursor-pointer" : ""}`;

  const body = (
    <>
      <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${
          tone || "text-gray-800 dark:text-white/90"
        }`}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{hint}</p>
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {body}
      </button>
    );
  }

  return <div className={className}>{body}</div>;
}

export function Panel({
  title,
  children,
  action,
  className = "",
  bodyClassName = "p-4",
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-white/[0.05] dark:bg-white/[0.03] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 dark:border-white/[0.05]">
        <h3 className="text-sm font-semibold text-gray-800 dark:text-white/90">
          {title}
        </h3>
        {action}
      </div>
      <div className={bodyClassName}>{children}</div>
    </div>
  );
}
