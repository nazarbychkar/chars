import { NextRequest, NextResponse } from "next/server";
import {
  sqlGetAllOrders,
  sqlPostOrder,
  sql,
  sqlCalculateGiftCertificateDiscount,
  sqlCalculatePromoDiscount,
  sqlGetOrderByInvoiceId,
  sqlUpdatePaymentStatus,
  sqlGetProductSizeWeights,
} from "@/lib/sql";
import crypto from "crypto";
import { normalizeGiftCertificateCode } from "@/lib/giftCertificateCode";
import { getGiftCertificateErrorMessage } from "@/lib/giftCertificateErrors";
import {
  getPromoCodeErrorMessage,
  normalizePromoCode,
} from "@/lib/promoCodes";
import { processPaidOrderNotifications } from "@/lib/postPayment";
import { sendOrderTelegramNotification } from "@/lib/orderTelegram";
import {
  buildChastFriendlyError,
  createChastOrder,
  isChastConfigured,
} from "@/lib/monoChast";
import { getPublicUrl } from "@/lib/mono";
import { isValidInstallmentPartsCount } from "@/lib/chastConfig";
import { quoteShipping, sumCartWeightGrams } from "@/lib/shipping";

type IncomingOrderItem = {
  product_id?: number | string;
  productId?: number | string;
  price: number | string;
  quantity: number | string;
  product_name?: string;
  name?: string;
  size: string | number;
  color?: string | null;
};

type NormalizedOrderItem = {
  product_id: number;
  product_name: string;
  size: string;
  quantity: number;
  price: number;
  color: string | null;
};

// ==========================
// GET /api/orders
// ==========================
export async function GET() {
  try {
    const orders = await sqlGetAllOrders();

    // Also return pre-calculated totals per order based on order_items
    const ids = orders.map((o: { id: number }) => o.id);
    if (!ids.length) {
      return NextResponse.json([]);
    }

    const totals = await sql`
      SELECT
        order_id,
        SUM(price * quantity) AS total_amount
      FROM order_items
      WHERE order_id = ANY(${ids}::int[])
      GROUP BY order_id;
    `;

    const totalsMap = new Map<number, number>();
    for (const row of totals as { order_id: number; total_amount: string | number }[]) {
      const raw = typeof row.total_amount === "string"
        ? Number(row.total_amount)
        : row.total_amount;
      totalsMap.set(row.order_id, Number(raw || 0));
    }

    const withTotals = orders.map(
      (o: { id: number } & Record<string, unknown>) => ({
      ...o,
      total_amount: totalsMap.get(o.id) ?? 0,
      })
    );

    return NextResponse.json(withTotals);
  } catch (error) {
    console.error("[GET /orders]", error);
    return NextResponse.json(
      { error: "Failed to fetch orders" },
      { status: 500 }
    );
  }
}

// ==========================
// POST /api/orders
// ==========================
export async function POST(req: NextRequest) {
  // Will be filled from request body and reused in error handler
  let requestLocale: string | null = null;

  try {
    console.log("=".repeat(50));
    console.log("[POST /api/orders] Starting order creation...");
    
    const body = await req.json();
    console.log("[POST /api/orders] Received body:", JSON.stringify(body, null, 2));

    const {
      customer_name,
      phone_number,
      email,
      delivery_method,
      city,
      post_office,
      comment,
      payment_type, // "full", "prepay" або "paypal_full"
      items,
      currency,
      locale,
      gift_certificate_code,
      promo_code,
      installment_parts_count,
      country_code,
    } = body;

    requestLocale = typeof locale === "string" ? locale : null;

    console.log("[POST /api/orders] Extracted data:", {
      customer_name,
      phone_number,
      email,
      delivery_method,
      city,
      post_office,
      payment_type,
      itemsCount: items?.length,
    });

    // ✅ Basic validation
    if (
      !customer_name ||
      !phone_number ||
      !delivery_method ||
      !city ||
      !post_office ||
      !items?.length
    ) {
      console.error("[POST /api/orders] Validation failed:", {
        hasCustomerName: !!customer_name,
        hasPhoneNumber: !!phone_number,
        hasDeliveryMethod: !!delivery_method,
        hasCity: !!city,
        hasPostOffice: !!post_office,
        hasItems: !!items?.length,
      });
      return NextResponse.json(
        { error: "Будь ласка, заповніть усі необхідні поля, щоб ми змогли швидко обробити ваше замовлення ✨" },
        { status: 400 }
      );
    }
    console.log("[POST /api/orders] Validation passed");

        const normalizedItems: NormalizedOrderItem[] = (items || []).map(
          (item: IncomingOrderItem) => {
        const productIdRaw = item.product_id ?? item.productId;
        const productId = Number(productIdRaw);
        if (!Number.isFinite(productId)) {
          throw new Error(
            `Нам не вдалося розпізнати один з товарів у вашому замовленні. Будь ласка, спробуйте оформити замовлення ще раз.`
          );
        }

        const price =
          typeof item.price === "string" ? Number(item.price) : item.price;
        if (!Number.isFinite(price)) {
          throw new Error(
            `Виникла помилка при обробці ціни товару. Будь ласка, оновіть сторінку та спробуйте ще раз.`
          );
        }

        const quantity =
          typeof item.quantity === "string"
            ? Number(item.quantity)
            : item.quantity;
        if (!Number.isFinite(quantity)) {
          throw new Error(
            `Нам не вдалося визначити кількість товару. Будь ласка, перевірте ваше замовлення та спробуйте ще раз.`
          );
        }

        return {
          product_id: productId,
          product_name:
            item.product_name ||
            item.name ||
            `Товар #${productId}`,
          size: String(item.size),
          quantity,
          price,
          color: item.color ?? null,
        };
      }
    );

    const fullAmount = normalizedItems.reduce(
      (total: number, item) => total + item.price * item.quantity,
      0
    );

  const isEuroSelected = currency === "EUR";
  const isUsdSelected = currency === "USD";
  // Prepay is always 300 UAH — never charge 300 EUR/USD
  const isPrepay = payment_type === "prepay";
  const orderCurrency: "UAH" | "EUR" | "USD" = isPrepay
    ? "UAH"
    : isEuroSelected
      ? "EUR"
      : isUsdSelected
        ? "USD"
        : "UAH";

  let certificateDiscount = 0;
  let appliedCertificateCode: string | null = null;
  let promoDiscount = 0;
  let appliedPromoCode: string | null = null;

  if (promo_code && String(promo_code).trim()) {
    if (payment_type === "prepay") {
      return NextResponse.json(
        {
          error: getPromoCodeErrorMessage("PROMO_WITH_PREPAY", requestLocale),
        },
        { status: 400 }
      );
    }
    if (payment_type === "installments") {
      return NextResponse.json(
        {
          error: getPromoCodeErrorMessage(
            "PROMO_WITH_INSTALLMENTS",
            requestLocale
          ),
        },
        { status: 400 }
      );
    }

    try {
      const { discount, promo } = await sqlCalculatePromoDiscount(
        normalizePromoCode(String(promo_code)),
        fullAmount
      );
      promoDiscount = discount;
      appliedPromoCode = promo.code;
    } catch (error) {
      const errCode =
        error instanceof Error ? error.message : "PROMO_NOT_FOUND";
      return NextResponse.json(
        { error: getPromoCodeErrorMessage(errCode, requestLocale) },
        { status: 400 }
      );
    }
  }

  const amountAfterPromo = Math.max(0, fullAmount - promoDiscount);

  if (gift_certificate_code && String(gift_certificate_code).trim()) {
    if (payment_type === "prepay" || payment_type === "installments") {
      const certErrorCode =
        payment_type === "installments" ? "CERT_WITH_INSTALLMENTS" : "CERT_WITH_PREPAY";
      return NextResponse.json(
        {
          error: getGiftCertificateErrorMessage(
            certErrorCode,
            requestLocale
          ),
        },
        { status: 400 }
      );
    }

    try {
      const normalizedCode = normalizeGiftCertificateCode(
        String(gift_certificate_code)
      );
      const { discount, certificate } = await sqlCalculateGiftCertificateDiscount(
        normalizedCode,
        amountAfterPromo,
        orderCurrency
      );
      certificateDiscount = discount;
      appliedCertificateCode = certificate.code;
    } catch (error) {
      const errCode =
        error instanceof Error ? error.message : "CERT_NOT_FOUND";
      return NextResponse.json(
        { error: getGiftCertificateErrorMessage(errCode, requestLocale) },
        { status: 400 }
      );
    }
  }

  const payableGoods = Math.max(0, amountAfterPromo - certificateDiscount);

  // Server-side shipping quote (international only)
  let shippingCost = 0;
  let shippingWeightGrams: number | null = null;
  let shippingCountry: string | null =
    typeof country_code === "string" ? country_code.toUpperCase() : null;

  if (delivery_method === "international_shipping" || (shippingCountry && shippingCountry !== "UA")) {
    const weightKeys = normalizedItems.map((item) => ({
      product_id: item.product_id,
      size: item.size,
    }));
    const dbWeights = await sqlGetProductSizeWeights(weightKeys);
    const weightMap = new Map(
      dbWeights.map((w) => [`${w.product_id}::${w.size}`, w.weight_grams])
    );
    const lines = normalizedItems.map((item) => ({
      quantity: item.quantity,
      weight_grams: weightMap.get(`${item.product_id}::${item.size}`) ?? null,
    }));
    const { totalGrams, missing } = sumCartWeightGrams(lines);
    const quote = await quoteShipping({
      countryCode: shippingCountry,
      deliveryMethod: delivery_method,
      weightGrams: totalGrams,
      currency: orderCurrency,
      missingWeights: missing,
    });
    if (quote.applicable) {
      shippingCost = quote.amount;
      shippingWeightGrams = quote.weight_grams;
      shippingCountry = quote.country_code;
    }
  }

  const payableBeforePrepay = payableGoods + shippingCost;
  const amountToPay = isPrepay ? 300 : payableBeforePrepay;

  const IS_DEV =
    process.env.DEV === "True" ||
    process.env.DEV === "true" ||
    process.env.DEV === "1";
  // Prepay must always go through Monobank as UAH (980)
  const isEuroForMono = !IS_DEV && orderCurrency === "EUR";
  const isUsdForMono = !IS_DEV && orderCurrency === "USD";
  const monoCurrencyCode = isUsdForMono ? 840 : isEuroForMono ? 978 : 980;
  const amountInMinorUnits = Math.round(amountToPay * 100);

  const shippingOrderFields = {
    shipping_cost: shippingCost,
    shipping_weight_grams: shippingWeightGrams,
    shipping_country: shippingCountry,
  };

  const orderLocale = typeof locale === "string" ? locale : null;
  const localePath =
    orderLocale === "uk" || orderLocale === "de" || orderLocale === "en"
      ? `/${orderLocale}`
      : "";

  const orderItemsPayload = normalizedItems.map(
    ({ product_id, size, quantity, price, color }) => ({
      product_id,
      size,
      quantity,
      price,
      color,
    })
  );

  const resolvedPaymentType =
    amountToPay <= 0 && appliedCertificateCode
      ? "certificate"
      : amountToPay <= 0 && appliedPromoCode
        ? "full"
        : payment_type;

  if (
    amountToPay <= 0 &&
    (appliedCertificateCode || appliedPromoCode)
  ) {
    const invoiceId = crypto.randomUUID();
    await sqlPostOrder({
      customer_name,
      phone_number,
      email,
      delivery_method,
      city,
      post_office,
      comment,
      payment_type: resolvedPaymentType,
      invoice_id: invoiceId,
      payment_status: "pending",
      currency: orderCurrency,
      locale: orderLocale,
      gift_certificate_code: appliedCertificateCode,
      certificate_discount: certificateDiscount,
      promo_code: appliedPromoCode,
      promo_discount: promoDiscount,
      ...shippingOrderFields,
      items: orderItemsPayload,
    });

    await sqlUpdatePaymentStatus(invoiceId, "paid");
    await processPaidOrderNotifications(invoiceId);
    const paidOrder = await sqlGetOrderByInvoiceId(invoiceId);
    if (paidOrder) {
      await sendOrderTelegramNotification(paidOrder, invoiceId, 0);
    }

    return NextResponse.json({
      paidByCertificate: true,
      invoiceId,
    });
  }

    console.log("[POST /api/orders] Amount calculation:", {
      fullAmount,
      certificateDiscount,
      shippingCost,
      amountToPay,
      amountInMinorUnits,
      payment_type,
      currency,
      isEuroSelected,
      isEuroForMono,
      DEV: process.env.DEV,
    });

    const basketOrder = normalizedItems.map((item) => ({
      name: item.color ? `${item.product_name} (${item.color})` : item.product_name,
      qty: item.quantity,
      sum: Math.round(item.price * item.quantity * 100),
      total: Math.round(item.price * item.quantity * 100),
      unit: "шт.",
      code: item.color
        ? `${item.product_id}-${item.size}-${item.color}`
        : `${item.product_id}-${item.size}`,
    }));

    if (shippingCost > 0) {
      basketOrder.push({
        name: "Shipping / Доставка",
        qty: 1,
        sum: Math.round(shippingCost * 100),
        total: Math.round(shippingCost * 100),
        unit: "шт.",
        code: "shipping",
      });
    }

    const reference = crypto.randomUUID();
    console.log("[POST /api/orders] Generated reference:", reference);

    // ✅ Створення інвойсу Monobank

    // NOTE: Monobank webhooks must be able to reach your server from the public internet.
    // If you use "localhost" in webHookUrl, Monobank cannot call it unless you tunnel (e.g. with ngrok).
    // Use your public domain or a tunnel URL for webHookUrl and redirectUrl.

    // For local development, set up a tunnel (e.g. ngrok) and use its URL here:
    // const PUBLIC_URL = process.env.NEXT_PUBLIC_PUBLIC_URL || "http://localhost:3000";
    // Example: "https://abc123.ngrok.app"

    // Use NEXT_PUBLIC_PUBLIC_URL (recommended) or PUBLIC_URL for compatibility
    // Recommended: Set NEXT_PUBLIC_PUBLIC_URL in your .env file
    const PUBLIC_URL =
      process.env.NEXT_PUBLIC_PUBLIC_URL || 
      process.env.PUBLIC_URL || 
      "https://charsua.com";
    
    console.log("[POST /api/orders] PUBLIC_URL:", PUBLIC_URL);
    console.log("[POST /api/orders] MONO_TOKEN exists:", !!process.env.NEXT_PUBLIC_MONO_TOKEN);

    // ==========================
    // PayPal full payment flow
    // ==========================
    if (payment_type === "paypal_full") {
      console.log("[POST /api/orders] Using PayPal full payment flow");

      const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
      const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
      const env = process.env.PAYPAL_ENV || "sandbox";

      if (!clientId || !clientSecret) {
        console.error("[POST /api/orders] PayPal keys missing");
        return NextResponse.json(
          {
            error:
              "На жаль, наразі ми не можемо створити посилання на оплату PayPal. Будь ласка, спробуйте пізніше або оберіть інший спосіб оплати.",
          },
          { status: 500 }
        );
      }

      const paypalBaseUrl =
        env === "live"
          ? "https://api-m.paypal.com"
          : "https://api-m.sandbox.paypal.com";

      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
        "base64"
      );

      const tokenRes = await fetch(`${paypalBaseUrl}/v1/oauth2/token`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      });

      if (!tokenRes.ok) {
        const err = await tokenRes.text();
        console.error("[POST /api/orders] PayPal token error:", err);
        return NextResponse.json(
          {
            error:
              "На жаль, наразі ми не можемо створити посилання на оплату PayPal. Будь ласка, спробуйте пізніше або оберіть інший спосіб оплати.",
          },
          { status: 500 }
        );
      }

      const tokenData = await tokenRes.json();
      const accessToken = tokenData.access_token as string;

      const paypalOrderBody = {
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: reference,
            amount: {
              currency_code: isUsdSelected
                ? "USD"
                : isEuroSelected
                  ? "EUR"
                  : "UAH",
              value: amountToPay.toFixed(2),
            },
          },
        ],
        application_context: {
          brand_name: "CHARS",
          landing_page: "NO_PREFERENCE",
          user_action: "PAY_NOW",
          return_url: `${PUBLIC_URL}${localePath}/payment/status`,
          cancel_url: `${PUBLIC_URL}${localePath}/final`,
        },
      };

      console.log(
        "[POST /api/orders] Creating PayPal order with body:",
        JSON.stringify(paypalOrderBody, null, 2)
      );

      const orderRes = await fetch(`${paypalBaseUrl}/v2/checkout/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(paypalOrderBody),
      });

      const orderData = await orderRes.json();
      console.log(
        "[POST /api/orders] PayPal order response:",
        JSON.stringify(orderData, null, 2)
      );

      if (!orderRes.ok) {
        console.error("[POST /api/orders] PayPal order error:", orderData);
        return NextResponse.json(
          {
            error:
              "На жаль, наразі ми не можемо створити посилання на оплату PayPal. Будь ласка, спробуйте пізніше або оберіть інший спосіб оплати.",
            details: orderData,
          },
          { status: 500 }
        );
      }

      const paypalOrderId = orderData.id as string | undefined;
      const approveUrl: string | undefined = Array.isArray(orderData.links)
        ? orderData.links.find((l: { rel?: string }) => l.rel === "approve")
            ?.href
        : undefined;

      if (!paypalOrderId || !approveUrl) {
        console.error("[POST /api/orders] Missing PayPal approve URL or id");
        return NextResponse.json(
          {
            error:
              "На жаль, наразі ми не можемо створити посилання на оплату PayPal. Будь ласка, спробуйте пізніше або оберіть інший спосіб оплати.",
          },
          { status: 500 }
        );
      }

      console.log("[POST /api/orders] Saving PayPal order to database...");
      await sqlPostOrder({
        customer_name,
        phone_number,
        email,
        delivery_method,
        city,
        post_office,
        comment,
        payment_type,
        invoice_id: paypalOrderId,
        payment_status: "pending",
        currency: orderCurrency,
        locale: typeof locale === "string" ? locale : null,
        gift_certificate_code: appliedCertificateCode,
        certificate_discount: certificateDiscount,
        promo_code: appliedPromoCode,
        promo_discount: promoDiscount,
        ...shippingOrderFields,
        items: normalizedItems.map(
          ({ product_id, size, quantity, price, color }) => ({
            product_id,
            size,
            quantity,
            price,
            color,
          })
        ),
      });
      console.log("[POST /api/orders] PayPal order saved to database");

      console.log("[POST /api/orders] Returning PayPal approve URL");
      console.log("=".repeat(50));

      return NextResponse.json({
        invoiceUrl: approveUrl,
        invoiceId: paypalOrderId,
      });
    }

    // ==========================
    // Monobank Покупка частинами
    // ==========================
    if (payment_type === "installments") {
      if (orderCurrency !== "UAH") {
        return NextResponse.json(
          {
            error:
              requestLocale === "en"
                ? "Installments are available only for orders in UAH."
                : requestLocale === "de"
                  ? "Ratenzahlung ist nur für Bestellungen in UAH verfügbar."
                  : "Покупка частинами доступна лише для замовлень у гривні.",
          },
          { status: 400 }
        );
      }

      if (!isChastConfigured()) {
        return NextResponse.json(
          { error: buildChastFriendlyError(new Error("CHAST_CONFIG_MISSING"), requestLocale) },
          { status: 500 }
        );
      }

      const partsCount = Number(installment_parts_count);
      if (!Number.isFinite(partsCount) || !isValidInstallmentPartsCount(partsCount)) {
        return NextResponse.json(
          {
            error: buildChastFriendlyError(new Error("CHAST_INVALID_PARTS"), requestLocale),
          },
          { status: 400 }
        );
      }

      const chastPublicUrl = getPublicUrl().replace(/\/$/, "");
      const chastProducts = normalizedItems.map((item) => ({
        name: item.color
          ? `${item.product_name} (${item.color})`
          : item.product_name,
        count: item.quantity,
        sum: Math.round(item.price * item.quantity * 100) / 100,
      }));
      if (shippingCost > 0) {
        chastProducts.push({
          name: "Shipping / Доставка",
          count: 1,
          sum: Math.round(shippingCost * 100) / 100,
        });
      }

      console.log("[POST /api/orders] Creating Chast order for:", reference);

      let chastOrderId: string;
      try {
        const chastResult = await createChastOrder({
          storeOrderId: reference,
          clientPhone: phone_number,
          totalSum: payableBeforePrepay,
          products: chastProducts,
          resultCallback: `${chastPublicUrl}/api/mono-chast-callback`,
          partsCount,
        });
        chastOrderId = chastResult.orderId;
      } catch (chastError) {
        console.error("[POST /api/orders] Chast order error:", chastError);
        return NextResponse.json(
          {
            error: buildChastFriendlyError(chastError, requestLocale),
            details:
              chastError instanceof Error ? chastError.message : "Unknown error",
          },
          { status: 500 }
        );
      }

      await sqlPostOrder({
        customer_name,
        phone_number,
        email,
        delivery_method,
        city,
        post_office,
        comment,
        payment_type,
        invoice_id: chastOrderId,
        payment_reference: reference,
        payment_status: "pending",
        currency: orderCurrency,
        locale: orderLocale,
        gift_certificate_code: appliedCertificateCode,
        certificate_discount: certificateDiscount,
        promo_code: appliedPromoCode,
        promo_discount: promoDiscount,
        ...shippingOrderFields,
        items: orderItemsPayload,
      });

      const statusUrl = `${chastPublicUrl}${localePath}/payment/status?invoiceId=${encodeURIComponent(chastOrderId)}&type=installments`;

      console.log("[POST /api/orders] Chast order created:", {
        chastOrderId,
        statusUrl,
      });

      return NextResponse.json({
        installmentsFlow: true,
        invoiceId: chastOrderId,
        invoiceUrl: statusUrl,
        paymentRef: reference,
      });
    }

    // ==========================
    // Monobank flow (default)
    // ==========================

    const invoicePayload = {
      amount: amountInMinorUnits,
      // Якщо DEV=True, завжди гривня (980)
      ccy: monoCurrencyCode,
      merchantPaymInfo: {
        reference,
        destination: "Оплата замовлення",
        comment: comment || "Оплата замовлення",
        basketOrder,
      },
      redirectUrl: `${PUBLIC_URL.replace(/\/$/, "")}${localePath}/payment/status?ref=${encodeURIComponent(reference)}`,
      successUrl: `${PUBLIC_URL.replace(/\/$/, "")}${localePath}/payment/status?ref=${encodeURIComponent(reference)}&payment=success`,
      failUrl: `${PUBLIC_URL.replace(/\/$/, "")}${localePath}/payment/status?ref=${encodeURIComponent(reference)}&payment=failed`,
      webHookUrl: `${PUBLIC_URL}/api/mono-webhook`,
      validity: 3600,
      paymentType: "debit",
    };
    
    console.log("[POST /api/orders] Creating invoice with payload:", JSON.stringify(invoicePayload, null, 2));

    const monoRes = await fetch(
      "https://api.monobank.ua/api/merchant/invoice/create",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Token": process.env.NEXT_PUBLIC_MONO_TOKEN!,
        },
        body: JSON.stringify(invoicePayload),
      }
    );
    
    console.log("[POST /api/orders] Monobank response status:", monoRes.status);
    console.log("[POST /api/orders] Monobank response ok:", monoRes.ok);

    const invoiceData = await monoRes.json();
    console.log("[POST /api/orders] Invoice data response:", JSON.stringify(invoiceData, null, 2));
    
    if (!monoRes.ok) {
      console.error("[POST /api/orders] Monobank error:", invoiceData);
      return NextResponse.json(
        { error: "На жаль, наразі ми не можемо створити рахунок для оплати. Будь ласка, спробуйте через кілька хвилин або зв'яжіться з нашою службою підтримки.", details: invoiceData },
        { status: 500 }
      );
    }

    const { invoiceId, pageUrl } = invoiceData;
    
    console.log("[POST /api/orders] Extracted from invoice data:", {
      invoiceId,
      pageUrl,
    });

    // ✅ Зберігання замовлення у БД (статус "pending" - ще не оплачено)
    console.log("[POST /api/orders] Saving order to database...");
    await sqlPostOrder({
      customer_name,
      phone_number,
      email,
      delivery_method,
      city,
      post_office,
      comment,
      payment_type,
      invoice_id: invoiceId,
      payment_reference: reference,
      payment_status: "pending", // замовлення створено, але ще не оплачено
      currency: orderCurrency,
      locale: orderLocale,
      gift_certificate_code: appliedCertificateCode,
      certificate_discount: certificateDiscount,
      promo_code: appliedPromoCode,
      promo_discount: promoDiscount,
      ...shippingOrderFields,
      items: orderItemsPayload,
    });
    console.log("[POST /api/orders] Order saved to database successfully");

    // ✅ НЕ відправляємо в Telegram поки не оплачено
    // Telegram повідомлення буде відправлено в webhook після успішної оплати
    
    console.log("[POST /api/orders] Returning response with:", {
      invoiceUrl: pageUrl,
      invoiceId: invoiceId,
    });

    console.log("[POST /api/orders] Successfully completed order creation");
    console.log("=".repeat(50));
    
    return NextResponse.json({
      invoiceUrl: pageUrl,
      invoiceId,
      paymentRef: reference,
    });
  } catch (error) {
    console.error("[POST /api/orders] ERROR occurred:", error);
    console.error("[POST /api/orders] Error details:", {
      message: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    });
    console.log("=".repeat(50));
    
    const errorMessage = error instanceof Error 
      ? error.message.includes("[POST /api/orders]")
        ? error.message.replace("[POST /api/orders] ", "")
        : error.message
      : "На жаль, сталася неочікувана помилка";
    
    // Перевіряємо тип помилки та надаємо дружнє повідомлення, локалізоване за requestLocale
    const buildFriendlyMessage = (
      locale: string | null,
      type: "generic" | "noStock"
    ): string => {
      const lang = locale === "de" || locale === "en" ? locale : "uk";

      if (type === "noStock") {
        if (lang === "de") {
          return "Leider ist einer der Artikel in Ihrer Bestellung nicht mehr auf Lager. Bitte überprüfen Sie Ihren Warenkorb und aktualisieren Sie die Bestellung. Wenn Sie Fragen haben, schreiben Sie uns – wir finden gerne eine Alternative! ✨";
        }
        if (lang === "en") {
          return "Unfortunately, one of the items in your order is no longer in stock. Please check your cart and update the order. If you still have questions, write to us — we will help you find an alternative! ✨";
        }
        // uk
        return "На жаль, одного з товарів у вашому замовленні більше немає в наявності. Будь ласка, перевірте кошик та оновіть замовлення. Якщо питання залишаються, напишіть нам — підберемо альтернативу! ✨";
      }

      // generic
      if (lang === "de") {
        return "Es tut uns leid, aber bei der Verarbeitung Ihrer Bestellung ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut oder kontaktieren Sie uns – wir helfen Ihnen gerne! 💪";
      }
      if (lang === "en") {
        return "We’re sorry, but something went wrong while processing your order. Please try again or contact us — we’ll be happy to help! 💪";
      }
      // uk
      return "Нам шкода, але щось пішло не так під час обробки вашого замовлення. Будь ласка, спробуйте ще раз або зв'яжіться з нами — ми обов'язково допоможемо! 💪";
    };

    const friendlyMessage = errorMessage.includes("Недостатньо товару")
      ? buildFriendlyMessage(requestLocale, "noStock")
      : buildFriendlyMessage(requestLocale, "generic");
    
    return NextResponse.json(
      { error: friendlyMessage, details: errorMessage },
      { status: 500 }
    );
  }
}
