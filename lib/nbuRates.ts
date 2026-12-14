export type NbuRates = {
  usd: number; // UAH per 1 USD
  eur: number; // UAH per 1 EUR
  date: string | null;
  fetchedAt: string;
};

const NBU_URL =
  "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json";

type NbuRow = {
  cc?: string;
  rate?: number;
  exchangedate?: string;
};

/**
 * Round foreign price up to a neat step of 5:
 * 402 → 405, 407 → 410, 400 → 400.
 */
export function roundForeignPrice(amount: number): number {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.ceil(n / 5) * 5;
}

/** Convert UAH → foreign currency using NBU rate (UAH per 1 unit), then round. */
export function convertUahToForeign(uah: number, rateUahPerUnit: number): number {
  const price = Number(uah) || 0;
  const rate = Number(rateUahPerUnit) || 0;
  if (price <= 0 || rate <= 0) return 0;
  return roundForeignPrice(price / rate);
}

export async function fetchNbuRates(): Promise<NbuRates> {
  const res = await fetch(NBU_URL, {
    headers: { Accept: "application/json" },
    // Always fresh for admin/cron recalculation
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`NBU API error: ${res.status}`);
  }

  const rows = (await res.json()) as NbuRow[];
  if (!Array.isArray(rows)) {
    throw new Error("NBU API returned unexpected payload");
  }

  const usd = rows.find((r) => r.cc === "USD");
  const eur = rows.find((r) => r.cc === "EUR");

  const usdRate = Number(usd?.rate);
  const eurRate = Number(eur?.rate);

  if (!Number.isFinite(usdRate) || usdRate <= 0) {
    throw new Error("NBU USD rate missing");
  }
  if (!Number.isFinite(eurRate) || eurRate <= 0) {
    throw new Error("NBU EUR rate missing");
  }

  return {
    usd: usdRate,
    eur: eurRate,
    date: usd?.exchangedate || eur?.exchangedate || null,
    fetchedAt: new Date().toISOString(),
  };
}
