"use client";

import Image from "next/image";
import Link from "next/link";
import { RecommendProductThumb } from "@/components/admin/RecommendProductThumb";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import ComponentCard from "@/components/admin/ComponentCard";
import PageBreadcrumb from "@/components/admin/PageBreadCrumb";
import Label from "@/components/admin/form/Label";
import MultiSelect from "@/components/admin/form/MultiSelect";
import Input from "@/components/admin/form/input/InputField";
import TextArea from "@/components/admin/form/input/TextArea";
import DropzoneComponent from "@/components/admin/form/form-elements/DropZone";
import ToggleSwitch from "@/components/admin/form/ToggleSwitch";
import { resolveProductLocalesFromUa } from "@/lib/adminProductTranslate";
import CategoryPlacementPriorities from "@/components/admin/CategoryPlacementPriorities";
import {
  categoryPrioritiesToFormState,
  parseCategoryPrioritiesFromDb,
} from "@/lib/categoryPriorities";

const multiOptions = [
  { value: "ONESIZE", text: "ONESIZE", selected: false },
  { value: "XL", text: "XL", selected: false },
  { value: "L", text: "L", selected: false },
  { value: "M", text: "M", selected: false },
  { value: "S", text: "S", selected: false },
  { value: "XS", text: "XS", selected: false },
];

const seasonOptions = [
  { value: "Літо", text: "Літо", selected: false },
  { value: "Весна", text: "Весна", selected: false },
  { value: "Зима", text: "Зима", selected: false },
  { value: "Осінь", text: "Осінь", selected: false },
];

type MediaFile = {
  id?: number; // for existing ones
  file?: File; // for new uploads
  url?: string; // for existing ones
  preview?: string; // for new ones (via URL.createObjectURL)
  type: "photo" | "video";
};

type ProductOption = {
  id: number;
  name: string;
  first_media?: { url: string; type: string } | null;
};

function EditProductPageContent() {
  const params = useParams();
  const productId = params?.id;
  const router = useRouter();
  const searchParams = useSearchParams();

  const productsListHref = (() => {
    const listParams = new URLSearchParams();
    const returnPage = searchParams.get("returnPage");
    const returnQ = searchParams.get("returnQ");
    if (returnPage && Number(returnPage) > 1) {
      listParams.set("page", returnPage);
    }
    if (returnQ?.trim()) listParams.set("q", returnQ.trim());
    const qs = listParams.toString();
    return qs ? `/admin/products?${qs}` : "/admin/products";
  })();

  const [formData, setFormData] = useState({
    name: "",
    nameEn: "",
    nameDe: "",
    description: "",
    descriptionEn: "",
    descriptionDe: "",
    price: "",
    priceEur: "",
    priceUsd: "",
    oldPrice: "",
    discountPercentage: "",
    priority: "0",
    topSalePriority: "0",
    sizes: [] as string[],
    media: [] as { type: string; url: string }[],
    topSale: false,
    limitedEdition: false,
    season: [] as string[],
    color: "",
    categoryId: null as number | null,
    subcategoryId: null as number | null,
    fabricComposition: "",
    fabricCompositionEn: "",
    fabricCompositionDe: "",
    hasLining: false,
    liningDescription: "",
    liningDescriptionEn: "",
    liningDescriptionDe: "",
  });

  /** Лише нові файли для завантаження (порядок = порядок у формі / при сабміті) */
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extraCategoryIds, setExtraCategoryIds] = useState<string[]>([]);
  const [categoryPriorities, setCategoryPriorities] = useState<
    Record<string, string>
  >({});
  const [categoryOptions, setCategoryOptions] = useState<
    { id: number; name: string }[]
  >([]);
  const [subcategoryOptions, setSubcategoryOptions] = useState<
    { id: number; name: string; category_id: number }[]
  >([]);

  const [availableColors, setAvailableColors] = useState<
    { color: string; hex?: string }[]
  >([]);
  const [customColorLabel, setCustomColorLabel] = useState("");
  const [customColorHex, setCustomColorHex] = useState("#000000");
  const [colors, setColors] = useState<{ label: string; hex?: string }[]>([]);
  const [sizeStocks, setSizeStocks] = useState<Record<string, number>>({});
  const [sizeWeights, setSizeWeights] = useState<Record<string, string>>({});
  const [allProducts, setAllProducts] = useState<ProductOption[]>([]);
  const [recommendedProductIds, setRecommendedProductIds] = useState<number[]>(
    []
  );
  const [recommendSearch, setRecommendSearch] = useState("");

  type AvailabilityStatus = "available" | "sold_out" | "coming_soon";
  const [availabilityStatus, setAvailabilityStatus] =
    useState<AvailabilityStatus>("available");

  useEffect(() => {
    async function fetchData() {
      setLoadingData(true);
      try {
        const [productRes, categoriesRes] = await Promise.all([
          fetch(`/api/products/${productId}`),
          fetch(`/api/categories`),
        ]);

        const productData = await productRes.json();
        const categoryData = await categoriesRes.json();
        setMediaFiles([]);

        setFormData({
          name: productData.name,
          nameEn: productData.name_en || "",
          nameDe: productData.name_de || "",
          description: productData.description,
          descriptionEn: productData.description_en || "",
          descriptionDe: productData.description_de || "",
          price: String(productData.price),
          priceEur: productData.price_eur ? String(productData.price_eur) : "",
          priceUsd: productData.price_usd ? String(productData.price_usd) : "",
          oldPrice: String(productData.old_price || ""),
          discountPercentage: String(productData.discount_percentage || ""),
          priority: String(productData.priority || 0),
          topSalePriority: String(productData.top_sale_priority ?? 0),
          sizes: productData.sizes.map((s: { size: string }) => s.size),
          media: productData.media,
          topSale: productData.top_sale,
          limitedEdition: productData.limited_edition,
          season: productData.season,
          color: productData.color,
          categoryId: productData.category_id,
          subcategoryId: productData.subcategory_id || null,
          fabricComposition: productData.fabric_composition || "",
          fabricCompositionEn: productData.fabric_composition_en || "",
          fabricCompositionDe: productData.fabric_composition_de || "",
          hasLining: productData.has_lining || false,
          liningDescription: productData.lining_description || "",
          liningDescriptionEn: productData.lining_description_en || "",
          liningDescriptionDe: productData.lining_description_de || "",
        });
        const loadedExtraIds = Array.isArray(productData.extra_category_ids)
          ? productData.extra_category_ids.map((id: number) => String(id))
          : [];
        setExtraCategoryIds(loadedExtraIds);
        setCategoryPriorities(
          categoryPrioritiesToFormState(
            parseCategoryPrioritiesFromDb(productData.category_priorities),
            productData.category_id ?? null,
            loadedExtraIds,
            Number(productData.priority || 0)
          )
        );
        setRecommendedProductIds(
          Array.isArray(productData.recommended_product_ids)
            ? productData.recommended_product_ids
                .map((id: unknown) => Number(id))
                .filter((id: number) => Number.isInteger(id) && id > 0)
            : []
        );

        // Initialize size stocks / weights from productData.sizes
        const initialStocks: Record<string, number> = {};
        const initialWeights: Record<string, string> = {};
        (productData.sizes || []).forEach(
          (s: {
            size: string;
            stock?: number;
            weight_grams?: number | null;
          }) => {
            initialStocks[s.size] = typeof s.stock === "number" ? s.stock : 0;
            initialWeights[s.size] =
              s.weight_grams == null || s.weight_grams === undefined
                ? ""
                : String(s.weight_grams);
          }
        );
        setSizeStocks(initialStocks);
        setSizeWeights(initialWeights);

        setCategoryOptions(categoryData);
        setColors(productData.colors || []);

        setAvailabilityStatus(
          (productData.availability_status as AvailabilityStatus) || "available"
        );
      } catch (err) {
        console.error("Failed to fetch product or categories", err);
        setError("Помилка при завантаженні товару або категорій");
      } finally {
        setLoadingData(false);
      }
    }

    if (productId) {
      fetchData();
    }
  }, [productId]);

  useEffect(() => {
    async function fetchProductsForRecommendations() {
      try {
        const res = await fetch("/api/products");
        if (!res.ok) throw new Error("Failed to fetch products");
        const data: ProductOption[] = await res.json();
        setAllProducts(data);
      } catch (err) {
        console.error("Failed to fetch products for recommendations", err);
      }
    }

    fetchProductsForRecommendations();
  }, []);

  useEffect(() => {
    async function fetchColors() {
      try {
        const res = await fetch("/api/colors");
        const data = await res.json();
        setAvailableColors(data);
      } catch (error) {
        console.error("Failed to fetch colors", error);
      }
    }

    fetchColors();
  }, []);

  useEffect(() => {
    async function fetchSubcategories() {
      if (!formData.categoryId) {
        setSubcategoryOptions([]); // Clear if no category selected
        return;
      }

      try {
        const res = await fetch(
          `/api/subcategories?parent_category_id=${formData.categoryId}`
        );
        if (!res.ok) throw new Error("Failed to fetch subcategories");

        const data = await res.json();
        setSubcategoryOptions(data);
      } catch (error) {
        console.error("Error fetching subcategories", error);
      }
    }

    fetchSubcategories();
  }, [formData.categoryId]);

  // useEffect(() => {
  //   console.log("formData", formData);
  // }, [formData]);

  const handleDrop = (files: File[]) => {
    const newMedia = files.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
      type: (file.type.startsWith("video/")
        ? "video"
        : "photo") as MediaFile["type"],
    }));

    setMediaFiles((prev) => [...prev, ...newMedia]);
  };

  // Reorder for existing images
  const moveExistingMedia = (fromIndex: number, toIndex: number) => {
    setFormData((prev) => {
      const updated = [...prev.media];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return { ...prev, media: updated };
    });
  };

  const moveNewImage = (fromIndex: number, toIndex: number) => {
    setMediaFiles((prev) => {
      if (
        fromIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex < 0 ||
        toIndex >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleChange = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleDeleteImage = (indexToRemove: number) => {
    setFormData((prev) => ({
      ...prev,
      media: prev.media.filter((_, i) => i !== indexToRemove),
    }));
  };

  const handleDeleteNewImage = (indexToRemove: number) => {
    setMediaFiles((prev) => {
      const item = prev[indexToRemove];
      if (item?.preview) {
        URL.revokeObjectURL(item.preview);
      }
      return prev.filter((_, i) => i !== indexToRemove);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSuccess(null);
    setError(null);

    try {
      const locales = await resolveProductLocalesFromUa({
        name: formData.name,
        description: formData.description,
        fabricComposition: formData.fabricComposition,
        liningDescription: formData.liningDescription,
        hasLining: formData.hasLining,
      });

      const filesToUpload = mediaFiles
        .map((m) => m.file)
        .filter((f): f is File => f instanceof File);

      let uploadedMedia: { type: "photo" | "video"; url: string }[] = [];

      if (filesToUpload.length > 0) {
        const totalSize = filesToUpload.reduce((sum, img) => sum + img.size, 0);
        const MAX_TOTAL_SIZE = 100 * 1024 * 1024; // 100MB total
        const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15MB per file

        for (const img of filesToUpload) {
          if (img.size > MAX_FILE_SIZE) {
            throw new Error(
              `Файл "${img.name}" занадто великий. Максимальний розмір одного файлу: 15MB.`
            );
          }
        }

        if (totalSize > MAX_TOTAL_SIZE) {
          throw new Error(
            `Загальний розмір всіх файлів (${(totalSize / 1024 / 1024).toFixed(2)}MB) перевищує ліміт 100MB. Будь ласка, завантажте менше файлів або зменшіть їх розмір.`
          );
        }

        const uploadForm = new FormData();
        filesToUpload.forEach((img) => uploadForm.append("images", img));

        const uploadRes = await fetch("/api/images", {
          method: "POST",
          body: uploadForm,
        });

        if (!uploadRes.ok) {
          const errorData = await uploadRes.json().catch(() => ({ error: "Помилка завантаження файлів" }));
          throw new Error(errorData.error || "Помилка завантаження файлів");
        }

        const uploadData = await uploadRes.json();
        uploadedMedia = uploadData.media;
        
        console.log('[EditProduct] Uploaded media:', uploadedMedia);
      }

      const updatedMedia = [...formData.media, ...uploadedMedia];

      const res = await fetch(`/api/products/${productId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: formData.name,
          name_en: locales.nameEn || null,
          name_de: locales.nameDe || null,
          description: formData.description,
          description_en: locales.descriptionEn || null,
          description_de: locales.descriptionDe || null,
          price: Number(formData.price),
          price_eur: formData.priceEur ? Number(formData.priceEur) : null,
          price_usd: formData.priceUsd ? Number(formData.priceUsd) : null,
          old_price: formData.oldPrice ? Number(formData.oldPrice) : null,
          discount_percentage: formData.discountPercentage
            ? Number(formData.discountPercentage)
            : null,
          priority: Number(
            categoryPriorities[String(formData.categoryId ?? "")] ??
              formData.priority ??
              0
          ),
          category_priorities: Object.fromEntries(
            Object.entries(categoryPriorities).map(([key, value]) => [
              key,
              Math.max(0, Number(value) || 0),
            ])
          ),
          top_sale_priority: Number(formData.topSalePriority || 0),
          extra_category_ids: extraCategoryIds.map((id) => Number(id)),
          sizes: formData.sizes.map((s) => ({
            size: s,
            stock: sizeStocks[s] ?? 0,
            weight_grams:
              sizeWeights[s] === "" || sizeWeights[s] == null
                ? null
                : Math.max(0, Math.round(Number(sizeWeights[s])) || 0),
          })),
          media: updatedMedia,
          top_sale: formData.topSale,
          limited_edition: formData.limitedEdition,
          season: formData.season,
          color: formData.color,
          colors,
          category_id: formData.categoryId,
          subcategory_id: formData.subcategoryId,
          fabric_composition: formData.fabricComposition,
          fabric_composition_en: locales.fabricCompositionEn || null,
          fabric_composition_de: locales.fabricCompositionDe || null,
          has_lining: formData.hasLining,
          lining_description: formData.liningDescription,
          lining_description_en: locales.liningDescriptionEn || null,
          lining_description_de: locales.liningDescriptionDe || null,
          availability_status: availabilityStatus,
          recommended_product_ids: recommendedProductIds,
        }),
      });

      if (!res.ok) throw new Error("Failed to update product");

      setSuccess("Товар успішно оновлено");
      router.push(productsListHref);
    } catch (err) {
      console.error(err);
      setError("Не вдалося оновити товар");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {loadingData ? (
        <div className="p-4 text-center text-lg">Завантаження даних...</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <PageBreadcrumb pageTitle="Редагувати Товар" />
          <div className="flex w-full h-auto flex-col lg:flex-row">
            <div className="w-full p-4 lg:w-1/2">
              <ComponentCard title="Редагувати дані">
                {/* Назва товару + локалізації */}
                <Label>Назва товару (UA)</Label>
                <Input
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleChange("name", e.target.value)}
                />
                <p className="mt-1 mb-3 text-xs text-gray-500">
                  EN/DE переклад оновлюється автоматично при збереженні
                </p>
                <div className="mb-4 space-y-2">
                  <div>
                    <Label>Назва (EN)</Label>
                    <Input
                      type="text"
                      value={formData.nameEn}
                      onChange={(e) => handleChange("nameEn", e.target.value)}
                      placeholder="Заповниться автоматично"
                    />
                  </div>
                  <div>
                    <Label>Назва (DE)</Label>
                    <Input
                      type="text"
                      value={formData.nameDe}
                      onChange={(e) => handleChange("nameDe", e.target.value)}
                      placeholder="Wird automatisch ausgefüllt"
                    />
                  </div>
                </div>

                {/* Опис + локалізації */}
                <Label>Опис (UA)</Label>
                <p className="text-xs text-gray-500 mb-2">
                  Кольори на сайті зʼєднуються, якщо{" "}
                  <strong>перші два слова назви</strong> однакові (напр.
                  «Сорочка базова чорна» / «Сорочка базова біла»). Додатково
                  можна дати всім варіантам той самий опис.
                </p>
                <TextArea
                  value={formData.description}
                  onChange={(value) => handleChange("description", value)}
                  rows={6}
                />
                <div className="mb-4 mt-3 space-y-2">
                  <div>
                    <Label>Опис (EN)</Label>
                    <TextArea
                      value={formData.descriptionEn}
                      onChange={(value) =>
                        handleChange("descriptionEn", value)
                      }
                      rows={4}
                      placeholder="Заповниться автоматично"
                    />
                  </div>
                  <div>
                    <Label>Опис (DE)</Label>
                    <TextArea
                      value={formData.descriptionDe}
                      onChange={(value) =>
                        handleChange("descriptionDe", value)
                      }
                      rows={4}
                      placeholder="Wird automatisch ausgefüllt"
                    />
                  </div>
                </div>

                {/* Ціни: UAH / EUR / USD */}
                <p className="mt-4 text-xs text-gray-500">
                  Базова ціна — в гривнях. € / $ можна задати вручну або масово
                  перерахувати за курсом НБУ кнопкою «Перерахувати € / $» у списку
                  продуктів (округлення вгору до 5).
                </p>
                <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-3">
                  {/* UAH column */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-gray-700">
                      Ціни в гривнях (UAH)
                    </h3>
                    <div>
                      <Label>Нова ціна, ₴</Label>
                      <Input
                        type="number"
                        value={formData.price}
                        onChange={(e) => handleChange("price", e.target.value)}
                        placeholder="Поточна ціна в гривнях"
                      />
                    </div>
                    <div>
                      <Label>Стара ціна, ₴ (опціонально)</Label>
                      <Input
                        type="number"
                        value={formData.oldPrice}
                        onChange={(e) =>
                          handleChange("oldPrice", e.target.value)
                        }
                        placeholder="Ціна до знижки в гривнях"
                      />
                    </div>
                    <div>
                      <Label>Відсоток знижки, %</Label>
                      <Input
                        type="number"
                        value={formData.discountPercentage}
                        onChange={(e) =>
                          handleChange("discountPercentage", e.target.value)
                        }
                        placeholder="Наприклад: 20"
                      />
                    </div>
                  </div>

                  {/* EUR column */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-gray-700">
                      Ціни в євро (EN / DE)
                    </h3>
                    <div>
                      <Label>Нова ціна, €</Label>
                      <Input
                        type="number"
                        value={formData.priceEur}
                        onChange={(e) =>
                          handleChange("priceEur", e.target.value)
                        }
                        placeholder="Поточна ціна в євро"
                      />
                    </div>
                    <div className="text-sm text-gray-600 space-y-1">
                      <p>
                        Знижка:{" "}
                        {formData.discountPercentage
                          ? `${formData.discountPercentage}%`
                          : "0%"}
                      </p>
                      {formData.priceEur &&
                        formData.discountPercentage &&
                        Number(formData.discountPercentage) > 0 && (
                          <p>
                            Стара ціна, € (розрахована):{" "}
                            {(
                              Number(formData.priceEur) /
                              (1 - Number(formData.discountPercentage) / 100)
                            ).toFixed(2)}
                          </p>
                        )}
                    </div>
                  </div>

                  {/* USD column */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-gray-700">
                      Ціни в доларах (USD)
                    </h3>
                    <div>
                      <Label>Нова ціна, $</Label>
                      <Input
                        type="number"
                        value={formData.priceUsd}
                        onChange={(e) =>
                          handleChange("priceUsd", e.target.value)
                        }
                        placeholder="Поточна ціна в доларах"
                      />
                    </div>
                    <div className="text-sm text-gray-600 space-y-1">
                      {formData.priceUsd &&
                        formData.discountPercentage &&
                        Number(formData.discountPercentage) > 0 && (
                          <p>
                            Стара ціна, $ (розрахована):{" "}
                            {(
                              Number(formData.priceUsd) /
                              (1 - Number(formData.discountPercentage) / 100)
                            ).toFixed(2)}
                          </p>
                        )}
                    </div>
                  </div>
                </div>

                <Label>Розміри</Label>
                <MultiSelect
                  label="Розміри"
                  options={multiOptions}
                  defaultSelected={formData.sizes}
                  onChange={(values: string[]) => {
                    // Update selected sizes
                    handleChange("sizes", values);
                    // Ensure stocks exist for any newly added size
                    setSizeStocks((prev) => {
                      const next = { ...prev };
                      values.forEach((sz: string) => {
                        if (next[sz] === undefined) next[sz] = 0;
                      });
                      Object.keys(next).forEach((sz) => {
                        if (!values.includes(sz))
                          delete (next as Record<string, number>)[sz];
                      });
                      return next;
                    });
                    setSizeWeights((prev) => {
                      const next = { ...prev };
                      values.forEach((sz: string) => {
                        if (next[sz] === undefined) next[sz] = "";
                      });
                      Object.keys(next).forEach((sz) => {
                        if (!values.includes(sz)) delete next[sz];
                      });
                      return next;
                    });
                  }}
                />

                {/* Per-size stock + weight editor */}
                {formData.sizes?.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <Label>Кількість і вага по розмірах</Label>
                    <p className="text-xs text-gray-500">
                      Вага в грамах (напр. 870 для S, 1050 для L) — для розрахунку
                      міжнародної доставки.
                    </p>
                    <div className="space-y-2">
                      {formData.sizes.map((sz) => (
                        <div
                          key={sz}
                          className="flex flex-wrap items-center gap-2 border rounded px-2 py-2"
                        >
                          <span className="min-w-10 text-sm font-medium">{sz}</span>
                          <label className="flex items-center gap-1 text-xs text-gray-500">
                            шт
                            <input
                              type="number"
                              min={0}
                              value={sizeStocks[sz] ?? 0}
                              onChange={(e) => {
                                const val = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setSizeStocks((prev) => ({ ...prev, [sz]: val }));
                              }}
                              className="w-20 border rounded px-2 py-1 text-sm dark:bg-gray-800 dark:text-white"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-xs text-gray-500">
                            г
                            <input
                              type="number"
                              min={0}
                              value={sizeWeights[sz] ?? ""}
                              onChange={(e) =>
                                setSizeWeights((prev) => ({
                                  ...prev,
                                  [sz]: e.target.value,
                                }))
                              }
                              placeholder="грам"
                              className="w-24 border rounded px-2 py-1 text-sm dark:bg-gray-800 dark:text-white"
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <Label>Категорія</Label>
                <select
                  value={formData.categoryId ?? ""}
                  onChange={(e) => {
                    const selectedCategoryId = Number(e.target.value);
                    handleChange("categoryId", selectedCategoryId);
                    handleChange("subcategoryId", null); // ✅ Reset subcategory
                    setExtraCategoryIds((prev) =>
                      prev.filter((id) => id !== String(selectedCategoryId))
                    );
                    setCategoryPriorities((prev) => {
                      const key = String(selectedCategoryId);
                      const next: Record<string, string> = {};
                      next[key] = prev[key] ?? formData.priority ?? "0";
                      for (const id of extraCategoryIds) {
                        if (id !== key) next[id] = prev[id] ?? "0";
                      }
                      return next;
                    });
                  }}
                  className="w-full border rounded px-3 py-2 text-sm dark:bg-gray-800 dark:text-white"
                >
                  <option value="">Виберіть категорію</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                {formData.categoryId && (
                  <>
                    <Label>Підкатегорія</Label>
                    <select
                      value={formData.subcategoryId ?? ""}
                      onChange={(e) =>
                        handleChange("subcategoryId", Number(e.target.value))
                      }
                      className="w-full border rounded px-3 py-2 text-sm dark:bg-gray-800 dark:text-white"
                    >
                      <option value="">Виберіть підкатегорію</option>
                      {subcategoryOptions
                        .filter(
                          (sub) => sub.category_id === formData.categoryId
                        )
                        .map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name}
                          </option>
                        ))}
                    </select>
                  </>
                )}

                <Label>Додаткові категорії</Label>
                <p className="text-xs text-gray-500 mb-2">
                  Товар залишається в основній категорії та додатково зʼявиться в
                  обраних (наприклад Sale).
                </p>
                <MultiSelect
                  label="Додаткові категорії"
                  options={categoryOptions
                    .filter((cat) => cat.id !== formData.categoryId)
                    .map((cat) => ({
                      value: String(cat.id),
                      text: cat.name,
                      selected: extraCategoryIds.includes(String(cat.id)),
                    }))}
                  defaultSelected={extraCategoryIds}
                  onChange={(values: string[]) => {
                    setExtraCategoryIds(values);
                    setCategoryPriorities((prev) => {
                      const next: Record<string, string> = {};
                      if (formData.categoryId) {
                        const mainKey = String(formData.categoryId);
                        next[mainKey] = prev[mainKey] ?? formData.priority ?? "0";
                      }
                      for (const id of values) {
                        next[id] = prev[id] ?? "0";
                      }
                      return next;
                    });
                  }}
                />

                <CategoryPlacementPriorities
                  categories={categoryOptions}
                  primaryCategoryId={formData.categoryId}
                  extraCategoryIds={extraCategoryIds}
                  priorities={categoryPriorities}
                  onChangePriority={(categoryId, value) =>
                    setCategoryPriorities((prev) => ({
                      ...prev,
                      [categoryId]: value,
                    }))
                  }
                />

                <Label>Cезон</Label>
                <MultiSelect
                  label="Сезон"
                  options={seasonOptions}
                  defaultSelected={formData.season}
                  onChange={(values) => handleChange("season", values)}
                />

                <div className="space-y-2">
                  <Label>Кольори</Label>
                  <div className="flex gap-2 flex-wrap">
                    {colors.map((c, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-2 border rounded-full px-3 py-1 text-xs"
                      >
                        <span
                          className="w-4 h-4 rounded-full border"
                          style={{ backgroundColor: c.hex || "#fff" }}
                        />
                        {c.label}
                        <button
                          type="button"
                          className="ml-1 text-red-600"
                          onClick={() =>
                            setColors(colors.filter((_, i) => i !== idx))
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  {/* Removed dropdown; using swatch list below */}
                  <div className="flex flex-wrap gap-2">
                    {availableColors.map((c) => (
                      <button
                        type="button"
                        key={`pal-${c.color}`}
                        className="flex items-center gap-2 border rounded-full px-2 py-1 text-xs hover:shadow transition"
                        onClick={() =>
                          setColors((prev) => [
                            ...prev,
                            { label: c.color, hex: c.hex },
                          ])
                        }
                        title={c.color}
                      >
                        <span
                          className="w-4 h-4 rounded-full border"
                          style={{ backgroundColor: c.hex || "#fff" }}
                        />
                        <span>{c.color}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={customColorHex}
                      onChange={(e) => setCustomColorHex(e.target.value)}
                      className="w-10 h-10 p-0 border rounded"
                    />
                    <Input
                      type="text"
                      value={customColorLabel}
                      onChange={(e) => setCustomColorLabel(e.target.value)}
                      placeholder="Назва кольору"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customColorLabel.trim()) return;
                        setColors([
                          ...colors,
                          {
                            label: customColorLabel.trim(),
                            hex: customColorHex,
                          },
                        ]);
                        setCustomColorLabel("");
                        setCustomColorHex("#000000");
                      }}
                      className="px-3 py-2 rounded bg-blue-600 text-white text-sm"
                    >
                      Додати власний
                    </button>
                  </div>
                </div>

                {/* Блок: Склад тканини і Підкладка */}
                <div className="border rounded-lg p-4 space-y-4 bg-gray-50 dark:bg-gray-800/50 mt-4">
                  <div>
                    <Label>Склад тканини (UA)</Label>
                    <TextArea
                      value={formData.fabricComposition}
                      onChange={(value) =>
                        handleChange("fabricComposition", value)
                      }
                      rows={3}
                      placeholder="Наприклад: 80% бавовна, 20% поліестер"
                    />
                    <div className="mt-2 space-y-2">
                      <div>
                        <Label>Склад тканини (EN)</Label>
                        <TextArea
                          value={formData.fabricCompositionEn}
                          onChange={(value) =>
                            handleChange("fabricCompositionEn", value)
                          }
                          rows={2}
                          placeholder="Заповниться автоматично"
                        />
                      </div>
                      <div>
                        <Label>Склад тканини (DE)</Label>
                        <TextArea
                          value={formData.fabricCompositionDe}
                          onChange={(value) =>
                            handleChange("fabricCompositionDe", value)
                          }
                          rows={2}
                          placeholder="Wird automatisch ausgefüllt"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="mb-0">Підкладка?</Label>
                    <ToggleSwitch
                      enabled={formData.hasLining}
                      setEnabled={(value) => handleChange("hasLining", value)}
                      label="Has Lining"
                    />
                  </div>
                  {formData.hasLining && (
                    <div className="space-y-2 mt-2">
                      <div>
                        <Label>Опис підкладки (UA)</Label>
                        <TextArea
                          value={formData.liningDescription}
                          onChange={(value) =>
                            handleChange("liningDescription", value)
                          }
                          rows={2}
                          placeholder="Опис підкладки товару"
                        />
                      </div>
                      <div className="space-y-2">
                        <div>
                          <Label>Опис підкладки (EN)</Label>
                          <TextArea
                            value={formData.liningDescriptionEn}
                            onChange={(value) =>
                              handleChange("liningDescriptionEn", value)
                            }
                            rows={2}
                            placeholder="Заповниться автоматично"
                          />
                        </div>
                        <div>
                          <Label>Опис підкладки (DE)</Label>
                          <TextArea
                            value={formData.liningDescriptionDe}
                            onChange={(value) =>
                              handleChange("liningDescriptionDe", value)
                            }
                            rows={2}
                            placeholder="Wird automatisch ausgefüllt"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between mt-4">
                  <Label className="mb-0">Топ продаж?</Label>
                  <ToggleSwitch
                    enabled={formData.topSale}
                    setEnabled={(value) => handleChange("topSale", value)}
                    label="Top Sale"
                  />
                </div>
                {formData.topSale && (
                  <div className="mt-2 space-y-2">
                    <Label>Позиція в «Топ продаж» (більше = вище)</Label>
                    <Input
                      type="number"
                      value={formData.topSalePriority}
                      onChange={(e) =>
                        handleChange("topSalePriority", e.target.value)
                      }
                    />
                    <Link
                      href="/admin/products/top-sale"
                      className="text-sm text-brand-500 hover:underline inline-block"
                    >
                      Керувати порядком усіх топ-товарів →
                    </Link>
                  </div>
                )}

                <div className="flex items-center justify-between mt-4">
                  <Label className="mb-0">Лімітована серія?</Label>
                  <ToggleSwitch
                    enabled={formData.limitedEdition}
                    setEnabled={(value) =>
                      handleChange("limitedEdition", value)
                    }
                    label="Limited Edition"
                  />
                </div>

              <div className="mt-4 space-y-2">
                <Label>Статус на сайті</Label>
                <div className="flex flex-col gap-1 text-sm">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="availabilityStatus"
                      value="available"
                      checked={availabilityStatus === "available"}
                      onChange={() => setAvailabilityStatus("available")}
                    />
                    <span>В наявності (можна купити)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="availabilityStatus"
                      value="sold_out"
                      checked={availabilityStatus === "sold_out"}
                      onChange={() => setAvailabilityStatus("sold_out")}
                    />
                    <span>Товар продано (не можна додати в кошик)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="availabilityStatus"
                      value="coming_soon"
                      checked={availabilityStatus === "coming_soon"}
                      onChange={() => setAvailabilityStatus("coming_soon")}
                    />
                    <span>Очікуємо поставку (можна додати в кошик)</span>
                  </label>
                </div>
              </div>

                <div className="mt-4 space-y-2">
                  <Label>Рекомендувати</Label>
                  <Input
                    type="text"
                    value={recommendSearch}
                    onChange={(e) => setRecommendSearch(e.target.value)}
                    placeholder="Пошук товару для рекомендації..."
                  />

                  {recommendedProductIds.length > 0 && (
                    <div className="grid grid-cols-1 gap-2">
                      {recommendedProductIds.map((id) => {
                        const found = allProducts.find((p) => p.id === id);
                        return (
                          <div
                            key={id}
                            className="flex items-center gap-3 rounded border p-2"
                          >
                            <RecommendProductThumb
                              url={found?.first_media?.url}
                              type={found?.first_media?.type}
                              alt={found?.name ?? `Product ${id}`}
                              boxClassName="h-12 w-12"
                            />
                            <span className="flex-1 text-sm">{found ? found.name : `ID ${id}`}</span>
                            <button
                              type="button"
                              className="rounded border px-2 py-1 text-xs text-red-600"
                              onClick={() =>
                                setRecommendedProductIds((prev) =>
                                  prev.filter((item) => item !== id)
                                )
                              }
                              title="Видалити рекомендацію"
                            >
                              Видалити
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="max-h-56 overflow-y-auto rounded border">
                    {allProducts
                      .filter((product) => product.id !== Number(productId))
                      .filter((product) =>
                        product.name
                          .toLowerCase()
                          .includes(recommendSearch.toLowerCase())
                      )
                      .filter(
                        (product) => !recommendedProductIds.includes(product.id)
                      )
                      .slice(0, 20)
                      .map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          className="flex w-full items-center gap-3 border-b px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800"
                          onClick={() =>
                            setRecommendedProductIds((prev) => [
                              ...prev,
                              product.id,
                            ])
                          }
                        >
                          <RecommendProductThumb
                            url={product.first_media?.url}
                            type={product.first_media?.type}
                            alt={product.name}
                            boxClassName="h-10 w-10"
                          />
                          <span>{product.name}</span>
                        </button>
                      ))}
                  </div>
                </div>
              </ComponentCard>
            </div>

            <div className="w-full p-4 lg:w-1/2">
              <DropzoneComponent onDrop={handleDrop} />
              <div className="mt-2 flex flex-wrap gap-4 text-sm">
                {formData.media.map((item, i) => (
                  <div key={`existing-${i}`} className="relative inline-block">
                    {item.type === "video" ? (
                      <video
                        src={`/api/images/${item.url}`}
                        controls
                        className="w-32 h-32 object-cover rounded"
                      />
                    ) : (
                      <Image
                        src={`/api/images/${item.url}`}
                        alt={`media-${i}`}
                        width={128}
                        height={128}
                        className="rounded object-cover"
                      />
                    )}
                    <div className="absolute top-1 left-1 flex gap-1">
                      {i > 0 && (
                        <button
                          type="button"
                          onClick={() => moveExistingMedia(i, i - 1)}
                          className="bg-white text-black rounded-full w-6 h-6 text-xs flex items-center justify-center shadow"
                          title="←"
                        >
                          ←
                        </button>
                      )}
                      {i < formData.media.length - 1 && (
                        <button
                          type="button"
                          onClick={() => moveExistingMedia(i, i + 1)}
                          className="bg-white text-black rounded-full w-6 h-6 text-xs flex items-center justify-center shadow"
                          title="→"
                        >
                          →
                        </button>
                      )}
                    </div>

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={() => handleDeleteImage(i)}
                      className="absolute top-1 right-1 bg-red-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs"
                      title="Видалити"
                    >
                      ✕
                    </button>
                  </div>
                ))}

                {mediaFiles.map((media, i) => {
                    const previewUrl =
                      media.preview ??
                      (media.file ? URL.createObjectURL(media.file) : "");
                    const isVideo = media.type === "video";
                    return (
                      <div
                        key={
                          media.preview ||
                          (media.file
                            ? `${media.file.name}-${media.file.lastModified}`
                            : `new-${i}`)
                        }
                        className="relative inline-block"
                      >
                        {isVideo ? (
                          <video
                            src={previewUrl}
                            controls
                            className="w-32 h-32 object-cover rounded"
                          />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={previewUrl}
                            alt={`new-media-${i}`}
                            width={128}
                            height={128}
                            className="rounded object-cover"
                          />
                        )}
                      <div className="absolute top-1 left-1 flex gap-1">
                        {i > 0 && (
                          <button
                            type="button"
                            onClick={() => moveNewImage(i, i - 1)}
                            className="bg-white text-black rounded-full w-6 h-6 text-xs flex items-center justify-center shadow"
                            title="←"
                          >
                            ←
                          </button>
                        )}
                        {i < mediaFiles.length - 1 && (
                          <button
                            type="button"
                            onClick={() => moveNewImage(i, i + 1)}
                            className="bg-white text-black rounded-full w-6 h-6 text-xs flex items-center justify-center shadow"
                            title="→"
                          >
                            →
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteNewImage(i)}
                        className="absolute top-1 right-1 bg-red-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs"
                        title="Видалити"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-4">
            <button
              type="submit"
              className="bg-blue-600 text-white px-4 py-2 rounded"
              disabled={loading}
            >
              {loading ? "Збереження..." : "Зберегти Зміни"}
            </button>

            {success && (
              <div className="text-green-600 text-center mt-2">{success}</div>
            )}
            {error && (
              <div className="text-red-600 text-center mt-2">{error}</div>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

export default function EditProductPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4 text-center text-lg">Завантаження даних...</div>
      }
    >
      <EditProductPageContent />
    </Suspense>
  );
}
