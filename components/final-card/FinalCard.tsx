"use client";

import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useAppContext } from "@/lib/GeneralProvider";
import { useBasket } from "@/lib/BasketProvider";
import Image from "next/image";
import Link from "next/link";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/navigation";
import { Mousewheel } from "swiper/modules";
import "swiper/css/scrollbar";
import FormField, { validators } from "@/components/shared/FormField";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { trackFbq, trackFbqPurchase } from "@/lib/fbq";
import { trackAnalyticsEvent } from "@/lib/analyticsTrack";
import BasketCrossSell from "@/components/basket/BasketCrossSell";
import { getAvailableInstallmentParts } from "@/lib/chastConfig";
import {
  currencySymbol,
  resolveEffectiveCurrency,
  resolveItemPrice,
  type SiteCurrency,
} from "@/lib/currency";

const INSTALLMENT_PARTS_OPTIONS = getAvailableInstallmentParts();

const COUNTRY_OPTIONS = [
  { code: "UA", uk: "Україна", en: "Ukraine", de: "Ukraine" },
  { code: "PL", uk: "Польща", en: "Poland", de: "Polen" },
  { code: "MD", uk: "Молдова", en: "Moldova", de: "Moldau" },
  { code: "DE", uk: "Німеччина", en: "Germany", de: "Deutschland" },
  { code: "CZ", uk: "Чехія", en: "Czech Republic", de: "Tschechien" },
  { code: "SK", uk: "Словаччина", en: "Slovakia", de: "Slowakei" },
  { code: "RO", uk: "Румунія", en: "Romania", de: "Rumänien" },
  { code: "HU", uk: "Угорщина", en: "Hungary", de: "Ungarn" },
  { code: "IT", uk: "Італія", en: "Italy", de: "Italien" },
  { code: "ES", uk: "Іспанія", en: "Spain", de: "Spanien" },
  { code: "FR", uk: "Франція", en: "France", de: "Frankreich" },
  { code: "GB", uk: "Велика Британія", en: "United Kingdom", de: "Vereinigtes Königreich" },
  { code: "US", uk: "США", en: "USA", de: "USA" },
  { code: "CA", uk: "Канада", en: "Canada", de: "Kanada" },
  { code: "AE", uk: "ОАЕ", en: "United Arab Emirates", de: "Vereinigte Arabische Emirate" },
  { code: "TR", uk: "Туреччина", en: "Turkey", de: "Türkei" },
  { code: "OTHER", uk: "Інша країна", en: "Other country", de: "Anderes Land" },
] as const;

// interface Product {
//   id: number;
//   name: string;
//   description: string;
//   price: number;
//   created_at: Date;
//   sizes: { size: string }[];
//   top_sale?: boolean;
//   limited_edition?: boolean;
//   season?: string;
//   category_name?: string;
// }

export default function FinalCard() {
  // GENERAL
  const { isDark } = useAppContext();
  const { items, updateQuantity, removeItem, clearBasket, currency } = useBasket();
  const searchParams = useSearchParams();
  const { locale, messages, withLocalePath } = useI18n();
  const effectiveBasketCurrency = resolveEffectiveCurrency(currency, locale);

  // CUSTOMER
  const [customerName, setCustomerName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState("nova_poshta_branch");
  const [city, setCity] = useState("");
  const [postOffice, setPostOffice] = useState("");
  // Auto-fill showroom address when selected
  useEffect(() => {
    if (deliveryMethod === "showroom_pickup") {
      setCity("Київ");
      setPostOffice("Самовивіз: вул. Костянтинівська, 21 (13:00–19:00)");
    } else {
      // Для способів Нової пошти не фіксуємо місто за замовчуванням
      setCity("");
      setPostOffice("");
    }
  }, [deliveryMethod]);

  // Meta Pixel: InitiateCheckout — користувач перейшов на сторінку оформлення (один раз за візит)
  const initiateCheckoutSent = useRef(false);
  useEffect(() => {
    if (initiateCheckoutSent.current || !items.length) return;
    initiateCheckoutSent.current = true;
    const value = items.reduce(
      (sum, item) =>
        sum +
        resolveItemPrice(
          effectiveBasketCurrency,
          item.price,
          item.price_eur,
          item.price_usd
        ) *
          item.quantity,
      0
    );
    const numItems = items.reduce((s, i) => s + i.quantity, 0);
    const rounded = Math.round(value * 100) / 100;
    trackFbq("InitiateCheckout", {
      value: rounded,
      currency: effectiveBasketCurrency,
      content_ids: items.map((i) => String(i.id)),
      content_type: "product",
      num_items: numItems,
    });
    trackAnalyticsEvent({
      event_type: "initiate_checkout",
      quantity: numItems,
      value: rounded,
      currency: effectiveBasketCurrency,
      locale,
      meta: {
        content_ids: items.map((i) => i.id),
      },
    });
  }, [items, effectiveBasketCurrency, locale]);

  const [comment, setComment] = useState("");
  const [paymentType, setPaymentType] = useState<
    "" | "full" | "prepay" | "installments"
  >("full");
  const [installmentPartsCount, setInstallmentPartsCount] = useState<number>(
    INSTALLMENT_PARTS_OPTIONS[0] ?? 3
  );
  const [giftCertificateInput, setGiftCertificateInput] = useState("");
  const [appliedCertificateCode, setAppliedCertificateCode] = useState<string | null>(null);
  const [certificateDiscount, setCertificateDiscount] = useState(0);
  const [certificateMessage, setCertificateMessage] = useState<string | null>(null);
  const [isApplyingCertificate, setIsApplyingCertificate] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoDiscountPercent, setPromoDiscountPercent] = useState(0);
  const [promoMessage, setPromoMessage] = useState<string | null>(null);
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);
  const [countryCode, setCountryCode] = useState<string>("UA");
  const [countryName, setCountryName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [shippingCost, setShippingCost] = useState(0);
  const [shippingWeightGrams, setShippingWeightGrams] = useState(0);
  const [shippingApplicable, setShippingApplicable] = useState(false);
  const [shippingMissingWeights, setShippingMissingWeights] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<{
    items: typeof items;
    orderCurrency: SiteCurrency;
    customer: {
      name: string;
      email?: string;
      phone: string;
      city: string;
      postOffice: string;
      comment?: string;
      paymentType: string;
    };
  } | null>(null);

  const isUkraineShipping = countryCode === "UA";

  // Keep delivery method in sync with country:
  // - For Ukraine: default to Nova Poshta branch if current метод не підходить
  // - For other countries: only international shipping is available
  useEffect(() => {
    if (isUkraineShipping) {
      if (!deliveryMethod.startsWith("nova_poshta") && deliveryMethod !== "showroom_pickup") {
        setDeliveryMethod("nova_poshta_branch");
      }
    } else {
      if (deliveryMethod !== "international_shipping") {
        setDeliveryMethod("international_shipping");
      }
      if (paymentType === "prepay" || paymentType === "installments") {
        setPaymentType("full");
      }
    }
  }, [isUkraineShipping, deliveryMethod, paymentType]);

  // Prepay / installments are UAH-only
  useEffect(() => {
    if (
      (effectiveBasketCurrency === "EUR" || effectiveBasketCurrency === "USD") &&
      (paymentType === "prepay" || paymentType === "installments")
    ) {
      setPaymentType("full");
    }
  }, [effectiveBasketCurrency, paymentType]);

  const getCartTotal = () =>
    items.reduce((total, item) => {
      const rawItemPrice =
        resolveItemPrice(
          effectiveBasketCurrency,
          item.price,
          item.price_eur,
          item.price_usd
        );
      const itemPrice =
        typeof rawItemPrice === "string"
          ? parseFloat(rawItemPrice)
          : rawItemPrice;
      const discount = item.discount_percentage
        ? typeof item.discount_percentage === "string"
          ? parseFloat(item.discount_percentage)
          : item.discount_percentage
        : 0;
      const price =
        discount > 0 ? itemPrice * (1 - discount / 100) : itemPrice;
      return total + price * item.quantity;
    }, 0);

  const cartTotal = getCartTotal();

  const amountAfterPromo = () =>
    Math.max(0, cartTotal - promoDiscount);

  const goodsPayable = () =>
    Math.max(0, amountAfterPromo() - certificateDiscount);

  const payableTotal = () =>
    Math.max(0, goodsPayable() + (shippingApplicable ? shippingCost : 0));

  // International shipping quote from weight + country
  useEffect(() => {
    if (isUkraineShipping || items.length === 0) {
      setShippingCost(0);
      setShippingWeightGrams(0);
      setShippingApplicable(false);
      setShippingMissingWeights(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/shipping/quote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              country_code: countryCode,
              delivery_method: deliveryMethod,
              currency: effectiveBasketCurrency,
              items: items.map((item) => ({
                product_id: item.id,
                size: item.size,
                quantity: item.quantity,
                weight_grams: item.weight_grams ?? null,
              })),
            }),
          });
          const data = await res.json().catch(() => null);
          if (cancelled || !res.ok || !data?.quote) return;
          setShippingApplicable(Boolean(data.quote.applicable));
          setShippingCost(Number(data.quote.amount) || 0);
          setShippingWeightGrams(Number(data.quote.weight_grams) || 0);
          setShippingMissingWeights(Boolean(data.quote.missing_weights));
        } catch {
          if (!cancelled) {
            setShippingApplicable(false);
            setShippingCost(0);
          }
        }
      })();
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isUkraineShipping,
    countryCode,
    deliveryMethod,
    effectiveBasketCurrency,
    items,
  ]);

  const revalidateCertificateAgainstTotal = async (
    code: string,
    orderTotal: number
  ) => {
    const response = await fetch("/api/gift-certificates/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        order_total: orderTotal,
        currency: effectiveBasketCurrency,
        locale,
      }),
    });
    const data = await response.json();
    if (!data.valid) {
      setAppliedCertificateCode(null);
      setCertificateDiscount(0);
      setCertificateMessage(data.error || messages.checkout.errorGeneric);
      return;
    }
    setAppliedCertificateCode(data.code);
    setCertificateDiscount(Number(data.discount || 0));
    setCertificateMessage(null);
  };

  const applyPromoCode = async (
    codeRaw: string,
    options?: { silent?: boolean }
  ) => {
    const code = codeRaw.trim();
    if (!code) return false;
    if (!options?.silent) {
      setIsApplyingPromo(true);
      setPromoMessage(null);
      setError(null);
    }

    try {
      const total = getCartTotal();
      const response = await fetch("/api/promo-codes/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          order_total: total,
          locale,
        }),
      });
      const data = await response.json();

      if (!data.valid) {
        if (!options?.silent) {
          setAppliedPromoCode(null);
          setPromoDiscount(0);
          setPromoDiscountPercent(0);
          setPromoMessage(data.error || messages.checkout.errorGeneric);
        }
        return false;
      }

      const nextPromoDiscount = Number(data.discount || 0);
      setAppliedPromoCode(data.code);
      setPromoDiscount(nextPromoDiscount);
      setPromoDiscountPercent(Number(data.discount_percent || 0));
      setPromoMessage(null);
      if (paymentType === "prepay" || paymentType === "installments") {
        setPaymentType("full");
      }

      if (appliedCertificateCode) {
        await revalidateCertificateAgainstTotal(
          appliedCertificateCode,
          Math.max(0, total - nextPromoDiscount)
        );
      }
      return true;
    } catch {
      if (!options?.silent) {
        setPromoMessage(messages.checkout.errorNetwork);
      }
      return false;
    } finally {
      if (!options?.silent) {
        setIsApplyingPromo(false);
      }
    }
  };

  const handleApplyPromo = async () => {
    await applyPromoCode(promoCodeInput);
  };

  // Keep applied promo discount in sync when cart total changes
  useEffect(() => {
    if (!appliedPromoCode) return;
    void applyPromoCode(appliedPromoCode, { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only revalidate when cart/currency changes
  }, [cartTotal, effectiveBasketCurrency, appliedPromoCode]);

  const handleRemovePromo = () => {
    setAppliedPromoCode(null);
    setPromoDiscount(0);
    setPromoDiscountPercent(0);
    setPromoCodeInput("");
    setPromoMessage(null);
    if (appliedCertificateCode) {
      void revalidateCertificateAgainstTotal(
        appliedCertificateCode,
        getCartTotal()
      );
    }
  };

  const handleApplyCertificate = async () => {
    if (!giftCertificateInput.trim()) return;
    setIsApplyingCertificate(true);
    setCertificateMessage(null);
    setError(null);

    try {
      const response = await fetch("/api/gift-certificates/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: giftCertificateInput.trim(),
          order_total: amountAfterPromo(),
          currency: effectiveBasketCurrency,
          locale,
        }),
      });
      const data = await response.json();

      if (!data.valid) {
        setAppliedCertificateCode(null);
        setCertificateDiscount(0);
        setCertificateMessage(data.error || messages.checkout.errorGeneric);
        return;
      }

      setAppliedCertificateCode(data.code);
      setCertificateDiscount(Number(data.discount || 0));
      setCertificateMessage(null);
      if (paymentType === "prepay" || paymentType === "installments") {
        setPaymentType("full");
      }
    } catch {
      setCertificateMessage(messages.checkout.errorNetwork);
    } finally {
      setIsApplyingCertificate(false);
    }
  };

  const handleRemoveCertificate = () => {
    setAppliedCertificateCode(null);
    setCertificateDiscount(0);
    setGiftCertificateInput("");
    setCertificateMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    const needsCustomCountryName = !isUkraineShipping && countryCode === "OTHER";

    if (
      !customerName ||
      !phoneNumber ||
      !deliveryMethod ||
      !city ||
      (isUkraineShipping && !postOffice) ||
      (!isUkraineShipping &&
        ((needsCustomCountryName && !countryName.trim()) ||
          !postalCode.trim() ||
          !streetAddress.trim()))
    ) {
      setError(messages.checkout.errorRequiredFields);
      setLoading(false);
      return;
    }

    const trimmedName = customerName.trim();
    const nameParts = trimmedName.split(/\s+/);
    if (nameParts.length < 2) {
      setError(messages.checkout.errorFullName);
      setLoading(false);
      return;
    }

    if (items.length === 0) {
      setError(messages.checkout.errorCartEmpty);
      setLoading(false);
      return;
    }

    const checkoutCurrency: SiteCurrency =
      paymentType === "prepay" || paymentType === "installments"
        ? "UAH"
        : effectiveBasketCurrency;
    const getItemPrice = (item: (typeof items)[0]) =>
      resolveItemPrice(
        checkoutCurrency,
        item.price,
        item.price_eur,
        item.price_usd
      );

    // Формуємо товари для API у вибраній валюті (з урахуванням знижки)
    const apiItems = items.map((item) => {
      const rawItemPrice = getItemPrice(item);
      const itemPrice =
        typeof rawItemPrice === "string"
          ? parseFloat(rawItemPrice)
          : rawItemPrice;
      const discount = item.discount_percentage
        ? typeof item.discount_percentage === "string"
          ? parseFloat(item.discount_percentage)
          : item.discount_percentage
        : 0;
      const discountedPrice =
        discount > 0 ? itemPrice * (1 - discount / 100) : itemPrice;

      return {
        product_id: item.id,
        product_name: item.name,
        size: item.size,
        quantity: item.quantity,
        price: discountedPrice.toFixed(2),
        original_price: itemPrice,
        discount_percentage: discount || null,
        color: item.color || null,
      };
    });

    const fullAmount = getCartTotal();

    if (
      paymentType === "installments" &&
      !INSTALLMENT_PARTS_OPTIONS.includes(installmentPartsCount)
    ) {
      setError(messages.checkout.errorGeneric);
      setLoading(false);
      return;
    }

    try {
      const resolveCountryLabel = (code: string): string => {
        const found = COUNTRY_OPTIONS.find((c) => c.code === code);
        if (!found) return code || "International";
        if (locale === "en") return found.en;
        if (locale === "de") return found.de;
        return found.uk;
      };

      const shippingCountry = isUkraineShipping
        ? resolveCountryLabel("UA")
        : countryCode === "OTHER"
        ? countryName.trim() || "International"
        : resolveCountryLabel(countryCode);
      const apiCity = city;
      const apiPostOffice = isUkraineShipping
        ? postOffice
        : `Country: ${shippingCountry}; Postal code: ${postalCode.trim()}; Address: ${streetAddress.trim()}`;

      const requestBody = {
        customer_name: customerName,
        phone_number: phoneNumber,
        email: email || null,
        delivery_method: deliveryMethod,
        city: apiCity,
        post_office: apiPostOffice,
        comment,
        payment_type: paymentType,
        total_amount: fullAmount.toFixed(2),
        currency: checkoutCurrency,
        locale,
        country_code: isUkraineShipping ? "UA" : countryCode,
        items: apiItems,
        gift_certificate_code: appliedCertificateCode,
        promo_code: appliedPromoCode,
        installment_parts_count:
          paymentType === "installments" ? installmentPartsCount : undefined,
      };

      // Надсилаємо дані замовлення
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const data = await response.json();
        console.error("[FinalCard] Error response:", data);
        setError(data.error || messages.checkout.errorGeneric);
      } else {
        const data = await response.json();

        if (data.paidByCertificate) {
          localStorage.setItem("currentInvoiceId", data.invoiceId);
          window.location.href = withLocalePath(
            `/final?payment=success&invoiceId=${data.invoiceId}`
          );
          return;
        }

        const { invoiceUrl, invoiceId, installmentsFlow } = data;

        if (!invoiceUrl || !invoiceId) {
          console.error("[FinalCard] No invoice URL received!");
          setError(messages.checkout.errorNoInvoice);
          return;
        }

        localStorage.setItem(
          "submittedOrder",
          JSON.stringify({
            items,
            orderCurrency: effectiveBasketCurrency,
            customer: {
              name: customerName,
              email,
              phone: phoneNumber,
              city,
              postOffice,
              comment,
              paymentType,
            },
            invoiceId,
          })
        );

        localStorage.removeItem("currentInvoiceId");
        localStorage.removeItem("paymentSuccess");
        localStorage.setItem("currentInvoiceId", invoiceId);

        setSuccess(
          installmentsFlow
            ? messages.checkout.orderCreatedInstallments
            : messages.checkout.orderCreatedRedirecting
        );

        setTimeout(() => {
          window.location.href = invoiceUrl;
        }, installmentsFlow ? 1500 : 2000);
      }
    } catch (error) {
      console.error("[FinalCard] Network error:", error);
      setError(messages.checkout.errorNetwork);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const storedOrder = localStorage.getItem("submittedOrder");
    if (storedOrder) {
      setSubmittedOrder(JSON.parse(storedOrder));
    }

    const paymentSuccessFromQuery = searchParams.get("payment") === "success";
    const paymentSuccessFromStorage =
      typeof window !== "undefined" &&
      localStorage.getItem("paymentSuccess") === "true";
    const paymentSuccess = paymentSuccessFromQuery || paymentSuccessFromStorage;
    const paymentFailed = searchParams.get("payment") === "failed";
    const paymentPending = searchParams.get("payment") === "pending";
    const pendingInvoiceId =
      typeof window !== "undefined"
        ? localStorage.getItem("currentInvoiceId")
        : null;

    if (
      items.length === 0 &&
      storedOrder &&
      !paymentSuccess &&
      !paymentFailed &&
      !paymentPending &&
      !pendingInvoiceId
    ) {
      localStorage.removeItem("submittedOrder");
      setSubmittedOrder(null);
    }

    if (paymentFailed) {
      setError(messages.checkout.paymentFailedInstallments);
      localStorage.removeItem("currentInvoiceId");
    }

    if (paymentPending) {
      setSuccess(messages.checkout.paymentPendingInstallments);
    }
  }, [items.length, searchParams, messages.checkout.paymentFailedInstallments, messages.checkout.paymentPendingInstallments]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (searchParams.get("payment") === "success") return;
    if (localStorage.getItem("paymentSuccess") === "true") return;

    const invoiceId =
      searchParams.get("invoiceId") || localStorage.getItem("currentInvoiceId");
    if (!invoiceId) return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 200;

    const pollPaymentStatus = async () => {
      if (cancelled || attempts >= maxAttempts) return;
      attempts += 1;

      try {
        const response = await fetch(`/api/orders/status/${invoiceId}`);
        const data = await response.json();

        if (cancelled) return;

        if (response.ok && data.payment_status === "paid") {
          const url = new URL(window.location.href);
          url.pathname = withLocalePath("/final");
          url.search = `?payment=success&invoiceId=${encodeURIComponent(invoiceId)}`;
          window.location.replace(url.toString());
          return;
        }

        if (response.ok && data.payment_status === "canceled") {
          setError(messages.checkout.paymentFailedInstallments);
          localStorage.removeItem("currentInvoiceId");
          return;
        }
      } catch (pollError) {
        console.error("[FinalCard] Installments status poll failed:", pollError);
      }

      if (!cancelled && attempts < maxAttempts) {
        window.setTimeout(pollPaymentStatus, 3000);
      }
    };

    pollPaymentStatus();

    return () => {
      cancelled = true;
    };
  }, [
    searchParams,
    withLocalePath,
    messages.checkout.paymentFailedInstallments,
  ]);

  // Purchase + UI після оплати: спочатку fbq Purchase, потім replaceState (інакше зміна searchParams
  // обриває fetch через cleanup попереднього ефекту — подія не відправлялась).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (searchParams.get("payment") !== "success") return;
    const invoiceId = searchParams.get("invoiceId");
    if (!invoiceId) return;

    const g = globalThis as typeof globalThis & {
      __charsFbqPurchaseDone?: Set<string>;
    };
    const done = (g.__charsFbqPurchaseDone ??= new Set<string>());

    let cancelled = false;
    void (async () => {
      try {
        if (!done.has(invoiceId)) {
          const res = await fetch(
            `/api/orders/invoice/${encodeURIComponent(invoiceId)}`
          );
          if (res.ok) {
            const order: {
              id: number;
              currency?: string | null;
              items: Array<{
                product_name: string;
                quantity: number;
                price: number | string;
              }>;
            } = await res.json();
            if (cancelled) return;
            trackFbqPurchase(order);
            done.add(invoiceId);
          }
        }
      } catch (err: unknown) {
        console.error("[FinalCard] Purchase tracking:", err);
      }

      if (cancelled) return;

      setSuccess(messages.checkout.paymentSuccess);
      clearBasket();
      localStorage.setItem("paymentSuccess", "true");
      localStorage.removeItem("currentInvoiceId");

      const url = new URL(window.location.href);
      url.searchParams.delete("payment");
      url.searchParams.delete("invoiceId");
      window.history.replaceState({}, "", url.pathname + url.search);
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, clearBasket, messages.checkout.paymentSuccess]);

  // POST OFFICE
  const [cities, setCities] = useState<string[]>([]); // Available cities
  const [postOffices, setPostOffices] = useState<string[]>([]); // Available post offices
  const [loadingCities, setLoadingCities] = useState<boolean>(false); // Loading state for cities
  const [loadingPostOffices, setLoadingPostOffices] = useState<boolean>(false); // Loading state for post offices
  const [filteredCities, setFilteredCities] = useState<string[]>([]); // Filtered cities list for autocomplete
  const [filteredPostOffices, setFilteredPostOffices] = useState<string[]>([]); // Filtered post offices list for autocomplete
  const [cityListVisible, setCityListVisible] = useState(false);
  const [postOfficeListVisible, setPostOfficeListVisible] = useState(false);
  // Removed unused state variables and related useEffect hooks for region/district

  useEffect(() => {
    // Fetch available cities when delivery method changes to Nova Poshta
    if (deliveryMethod.startsWith("nova_poshta")) {
      setLoadingCities(true);

      fetch("https://api.novaposhta.ua/v2.0/json/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.NEXT_PUBLIC_NOVA_POSHTA_API_KEY,
          modelName: "AddressGeneral",
          calledMethod: "getCities",
          methodProperties: {
            FindByString: city,
            limit: 20,
          },
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          console.log("City fetch response", data); // ✅ Add this
          if (data.success) {
            const cityData = data.data || [];
            setCities(
              cityData.map((c: { Description: string }) => c.Description)
            );
          } else {
            setCities([]);
            setError(messages.checkout.errorCitiesGeneric);
          }
        })
        .catch((err) => {
          console.error("Fetch error:", err);
          setError(messages.checkout.errorCitiesNetwork);
        })
        .finally(() => {
          setLoadingCities(false);
        });
    } else if (deliveryMethod == "ukrposhta") {
      setLoadingCities(true);

      // Fetch cities with `fetch`
      fetch("https://api.novaposhta.ua/v2.0/json/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apiKey: process.env.NEXT_PUBLIC_NOVA_POSHTA_API_KEY,
          modelName: "AddressGeneral",
          calledMethod: "getCities",
          methodProperties: {
            FindByString: city, // Replace with a dynamic city string if necessary
            limit: 20,
          },
        }),
      })
        .then((response) => response.json())
        .then((data) => {
          const cityData = data.data || [];
          setCities(
            cityData.map((city: { Description: unknown }) => city.Description)
          );
          // console.log(data);
        })
        .catch(() => {
          console.error("Error fetching cities");
          setError(messages.checkout.errorCitiesGeneric);
        })
        .finally(() => {
          setLoadingCities(false);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryMethod]);

  useEffect(() => {
    // Filter and sort the cities based on the current input
    const filtered = cities.filter((cityOption) =>
      cityOption.toLowerCase().includes(city.toLowerCase())
    );

    // Sort: exact matches first, then starts with, then contains
    const sorted = filtered.sort((a, b) => {
      const aLower = a.toLowerCase();
      const bLower = b.toLowerCase();
      const searchLower = city.toLowerCase();

      // Exact match
      if (aLower === searchLower) return -1;
      if (bLower === searchLower) return 1;

      // Starts with
      const aStarts = aLower.startsWith(searchLower);
      const bStarts = bLower.startsWith(searchLower);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;

      // Alphabetical for remaining
      return a.localeCompare(b);
    });

    setFilteredCities(sorted);
  }, [city, cities]); // Re-filter cities whenever `city` or `cities` changes

  useEffect(() => {
    // Fetch available post offices when a city is selected
    if (city) {
      setLoadingPostOffices(true);

      // Fetch post offices with `fetch`
      fetch("https://api.novaposhta.ua/v2.0/json/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apiKey: process.env.NEXT_PUBLIC_NOVA_POSHTA_API_KEY, // Replace with your actual API Key
          modelName: "AddressGeneral",
          calledMethod: "getWarehouses",
          methodProperties: {
            CityName: city, // Use the selected city
            FindByString: postOffice,
            limit: 20,
          },
        }),
      })
        .then((response) => response.json())
        .then((data) => {
          const postOfficeData = data.data || [];
          setPostOffices(
            postOfficeData.map(
              (post: { Description: unknown }) => post.Description
            )
          );
          // console.log(data);
        })
        .catch(() => {
          console.error("Error fetching post offices");
          setError(messages.checkout.errorWarehousesGeneric);
        })
        .finally(() => {
          setLoadingPostOffices(false);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  useEffect(() => {
    // Filter and sort the post offices based on the current input
    const filtered = postOffices.filter((postOfficeOption) =>
      postOfficeOption.toLowerCase().includes(postOffice.toLowerCase())
    );

    // Sort: exact matches first, then starts with, then contains
    const sorted = filtered.sort((a, b) => {
      const aLower = a.toLowerCase();
      const bLower = b.toLowerCase();
      const searchLower = postOffice.toLowerCase();

      // Exact match
      if (aLower === searchLower) return -1;
      if (bLower === searchLower) return 1;

      // Starts with
      const aStarts = aLower.startsWith(searchLower);
      const bStarts = bLower.startsWith(searchLower);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;

      // Alphabetical for remaining
      return a.localeCompare(b);
    });

    setFilteredPostOffices(sorted);
  }, [postOffice, postOffices]); // Re-filter post offices whenever `postOffice` or `postOffices` changes

  const handleCityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCity(e.target.value);
    setCityListVisible(true); // Show the city list while typing
  };

  const handlePostOfficeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPostOffice(e.target.value);
    setPostOfficeListVisible(true); // Show the post office list while typing
  };

  const handleCitySelect = (cityOption: string) => {
    setCity(cityOption);
    setCityListVisible(false); // Hide the city list after selecting an option
  };

  const handlePostOfficeSelect = (postOfficeOption: string) => {
    setPostOffice(postOfficeOption);
    setPostOfficeListVisible(false); // Hide the post office list after selecting an option
  };

  // STATE
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // ⬇️ When order is completed - show order details only after successful payment
  const paymentSuccessFromQuery = searchParams.get("payment") === "success";
  const paymentSuccessFromStorage = typeof window !== "undefined" && localStorage.getItem("paymentSuccess") === "true";
  const paymentSuccess = paymentSuccessFromQuery || paymentSuccessFromStorage;
  
  if (items.length == 0 && submittedOrder && paymentSuccess) {
    const { items: orderItems, customer } = submittedOrder;
    const orderCurrency: SiteCurrency =
      submittedOrder.orderCurrency ??
      resolveEffectiveCurrency(null, locale);
    const summarySymbol = currencySymbol(orderCurrency);
    const getSummaryPrice = (item: (typeof orderItems)[0]) =>
      resolveItemPrice(
        orderCurrency,
        item.price,
        item.price_eur,
        item.price_usd
      );

    return (
      <section className="site-shell site-px py-10 flex flex-col items-center gap-10">
        {/* Heading */}
        <div className="text-center">
          <h1 className="text-5xl sm:text-6xl font-normal leading-tight">
            <span className="text-stone-500">
              {messages.checkout.summaryThankYouLine1}{" "}
            </span>
            <span className="">{messages.checkout.summaryThankYouLine2}</span>
          </h1>
        </div>

        {/* Layout container */}
        <div className="flex flex-col md:flex-row justify-around gap-10 w-full">
          {/* Vertical Swiper */}
          <div className="w-full md:w-1/2 h-[450px]">
            <Swiper
              direction="vertical"
              modules={[Mousewheel]}
              mousewheel
              spaceBetween={0}
              slidesPerView={2.5}
              className="h-full"
            >
              {orderItems.map((item, idx) => {
                const displayPrice = getSummaryPrice(item);
                return (
                <SwiperSlide key={`${item.id}-${item.size}-${idx}`}>
                  <div className="flex gap-4 items-start p-4 border border-stone-200 rounded">
                    {item.imageUrl ? (
                      <div className="relative w-20 h-28">
                        <Image
                          src={`/api/images/${item.imageUrl}`}
                          alt={item.name}
                          width={80}
                          height={112}
                          className="object-cover rounded"
                        />
                      </div>
                    ) : (
                      <div className="w-20 h-28 bg-gray-200 rounded flex items-center justify-center">
                        <span className="text-gray-400 text-xs">
                          {messages.product.imagePlaceholder}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col flex-1 gap-1">
                      <div className="text-base ">
                        {item.name}
                      </div>
                      <div className="text-base  font-['Helvetica']">
                        {item.size}
                      </div>
                      {item.color && (
                        <div className="text-base font-['Helvetica']">
                          {messages.product.colorLabel}:{" "}
                          {messages.catalog.colorNames[item.color] || item.color}
                        </div>
                      )}
                      <div className="text-base  font-['Helvetica']">
                        {messages.checkout.itemQtyLabel}: {item.quantity}x
                      </div>
                      <div className="text-base text-zinc-600 font-['Helvetica']">
                        {item.discount_percentage ? (
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#072a6b]">
                              {(
                                displayPrice *
                                (1 - item.discount_percentage / 100)
                              ).toFixed(2)}
                              {summarySymbol}
                            </span>
                            <span className="opacity-45 line-through">
                              {displayPrice}
                              {summarySymbol}
                            </span>
                            <span className="text-xs tracking-wide text-[#072a6b] bg-[#eef7ff] px-1.5 py-0.5">
                              -{item.discount_percentage}%
                            </span>
                          </div>
                        ) : (
                          <span className="font-medium">
                            {displayPrice}
                            {summarySymbol}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </SwiperSlide>
              )})}
            </Swiper>
          </div>

          {/* Customer Info */}
          {/* Title */}
          <div className="flex flex-col justify-between gap-3">
            <div className="text-3xl  font-normal text-center">
              {messages.checkout.customerDataTitle}
            </div>
            <div className="text-xl font-normal leading-loose w-full max-w-4xl text-left">
              <p className="flex justify-start gap-3">
                <span className="">
                  {messages.checkout.summaryNameLabel}
                </span>
                <span className="text-neutral-400">{customer.name}</span>
              </p>
              {customer.email && (
                <p className="flex justify-start gap-3">
                  <span className="">Email: </span>
                  <span className="text-neutral-400">{customer.email}</span>
                </p>
              )}
              <p className="flex justify-start gap-3">
                <span className="">
                  {messages.checkout.summaryPhoneLabel}
                </span>
                <span className="text-neutral-400">{customer.phone}</span>
              </p>
              <p className="flex justify-start gap-3">
                <span className="">
                  {messages.checkout.summaryCityLabel}
                </span>
                <span className="text-neutral-400">{customer.city}</span>
              </p>
              <p className="flex justify-start gap-3">
                <span className="">
                  {messages.checkout.summaryPostOfficeLabel}
                </span>
                <span className="text-neutral-400">{customer.postOffice}</span>
              </p>
              {customer.comment && (
                <p className="flex justify-start gap-3">
                  <span className="">
                    {messages.checkout.summaryCommentLabel}
                  </span>
                  <span className="text-neutral-400">{customer.comment}</span>
                </p>
              )}
            </div>
            {/* Back to home */}
            <Link
              href={withLocalePath("/")}
              className={`w-80 h-16 ${
                isDark ? "bg-stone-100 text-black" : "bg-stone-900 text-white"
              } inline-flex justify-center items-center gap-2.5 p-2.5 rounded`}
              >
              <span className=" text-xl font-medium tracking-tight leading-snug">
                {messages.common.backToHome}
              </span>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="site-shell site-px relative overflow-hidden">
      {items.length == 0 ? (
        <div className="py-12 sm:py-20 flex flex-col items-center gap-10 sm:gap-14 w-full max-w-2xl mx-auto">
          <Image
            src={`${
              isDark
                ? "/images/dark-theme/basket.svg"
                : "/images/light-theme/basket.svg"
            }`}
            alt="shopping basket icon"
            width={200}
            height={200}
          />
          <span className="text-center text-2xl sm:text-4xl md:text-6xl font-normal leading-tight sm:leading-[64.93px]">
            {messages.checkout.emptyTitle}
          </span>
          <Link
            href={withLocalePath("/catalog")}
            className={`${
              isDark
                ? "bg-stone-100 text-stone-900"
                : "bg-stone-900 text-stone-100"
            } w-full sm:w-80 h-16 sm:h-20 px-8 py-4 inline-flex items-center justify-center gap-2.5 text-lg sm:text-2xl text-center `}
            >
            {messages.checkout.continueShopping}
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row justify-center gap-10 sm:gap-50">
            <div className="mt-10 text-center sm:text-left text-3xl sm:text-6xl font-normal leading-snug sm:leading-[64.93px] mb-5">
              {messages.checkout.title}
            </div>

            <div className="w-full sm:w-1/4"></div>
          </div>

          <div className="flex flex-col sm:flex-row justify-center gap-10 sm:gap-50">
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-5 w-full sm:w-1/3"
              noValidate
            >
              <FormField
                label={messages.checkout.nameLabel}
                id="name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={messages.checkout.namePlaceholder}
                required
                autoComplete="name"
                validation={(value) => {
                  const required = validators.required(value);
                  if (required) return required;
                  return validators.fullName(value);
                }}
              />

              <FormField
                label={messages.checkout.emailLabel}
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={messages.checkout.emailPlaceholder}
                autoComplete="email"
                validation={validators.email}
              />

              <FormField
                label={messages.checkout.phoneLabel}
                id="phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder={messages.checkout.phonePlaceholder}
                required
                autoComplete="tel"
                validation={(value) => {
                  const required = validators.required(value);
                  if (required) return required;
                  return validators.phone(value);
                }}
              />

              {/* Add delivery method, city, and post office fields */}
              {/* Country selector */}
              <label
                htmlFor="country"
                className="text-xl sm:text-2xl font-normal"
              >
                {messages.checkout.countryLabel}
              </label>
              <select
                id="country"
                className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded mb-2"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
              >
                {COUNTRY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {locale === "en"
                      ? opt.en
                      : locale === "de"
                      ? opt.de
                      : opt.uk}
                  </option>
                ))}
              </select>
              {!isUkraineShipping && countryCode === "OTHER" && (
                <div className="flex flex-col mb-2">
                  <label
                    htmlFor="countryName"
                    className="text-base sm:text-lg font-normal"
                  >
                    {messages.checkout.countryOtherLabel}
                  </label>
                  <input
                    id="countryName"
                    type="text"
                    value={countryName}
                    onChange={(e) => setCountryName(e.target.value)}
                    placeholder={messages.checkout.countryOtherPlaceholder}
                    className="border p-3 sm:p-4 text-lg sm:text-xl font-normal rounded"
                  />
                </div>
              )}

              <label
                htmlFor="deliveryMethod"
                className="text-xl sm:text-2xl font-normal"
              >
                {messages.checkout.deliveryMethodLabel}
              </label>
              <select
                id="deliveryMethod"
                className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value)}
                required
              >
                <option value="">
                  {messages.checkout.deliveryMethodPlaceholder}
                </option>
                {isUkraineShipping ? (
                  <>
                    <option value="nova_poshta_branch">
                      {messages.checkout.deliveryOptionNpBranch}
                    </option>
                    <option value="nova_poshta_locker">
                      {messages.checkout.deliveryOptionNpLocker}
                    </option>
                    <option value="nova_poshta_courier">
                      {messages.checkout.deliveryOptionNpCourier}
                    </option>
                    <option value="showroom_pickup">
                      {messages.checkout.deliveryOptionShowroom}
                    </option>
                  </>
                ) : (
                  <option value="international_shipping">
                    {messages.checkout.deliveryOptionInternational}
                  </option>
                )}
              </select>

              {isUkraineShipping && deliveryMethod.startsWith("nova_poshta") && (
                <>
                  <div className="flex flex-col">
                    <label
                      htmlFor="city"
                      className="text-xl sm:text-2xl font-normal"
                    >
                      {deliveryMethod === "nova_poshta_courier"
                        ? messages.checkout.cityCourierLabel
                        : messages.checkout.cityLabel}
                    </label>
                    <input
                      type="text"
                      id="city"
                      value={city}
                      onChange={handleCityChange} // Update city on input change
                      placeholder={messages.checkout.cityPlaceholder}
                      className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                      required
                    />
                    {loadingCities ? (
                      <p>{messages.checkout.citiesLoading}</p>
                    ) : (
                      cityListVisible && (
                        <div className="max-h-40 overflow-y-auto shadow-lg rounded border mt-2">
                          <ul className="list-none p-0">
                            {filteredCities.map((cityOption, idx) => (
                              <li
                                key={idx}
                                className="p-3 cursor-pointer hover:bg-gray-200"
                                onClick={() => handleCitySelect(cityOption)} // Set city on click
                              >
                                {cityOption}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )
                    )}
                  </div>

                  {/* Post Office Input with Autocomplete */}
                  {deliveryMethod === "nova_poshta_courier" ? (
                    <div className="flex flex-col">
                      <label
                        htmlFor="postOffice"
                        className="text-xl sm:text-2xl font-normal"
                      >
                        {messages.checkout.addressLabel}
                      </label>
                      <input
                        type="text"
                        id="postOffice"
                        value={postOffice}
                        onChange={(e) => setPostOffice(e.target.value)}
                        placeholder={messages.checkout.addressPlaceholder}
                        className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                        required
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col">
                      <label
                        htmlFor="postOffice"
                        className="text-xl sm:text-2xl font-normal"
                      >
                        {deliveryMethod === "nova_poshta_locker"
                          ? messages.checkout.postOfficeLockerLabel
                          : messages.checkout.postOfficeLabel}
                      </label>
                      <input
                        type="text"
                        id="postOffice"
                        value={postOffice}
                        onChange={handlePostOfficeChange}
                        placeholder={
                          deliveryMethod === "nova_poshta_locker"
                            ? messages.checkout.postOfficeLockerPlaceholder
                            : messages.checkout.postOfficePlaceholder
                        }
                        className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                        required
                      />
                      {loadingPostOffices ? (
                        <p>{messages.checkout.postOfficesLoading}</p>
                      ) : (
                        postOfficeListVisible && (
                          <div className="max-h-40 overflow-y-auto shadow-lg rounded border mt-2">
                            <ul className="list-none p-0">
                              {filteredPostOffices.map(
                                (postOfficeOption, idx) => (
                                  <li
                                    key={idx}
                                    className="p-3 cursor-pointer hover:bg-gray-200"
                                    onClick={() =>
                                      handlePostOfficeSelect(postOfficeOption)
                                    }
                                  >
                                    {postOfficeOption}
                                  </li>
                                )
                              )}
                            </ul>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </>
              )}

              {deliveryMethod === "showroom_pickup" && (
                <div className="text-base sm:text-lg text-gray-700">
                  {messages.checkout.showroomInfo}
                </div>
              )}

              {/* International shipping fields */}
              {!isUkraineShipping && deliveryMethod === "international_shipping" && (
                <>
                  <div className="flex flex-col">
                    <label
                      htmlFor="city"
                      className="text-xl sm:text-2xl font-normal"
                    >
                      {messages.checkout.cityLabel}
                    </label>
                    <input
                      type="text"
                      id="city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder={messages.checkout.cityPlaceholder}
                      className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                    />
                  </div>
                  <div className="flex flex-col">
                    <label
                      htmlFor="postalCode"
                      className="text-xl sm:text-2xl font-normal"
                    >
                      {messages.checkout.postalCodeLabel}
                    </label>
                    <input
                      type="text"
                      id="postalCode"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder={messages.checkout.postalCodePlaceholder}
                      className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                    />
                  </div>
                  <div className="flex flex-col">
                    <label
                      htmlFor="streetAddress"
                      className="text-xl sm:text-2xl font-normal"
                    >
                      {messages.checkout.addressLabel}
                    </label>
                    <input
                      type="text"
                      id="streetAddress"
                      value={streetAddress}
                      onChange={(e) => setStreetAddress(e.target.value)}
                      placeholder={messages.checkout.addressPlaceholder}
                      className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                    />
                  </div>
                  <p className="text-sm sm:text-base text-gray-600 mt-2">
                    {messages.checkout.internationalInfo}
                  </p>
                </>
              )}

              <label
                htmlFor="comment"
                className="text-xl sm:text-2xl font-normal"
              >
                {messages.checkout.commentLabel}
              </label>
              <input
                type="text"
                id="comment"
                placeholder={messages.checkout.commentPlaceholder}
                className="border p-3 sm:p-5 text-lg sm:text-xl font-normal rounded"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />

              <div
                className={`flex flex-col gap-4 rounded border px-4 py-4 sm:px-5 sm:py-5 ${
                  isDark
                    ? "border-stone-600 bg-stone-900/40 text-white"
                    : "border-stone-200 bg-stone-50/80 text-black"
                }`}
              >
                <div>
                  <p className="text-xl sm:text-2xl font-normal">
                    {messages.checkout.discountsSectionTitle}
                  </p>
                  <p
                    className={`mt-1 text-sm ${
                      isDark ? "text-stone-400" : "text-stone-500"
                    }`}
                  >
                    {messages.checkout.discountsSectionHint}
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  <label
                    htmlFor="promoCode"
                    className="text-sm uppercase tracking-[0.14em] opacity-70"
                  >
                    {messages.checkout.promoCodeLabel}
                  </label>
                  {!appliedPromoCode ? (
                    <>
                      <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                        <input
                          type="text"
                          id="promoCode"
                          value={promoCodeInput}
                          onChange={(e) =>
                            setPromoCodeInput(
                              e.target.value.toUpperCase().replace(/\s+/g, "")
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleApplyPromo();
                            }
                          }}
                          placeholder={messages.checkout.promoCodePlaceholder}
                          autoComplete="off"
                          className={`flex-1 border px-4 py-3 sm:py-3.5 text-base sm:text-lg font-mono tracking-[0.12em] rounded font-normal uppercase transition-colors ${
                            isDark
                              ? "border-stone-600 bg-stone-950/60 placeholder:text-stone-500"
                              : "border-stone-300 bg-white placeholder:text-stone-400"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={handleApplyPromo}
                          disabled={isApplyingPromo || !promoCodeInput.trim()}
                          className={`shrink-0 px-6 py-3 sm:py-3.5 text-sm sm:text-base tracking-wide transition-opacity disabled:opacity-40 ${
                            isDark
                              ? "bg-white text-black hover:bg-stone-200"
                              : "bg-black text-white hover:bg-stone-800"
                          }`}
                        >
                          {isApplyingPromo
                            ? messages.checkout.submitSending
                            : messages.checkout.promoCodeApply}
                        </button>
                      </div>
                      {promoMessage && (
                        <p
                          className={`text-sm ${
                            isDark ? "text-amber-200/90" : "text-amber-800"
                          }`}
                          role="alert"
                        >
                          {promoMessage}
                        </p>
                      )}
                    </>
                  ) : (
                    <div
                      className={`relative overflow-hidden rounded border px-4 py-3.5 ${
                        isDark
                          ? "border-stone-600 bg-stone-950/50"
                          : "border-[#072a6b]/25 bg-[#eef7ff]"
                      }`}
                    >
                      <div
                        className="absolute left-0 top-0 h-full w-0.5 bg-[#072a6b]"
                        aria-hidden
                      />
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pl-2">
                        <div className="min-w-0">
                          <p className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-[#072a6b]">
                            {messages.checkout.promoCodeAppliedStatus}
                          </p>
                          <p className="mt-1 font-mono text-base sm:text-lg tracking-[0.14em] truncate">
                            {appliedPromoCode}
                          </p>
                          {promoDiscount > 0 && (
                            <p className="mt-1 text-sm text-[#072a6b]">
                              {messages.checkout.promoCodeAppliedAmount(
                                promoDiscountPercent,
                                promoDiscount.toFixed(2),
                                currencySymbol(effectiveBasketCurrency)
                              )}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleRemovePromo}
                          className={`self-start sm:self-center text-sm underline underline-offset-4 transition-opacity hover:opacity-70 ${
                            isDark ? "text-stone-400" : "text-stone-600"
                          }`}
                        >
                          {messages.checkout.promoCodeRemove}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className={`h-px w-full ${
                    isDark ? "bg-stone-700" : "bg-stone-200"
                  }`}
                />

                <div className="flex flex-col gap-3">
                  <label
                    htmlFor="giftCertificate"
                    className="text-sm uppercase tracking-[0.14em] opacity-70"
                  >
                    {messages.checkout.giftCertificateLabel}
                  </label>
                  {!appliedCertificateCode ? (
                    <>
                      <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                        <input
                          type="text"
                          id="giftCertificate"
                          value={giftCertificateInput}
                          onChange={(e) =>
                            setGiftCertificateInput(
                              e.target.value.toUpperCase()
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleApplyCertificate();
                            }
                          }}
                          placeholder={
                            messages.checkout.giftCertificatePlaceholder
                          }
                          autoComplete="off"
                          className={`flex-1 border px-4 py-3 sm:py-3.5 text-base sm:text-lg font-mono tracking-[0.12em] rounded font-normal uppercase transition-colors ${
                            isDark
                              ? "border-stone-600 bg-stone-950/60 placeholder:text-stone-500"
                              : "border-stone-300 bg-white placeholder:text-stone-400"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={handleApplyCertificate}
                          disabled={
                            isApplyingCertificate ||
                            !giftCertificateInput.trim()
                          }
                          className={`shrink-0 px-6 py-3 sm:py-3.5 text-sm sm:text-base tracking-wide transition-opacity disabled:opacity-40 ${
                            isDark
                              ? "bg-white text-black hover:bg-stone-200"
                              : "bg-black text-white hover:bg-stone-800"
                          }`}
                        >
                          {isApplyingCertificate
                            ? messages.checkout.submitSending
                            : messages.checkout.giftCertificateApply}
                        </button>
                      </div>
                      {certificateMessage && (
                        <p
                          className={`text-sm ${
                            isDark ? "text-amber-200/90" : "text-amber-800"
                          }`}
                          role="alert"
                        >
                          {certificateMessage}
                        </p>
                      )}
                    </>
                  ) : (
                    <div
                      className={`relative overflow-hidden rounded border px-4 py-3.5 ${
                        isDark
                          ? "border-stone-600 bg-stone-950/50"
                          : "border-[#072a6b]/25 bg-[#eef7ff]"
                      }`}
                    >
                      <div
                        className="absolute left-0 top-0 h-full w-0.5 bg-[#072a6b]"
                        aria-hidden
                      />
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pl-2">
                        <div className="min-w-0">
                          <p className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-[#072a6b]">
                            {messages.checkout.giftCertificateAppliedStatus}
                          </p>
                          <p className="mt-1 font-mono text-base sm:text-lg tracking-[0.14em] truncate">
                            {appliedCertificateCode}
                          </p>
                          {certificateDiscount > 0 && (
                            <p className="mt-1 text-sm text-[#072a6b]">
                              {messages.checkout.giftCertificateAppliedAmount(
                                certificateDiscount.toFixed(2),
                                currencySymbol(effectiveBasketCurrency)
                              )}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveCertificate}
                          className={`self-start sm:self-center text-sm underline underline-offset-4 transition-opacity hover:opacity-70 ${
                            isDark ? "text-stone-400" : "text-stone-600"
                          }`}
                        >
                          {messages.checkout.giftCertificateRemove}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <fieldset className="flex flex-col gap-3 border-0 p-0 m-0">
                <legend className="text-xl sm:text-2xl font-normal mb-1 px-0">
                  {messages.checkout.paymentMethodLabel}
                </legend>

                <div
                  className="flex flex-wrap items-center gap-3 mb-1 opacity-80"
                  aria-label={messages.checkout.paymentTrustBadgesAria}
                >
                  <Image
                    src="/images/payments/google-pay.svg"
                    alt="Google Pay"
                    width={72}
                    height={28}
                    className="h-7 w-auto"
                  />
                  <span className="inline-flex h-7 items-center rounded bg-white px-1.5">
                    <Image
                      src="/images/payments/apple-pay.svg"
                      alt="Apple Pay"
                      width={72}
                      height={28}
                      className="h-5 w-auto"
                    />
                  </span>
                  <Image
                    src="/images/payments/visa.svg"
                    alt="Visa"
                    width={60}
                    height={20}
                    className="h-5 w-auto"
                  />
                  <Image
                    src="/images/payments/mastercard.svg"
                    alt="Mastercard"
                    width={48}
                    height={30}
                    className="h-6 w-auto"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  {(
                    [
                      {
                        value: "full" as const,
                        label: messages.checkout.paymentOptionFull,
                        icon: "/images/payments/plata-by-mono.svg",
                        iconAlt: "plata by mono",
                        iconWidth: 120,
                        hint: null as string | null,
                        show: true,
                        disabled: false,
                      },
                      {
                        value: "prepay" as const,
                        label: messages.checkout.paymentOptionPrepay,
                        icon: "/images/payments/prepay.svg",
                        iconAlt: "prepay",
                        iconWidth: 36,
                        hint: null,
                        show:
                          isUkraineShipping &&
                          effectiveBasketCurrency === "UAH" &&
                          !appliedCertificateCode &&
                          !appliedPromoCode,
                        disabled: false,
                      },
                      {
                        value: "installments" as const,
                        label: messages.checkout.paymentOptionInstallments,
                        icon: "/images/payments/monobank-paw.svg",
                        iconAlt: "monobank",
                        iconWidth: 28,
                        hint: messages.checkout.paymentOptionInstallmentsHint,
                        show:
                          isUkraineShipping &&
                          effectiveBasketCurrency === "UAH" &&
                          !appliedCertificateCode &&
                          !appliedPromoCode,
                        disabled: false,
                      },
                      {
                        value: "paypal_disabled" as const,
                        label: `${messages.checkout.paymentOptionPaypalFull} (скоро)`,
                        icon: "/images/payments/paypal.svg",
                        iconAlt: "PayPal",
                        iconWidth: 90,
                        hint: null,
                        show: true,
                        disabled: true,
                      },
                    ] as const
                  )
                    .filter((opt) => opt.show)
                    .map((opt) => {
                      const checked =
                        !opt.disabled && paymentType === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`flex items-center gap-3 rounded-lg border px-3 py-3 sm:px-4 sm:py-3.5 cursor-pointer transition-colors ${
                            opt.disabled
                              ? "opacity-45 cursor-not-allowed"
                              : checked
                                ? isDark
                                  ? "border-white bg-white/5"
                                  : "border-[#072a6b] bg-[#eef7ff]"
                                : isDark
                                  ? "border-stone-600 hover:border-stone-400"
                                  : "border-stone-300 hover:border-stone-500"
                          }`}
                        >
                          <input
                            type="radio"
                            name="paymentType"
                            value={opt.value}
                            checked={checked}
                            disabled={opt.disabled}
                            onChange={() => {
                              if (opt.disabled) return;
                              setPaymentType(
                                opt.value as "full" | "prepay" | "installments"
                              );
                            }}
                            className="h-4 w-4 shrink-0 accent-[#072a6b]"
                            required={!opt.disabled && opt.value === "full"}
                          />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="text-base sm:text-lg font-normal leading-snug">
                              {opt.label}
                            </span>
                            {opt.hint && (
                              <span
                                className={`text-sm ${
                                  isDark ? "text-stone-400" : "text-stone-500"
                                }`}
                              >
                                {opt.hint}
                              </span>
                            )}
                          </span>
                          <Image
                            src={opt.icon}
                            alt={opt.iconAlt}
                            width={opt.iconWidth}
                            height={28}
                            className="h-7 w-auto shrink-0 object-contain"
                          />
                        </label>
                      );
                    })}
                </div>
              </fieldset>

              {paymentType === "installments" && (
                <div
                  className={`mt-4 rounded-lg border px-3 py-3 sm:px-4 sm:py-4 ${
                    isDark
                      ? "border-stone-600 bg-white/5"
                      : "border-stone-300 bg-stone-50"
                  }`}
                >
                  <p className="mb-3 text-sm font-medium sm:text-base">
                    {messages.checkout.installmentsPartsLabel}
                  </p>
                  <div className="flex flex-col gap-2">
                    {INSTALLMENT_PARTS_OPTIONS.map((parts) => {
                      const monthly = (payableTotal() / parts).toFixed(2);
                      const checked = installmentPartsCount === parts;

                      return (
                        <label
                          key={parts}
                          className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                            checked
                              ? isDark
                                ? "border-white bg-white/10"
                                : "border-[#072a6b] bg-[#eef7ff]"
                              : isDark
                                ? "border-stone-600 hover:border-stone-400"
                                : "border-stone-300 hover:border-stone-500"
                          }`}
                        >
                          <input
                            type="radio"
                            name="installmentPartsCount"
                            value={parts}
                            checked={checked}
                            onChange={() => setInstallmentPartsCount(parts)}
                            className="h-4 w-4 shrink-0 accent-[#072a6b]"
                          />
                          <span className="text-sm sm:text-base">
                            {messages.checkout.installmentsPartsOption(
                              parts,
                              monthly
                            )}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                className={`${
                  isDark ? "bg-white text-black" : "bg-black text-white"
                } p-4 sm:p-5 rounded mt-3 font-semibold`}
                type="submit"
                disabled={loading}
              >
                {loading
                  ? messages.checkout.submitSending
                  : messages.checkout.submitLabel}
              </button>

              {error && (
                <div className="fixed top-20 left-1/2 transform -translate-x-1/2 bg-black text-white px-6 py-4 z-50 flex items-center gap-3">
                  <span className="text-sm md:text-base">
                    {error}
                  </span>
                  <button
                    onClick={() => setError(null)}
                    className="flex-shrink-0 text-gray-400 hover:text-white transition-colors"
                    aria-label="Закрити"
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>
              )}
              {success && (
                <div className="fixed top-20 left-1/2 transform -translate-x-1/2 bg-black text-white px-6 py-4 z-50 flex items-center gap-3">
                  <span className="text-sm md:text-base">
                    {success}
                  </span>
                  <button
                    onClick={() => setSuccess(null)}
                    className="flex-shrink-0 text-gray-400 hover:text-white transition-colors"
                    aria-label="Закрити"
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>
              )}
            </form>

            <div className="w-full sm:w-1/4 flex flex-col gap-4">
              {items.length === 0 ? (
                <p>{messages.checkout.basketEmptyInline}</p>
              ) : (
                items.map((item) => (
                  <div
                    key={`${item.id}-${item.size}`}
                    className="w-full rounded p-4 flex flex-col sm:flex-row gap-4 sm:gap-3 items-center"
                  >
                    <Image
                      className="w-24 h-32 sm:w-28 sm:h-40 object-cover rounded"
                      src={
                        item.imageUrl
                          ? `/api/images/${item.imageUrl}`
                          : "https://placehold.co/200x300/cccccc/666666?text=No+Image"
                      }
                      alt={item.name}
                      width={112}
                      height={160}
                    />
                    <div className="flex flex-col flex-1 gap-1">
                      <div className="text-base font-normal leading-normal">
                        {item.name}
                      </div>
                      <div className="text-zinc-600 text-base font-normal font-['Helvetica'] leading-relaxed tracking-wide">
                        {(() => {
                          const symbol = currencySymbol(effectiveBasketCurrency);
                          const displayPrice = resolveItemPrice(
                            effectiveBasketCurrency,
                            item.price,
                            item.price_eur,
                            item.price_usd
                          );
                          return item.discount_percentage ? (
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[#072a6b]">
                                {(
                                  displayPrice *
                                  (1 - item.discount_percentage / 100)
                                ).toFixed(2)}
                                {symbol}
                              </span>
                              <span className="opacity-45 line-through">
                                {displayPrice}
                                {symbol}
                              </span>
                              <span className="text-xs tracking-wide text-[#072a6b] bg-[#eef7ff] px-1.5 py-0.5">
                                -{item.discount_percentage}%
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium">
                              {displayPrice}
                              {symbol}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="text-base font-normal font-['Helvetica'] leading-relaxed tracking-wide">
                        {item.size}
                      </div>
                      {item.color && (
                        <div className="text-base font-normal font-['Helvetica'] leading-relaxed tracking-wide">
                          {messages.checkout.itemColorLabel}:{" "}
                          {messages.catalog.colorNames[item.color] || item.color}
                        </div>
                      )}

                      <div className="flex justify-start items-center gap-3 mt-auto">
                        <div className="w-20 h-9 border border-neutral-400/60 flex justify-around items-center rounded">
                          <button
                            className={`text-zinc-500 text-base font-normal leading-normal ${
                              item.stock !== undefined && item.quantity >= item.stock
                                ? "opacity-50 cursor-not-allowed"
                                : "hover:text-black dark:hover:text-white"
                            }`}
                            onClick={() => {
                              updateQuantity(
                                item.id,
                                item.size,
                                item.quantity + 1,
                                (errorMessage) => {
                                  // Show error alert when stock limit is reached
                                  setError(errorMessage);
                                  setTimeout(() => setError(null), 4000);
                                }
                              );
                            }}
                            disabled={item.stock !== undefined && item.quantity >= item.stock}
                            title={
                              item.stock !== undefined && item.quantity >= item.stock
                                ? messages.checkout.maxStockTitle(
                                    item.stock as number
                                  )
                                : messages.checkout.increaseQtyTitle
                            }
                          >
                            +
                          </button>
                          <div className="text-base font-normal leading-normal">
                            {item.quantity}
                            {item.stock !== undefined && (
                              <span className="text-xs text-gray-500 ml-1">
                                / {item.stock}
                              </span>
                            )}
                          </div>
                          <button
                            className="text-zinc-500 text-base font-normal leading-normal hover:text-black dark:hover:text-white"
                            onClick={() =>
                              updateQuantity(
                                item.id,
                                item.size,
                                item.quantity - 1
                              )
                            }
                            disabled={item.quantity <= 1}
                          >
                            -
                          </button>
                        </div>
                        <button
                          className="text-red-500 font-semibold"
                          onClick={() => removeItem(item.id, item.size)}
                        >
                          <Image
                            src={"/images/trashcan.svg"}
                            width={30}
                            height={30}
                            alt={""}
                          ></Image>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}

              {/* Total price container — у вибраній валюті з хедера */}
              <div className="p-5 border-t mt-4 space-y-2">
                <div className="flex justify-between text-base sm:text-xl font-normal">
                  <div>{messages.checkout.subtotalLabel}</div>
                  <div className="font-['Helvetica']">
                    {getCartTotal().toFixed(2)}{" "}
                    {currencySymbol(effectiveBasketCurrency)}
                  </div>
                </div>
                {promoDiscount > 0 && (
                  <div className="flex justify-between text-base sm:text-xl font-normal text-[#072a6b]">
                    <div>{messages.checkout.promoCodeDiscountLabel}</div>
                    <div className="font-['Helvetica']">
                      −{promoDiscount.toFixed(2)}{" "}
                      {currencySymbol(effectiveBasketCurrency)}
                    </div>
                  </div>
                )}
                {certificateDiscount > 0 && (
                  <div className="flex justify-between text-base sm:text-xl font-normal text-[#072a6b]">
                    <div>{messages.checkout.giftCertificateDiscountLabel}</div>
                    <div className="font-['Helvetica']">
                      −{certificateDiscount.toFixed(2)}{" "}
                      {currencySymbol(effectiveBasketCurrency)}
                    </div>
                  </div>
                )}
                {shippingApplicable && (
                  <div className="flex justify-between text-base sm:text-xl font-normal">
                    <div>
                      {messages.checkout.shippingLabel}
                      {shippingWeightGrams > 0 ? (
                        <span className="block text-xs text-gray-500 font-light normal-case">
                          {messages.checkout.shippingWeightHint(
                            (shippingWeightGrams / 1000).toFixed(
                              shippingWeightGrams >= 1000 ? 2 : 3
                            )
                          )}
                        </span>
                      ) : null}
                      {shippingMissingWeights ? (
                        <span className="block text-xs text-amber-600 font-light normal-case">
                          {messages.checkout.shippingMissingWeightHint}
                        </span>
                      ) : null}
                    </div>
                    <div className="font-['Helvetica']">
                      {shippingCost.toFixed(2)}{" "}
                      {currencySymbol(effectiveBasketCurrency)}
                    </div>
                  </div>
                )}
                {!isUkraineShipping &&
                  !shippingApplicable &&
                  countryCode === "OTHER" && (
                    <div className="text-xs text-gray-500">
                      {messages.checkout.shippingManualHint}
                    </div>
                  )}
                <div className="flex justify-between text-base sm:text-2xl font-normal pt-2 border-t">
                  <div>{messages.checkout.totalLabel}</div>
                  <div className="font-['Helvetica'] leading-relaxed tracking-wide">
                    {payableTotal().toFixed(2)}{" "}
                    {currencySymbol(effectiveBasketCurrency)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {items.length > 0 && (
            <div className="mt-10 mb-8 w-full max-w-5xl mx-auto">
              <BasketCrossSell
                productIds={items.map((item) => item.id)}
                isDark={isDark}
                limit={4}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
