import { sql, ensurePriceUsdColumn } from "@/lib/sql";
import {
  convertUahToForeign,
  fetchNbuRates,
  type NbuRates,
} from "@/lib/nbuRates";

export type RecalculatePricesResult = {
  rates: NbuRates;
  updated: number;
  skipped: number;
  dryRun: boolean;
  samples: {
    id: number;
    name: string;
    price: number;
    price_eur_before: number | null;
    price_usd_before: number | null;
    price_eur_after: number;
    price_usd_after: number;
  }[];
};

export async function runRecalculateProductPrices(options?: {
  dryRun?: boolean;
  rates?: NbuRates;
}): Promise<RecalculatePricesResult> {
  await ensurePriceUsdColumn();

  const dryRun = Boolean(options?.dryRun);
  const rates = options?.rates ?? (await fetchNbuRates());

  const products = (await sql`
    SELECT id, name, price, price_eur, price_usd
    FROM products
    ORDER BY id;
  `) as {
    id: number;
    name: string;
    price: string | number;
    price_eur: string | number | null;
    price_usd: string | number | null;
  }[];

  let updated = 0;
  let skipped = 0;
  const samples: RecalculatePricesResult["samples"] = [];

  for (const product of products) {
    const priceUah = Number(product.price) || 0;
    if (priceUah <= 0) {
      skipped += 1;
      continue;
    }

    const priceEur = convertUahToForeign(priceUah, rates.eur);
    const priceUsd = convertUahToForeign(priceUah, rates.usd);
    const beforeEur =
      product.price_eur == null ? null : Number(product.price_eur) || 0;
    const beforeUsd =
      product.price_usd == null ? null : Number(product.price_usd) || 0;

    if (
      beforeEur === priceEur &&
      beforeUsd === priceUsd
    ) {
      skipped += 1;
      continue;
    }

    if (!dryRun) {
      await sql`
        UPDATE products
        SET
          price_eur = ${priceEur},
          price_usd = ${priceUsd}
        WHERE id = ${product.id};
      `;
    }

    updated += 1;
    if (samples.length < 12) {
      samples.push({
        id: product.id,
        name: String(product.name || ""),
        price: priceUah,
        price_eur_before: beforeEur,
        price_usd_before: beforeUsd,
        price_eur_after: priceEur,
        price_usd_after: priceUsd,
      });
    }
  }

  return { rates, updated, skipped, dryRun, samples };
}
