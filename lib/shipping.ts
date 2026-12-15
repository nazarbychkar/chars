import { convertUahToForeign, fetchNbuRates } from "@/lib/nbuRates";
import type { SiteCurrency } from "@/lib/currency";

/** Shipping table (UAH) — Meest / EU lanes from CHARS brief */
const ZONE_NEAR = {
  id: "near" as const,
  label: "PL/MD",
  upTo05: 440,
  upTo1: 470,
  upTo2: 505,
  nextKg: 45,
};

const ZONE_EU = {
  id: "eu" as const,
  label: "DE/CZ/SK+",
  upTo05: 660,
  upTo1: 800,
  upTo2: 950,
  nextKg: 100,
};

export type ShippingZone = typeof ZONE_NEAR | typeof ZONE_EU;

/** Countries with automatic shipping quote (ISO codes used in checkout). */
const ZONE_BY_COUNTRY: Record<string, ShippingZone> = {
  PL: ZONE_NEAR,
  MD: ZONE_NEAR,
  DE: ZONE_EU,
  CZ: ZONE_EU,
  SK: ZONE_EU,
  // Same EU lane until separate rates exist
  RO: ZONE_EU,
  HU: ZONE_EU,
  IT: ZONE_EU,
  ES: ZONE_EU,
  FR: ZONE_EU,
  GB: ZONE_EU,
  TR: ZONE_EU,
  // World / other — use EU lane as estimate
  US: ZONE_EU,
  CA: ZONE_EU,
  AE: ZONE_EU,
};

export function getShippingZone(countryCode: string | null | undefined): ShippingZone | null {
  if (!countryCode || countryCode === "UA" || countryCode === "OTHER") return null;
  return ZONE_BY_COUNTRY[countryCode.toUpperCase()] || null;
}

/** Tariff in UAH for total weight in grams. */
export function shippingCostUah(weightGrams: number, zone: ShippingZone): number {
  const grams = Math.max(0, Math.round(weightGrams) || 0);
  if (grams <= 0) return zone.upTo05;

  const kg = grams / 1000;
  if (kg <= 0.5) return zone.upTo05;
  if (kg <= 1) return zone.upTo1;
  if (kg <= 2) return zone.upTo2;

  const extraKg = Math.ceil(kg - 2);
  return zone.upTo2 + extraKg * zone.nextKg;
}

export type ShippingQuote = {
  applicable: boolean;
  country_code: string | null;
  zone_id: string | null;
  weight_grams: number;
  weight_kg: number;
  amount_uah: number;
  amount: number;
  currency: SiteCurrency;
  missing_weights: boolean;
};

export async function quoteShipping(input: {
  countryCode: string | null | undefined;
  deliveryMethod: string | null | undefined;
  weightGrams: number;
  currency: SiteCurrency;
  missingWeights?: boolean;
}): Promise<ShippingQuote> {
  const country = (input.countryCode || "").toUpperCase() || null;
  const isIntl =
    input.deliveryMethod === "international_shipping" ||
    (country != null && country !== "UA");

  const empty = (amount = 0): ShippingQuote => ({
    applicable: false,
    country_code: country,
    zone_id: null,
    weight_grams: Math.max(0, Math.round(input.weightGrams) || 0),
    weight_kg:
      Math.round((Math.max(0, input.weightGrams) / 1000) * 1000) / 1000,
    amount_uah: 0,
    amount,
    currency: input.currency,
    missing_weights: Boolean(input.missingWeights),
  });

  if (!isIntl || !country || country === "UA") {
    return empty();
  }

  const zone = getShippingZone(country);
  if (!zone) {
    // OTHER / unmapped — no auto charge
    return empty();
  }

  const weightGrams = Math.max(0, Math.round(input.weightGrams) || 0);
  // If no weight known yet, still show minimum bracket so checkout isn't free by accident
  const amountUah = shippingCostUah(weightGrams > 0 ? weightGrams : 1, zone);

  let amount = amountUah;
  if (input.currency === "EUR" || input.currency === "USD") {
    try {
      const rates = await fetchNbuRates();
      const rate = input.currency === "EUR" ? rates.eur : rates.usd;
      // Same neat rounding as product FX (ceil to 5)
      amount = convertUahToForeign(amountUah, rate);
      if (amount <= 0) amount = Math.ceil(amountUah / rate);
    } catch {
      // Fallback approximate if NBU unreachable
      const approx = input.currency === "EUR" ? 49 : 45;
      amount = convertUahToForeign(amountUah, approx);
    }
  }

  return {
    applicable: true,
    country_code: country,
    zone_id: zone.id,
    weight_grams: weightGrams,
    weight_kg: Math.round((weightGrams / 1000) * 1000) / 1000,
    amount_uah: amountUah,
    amount,
    currency: input.currency,
    missing_weights: Boolean(input.missingWeights) || weightGrams <= 0,
  };
}

export function sumCartWeightGrams(
  lines: { weight_grams?: number | null; quantity: number }[]
): { totalGrams: number; missing: boolean } {
  let total = 0;
  let missing = false;
  for (const line of lines) {
    const w = Number(line.weight_grams);
    if (!Number.isFinite(w) || w <= 0) {
      missing = true;
      continue;
    }
    total += Math.round(w) * Math.max(1, Math.floor(line.quantity) || 1);
  }
  return { totalGrams: total, missing };
}
