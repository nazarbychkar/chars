import { NextRequest, NextResponse } from "next/server";
import { isSiteCurrency, type SiteCurrency } from "@/lib/currency";
import { quoteShipping, sumCartWeightGrams } from "@/lib/shipping";
import { sqlGetProductSizeWeights } from "@/lib/sql";

type QuoteItem = {
  product_id?: number;
  size?: string;
  quantity?: number;
  weight_grams?: number | null;
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const countryCode =
      typeof body.country_code === "string" ? body.country_code : null;
    const deliveryMethod =
      typeof body.delivery_method === "string" ? body.delivery_method : null;
    const currencyRaw = body.currency;
    const currency: SiteCurrency = isSiteCurrency(currencyRaw)
      ? currencyRaw
      : "UAH";

    const items = Array.isArray(body.items) ? (body.items as QuoteItem[]) : [];

    const keys = items
      .map((i) => ({
        product_id: Number(i.product_id),
        size: String(i.size || ""),
      }))
      .filter((k) => Number.isFinite(k.product_id) && k.size);

    const dbWeights = keys.length
      ? await sqlGetProductSizeWeights(keys)
      : [];

    const weightByKey = new Map(
      dbWeights.map((w) => [`${w.product_id}::${w.size}`, w.weight_grams])
    );

    const lines = items.map((item) => {
      const productId = Number(item.product_id);
      const size = String(item.size || "");
      const fromDb = weightByKey.get(`${productId}::${size}`);
      const fromClient = Number(item.weight_grams);
      const weight_grams =
        fromDb != null && fromDb > 0
          ? fromDb
          : Number.isFinite(fromClient) && fromClient > 0
            ? fromClient
            : null;
      return {
        weight_grams,
        quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
      };
    });

    const { totalGrams, missing } = sumCartWeightGrams(lines);
    const quote = await quoteShipping({
      countryCode,
      deliveryMethod,
      weightGrams: totalGrams,
      currency,
      missingWeights: missing,
    });

    return NextResponse.json({ success: true, quote });
  } catch (error) {
    console.error("[POST /api/shipping/quote]", error);
    return NextResponse.json(
      { success: false, error: "Failed to quote shipping" },
      { status: 500 }
    );
  }
}
