// app/api/products/route.ts

import { NextResponse } from "next/server";
import {
  sqlGetAllProductsUncached,
  sqlPostProduct,
} from "@/lib/sql";
import { parseExtraCategoryIds } from "@/lib/parseExtraCategoryIds";
import {
  buildCategoryPrioritiesForSave,
  parseCategoryPrioritiesFromDb,
} from "@/lib/categoryPriorities";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";

// Helper function to determine file type
function getFileType(mimeType: string, filename: string): "photo" | "video" {
  // Check MIME type first
  if (mimeType.startsWith("video/")) {
    return "video";
  }

  // Fallback: check file extension if MIME type is generic or unknown
  const ext = filename.split(".").pop()?.toLowerCase();
  const videoExtensions = [
    "mp4",
    "webm",
    "ogg",
    "mov",
    "avi",
    "mkv",
    "flv",
    "wmv",
  ];

  if (ext && videoExtensions.includes(ext)) {
    return "video";
  }

  return "photo";
}

// =========================
// GET /api/products
// =========================
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = searchParams.get("limit");
    const offset = searchParams.get("offset");

    // Use uncached variant so admin/API always see latest data
    let products = await sqlGetAllProductsUncached();

    // Mobile pagination for better performance
    if (limit) {
      const limitNum = parseInt(limit);
      const offsetNum = parseInt(offset || "0");
      products = products.slice(offsetNum, offsetNum + limitNum);
    }

    return NextResponse.json(products, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        // "Content-Encoding": "gzip", // Enable compression
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("[GET /products]", error);
    return NextResponse.json(
      { error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}

// Enable revalidation every 5 minutes
export const revalidate = 300;

// =========================
// POST /api/products
// =========================
export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";

    // JSON flow: expects media already uploaded via /api/images
    if (contentType.includes("application/json")) {
      const body = await req.json();
      const {
        name,
        name_en,
        name_de,
        description,
        description_en,
        description_de,
        price,
        price_eur,
        price_usd,
        old_price,
        discount_percentage,
        priority = 0,
        sizes = [],
        media = [],
        colors = [],
        top_sale = false,
        limited_ition, // backward compat typo handling (ignored)
        limited_edition = false,
        season = [],
        color,
        category_id = null,
        subcategory_id = null,
        extra_category_ids = [],
        category_priorities = {},
        top_sale_priority = 0,
        fabric_composition = "",
        has_lining = false,
        lining_description = "",
        availability_status = "available",
        recommended_product_ids = [],
      } = body || {};

      if (!name || typeof price !== "number") {
        return NextResponse.json(
          { error: "Missing required fields: name, price" },
          { status: 400 }
        );
      }

      const parsedExtraIds = parseExtraCategoryIds(
        extra_category_ids,
        category_id != null ? Number(category_id) : null
      );
      const { category_priorities: normalizedPriorities, priority: normalizedPriority } =
        buildCategoryPrioritiesForSave(
          parseCategoryPrioritiesFromDb(category_priorities),
          category_id != null ? Number(category_id) : null,
          parsedExtraIds,
          Number(priority) || 0
        );

      const product = await sqlPostProduct({
        name,
        name_en,
        name_de,
        description,
        description_en,
        description_de,
        price,
        price_eur: typeof price_eur === "number" ? price_eur : null,
        price_usd: typeof price_usd === "number" ? price_usd : null,
        old_price,
        discount_percentage,
        priority: normalizedPriority,
        sizes: Array.isArray(sizes)
          ? (
              sizes as (
                | string
                | {
                    size: string;
                    stock?: number | string;
                    weight_grams?: number | string | null;
                  }
              )[]
            ).map((s) =>
              typeof s === "string"
                ? { size: s, stock: 0, weight_grams: null }
                : {
                    size: s.size,
                    stock: Number(s.stock ?? 0),
                    weight_grams:
                      s.weight_grams == null || s.weight_grams === ""
                        ? null
                        : Math.max(0, Math.round(Number(s.weight_grams)) || 0),
                  }
            )
          : [],
        media,
        top_sale,
        limited_edition:
          typeof limited_ition === "boolean" ? limited_ition : limited_edition,
        season,
        color,
        category_id,
        subcategory_id,
        extra_category_ids: parsedExtraIds,
        category_priorities: normalizedPriorities,
        top_sale_priority: Number(top_sale_priority) || 0,
        fabric_composition,
        has_lining,
        lining_description,
        colors,
        availability_status,
        recommended_product_ids: Array.isArray(recommended_product_ids)
          ? recommended_product_ids
              .map((id) => Number(id))
              .filter((id) => Number.isInteger(id) && id > 0)
          : [],
      });

      return NextResponse.json(product, { status: 201 });
    }

    // Multipart form fallback
    const formData = await req.formData();

    const name = formData.get("name") as string;
    const price = Number(formData.get("price"));
    const priceEur = formData.get("price_eur")
      ? Number(formData.get("price_eur"))
      : null;
    const priceUsd = formData.get("price_usd")
      ? Number(formData.get("price_usd"))
      : null;
    const oldPrice = formData.get("old_price")
      ? Number(formData.get("old_price"))
      : null;
    const discountPercentage = formData.get("discount_percentage")
      ? Number(formData.get("discount_percentage"))
      : null;
    const priority = formData.get("priority")
      ? Number(formData.get("priority"))
      : 0;
    const description = formData.get("description") as string;
    const sizesRaw = formData.get("sizes") as string;
    const images = formData.getAll("images") as File[];
    const topSale = formData.get("top_sale") === "true";
    const limitedEdition = formData.get("limited_edition") === "true";
    const color = formData.get("color")?.toString();
    const seasonsRaw = formData.get("seasons") as string | null;
    const season = seasonsRaw ? seasonsRaw.split(",").map((s) => s.trim()) : [];
    const categoryId = formData.get("category_id")
      ? Number(formData.get("category_id"))
      : null;
    const subcategoryId = formData.get("subcategory_id")
      ? Number(formData.get("subcategory_id"))
      : null;
    const fabricComposition =
      formData.get("fabric_composition")?.toString() || "";
    const hasLining = formData.get("has_lining") === "true";
    const liningDescription =
      formData.get("lining_description")?.toString() || "";

    if (!name || !price) {
      return NextResponse.json(
        { error: "Missing required fields: name, price" },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), "product-images");
    await mkdir(uploadDir, { recursive: true });

    const savedMedia: { type: "photo" | "video"; url: string }[] = [];

    for (const image of images) {
      const arrayBuffer = await image.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const ext = image.name.split(".").pop();
      const uniqueName = `${crypto.randomUUID()}.${ext}`;
      const filePath = path.join(uploadDir, uniqueName);

      await writeFile(filePath, buffer);

      const fileType = getFileType(image.type, image.name);
      console.log(
        `📁 Product file: ${image.name}, MIME: ${image.type}, Type: ${fileType}, URL: ${uniqueName}`
      );

      savedMedia.push({ type: fileType, url: uniqueName });
    }

    console.log("📦 Product media to save:", savedMedia);

    const parsedSizes = JSON.parse(sizesRaw); // ["S", "M", "L"]

    const product = await sqlPostProduct({
      name,
      description,
      price,
      price_eur: priceEur,
      price_usd: priceUsd,
      old_price: oldPrice,
      discount_percentage: discountPercentage,
      priority,
      top_sale: topSale,
      limited_edition: limitedEdition,
      season,
      color,
      category_id: categoryId,
      subcategory_id: subcategoryId,
      fabric_composition: fabricComposition,
      has_lining: hasLining,
      lining_description: liningDescription,
      sizes: parsedSizes.map((size: string) => ({
        size,
        stock: 5,
      })),
      media: savedMedia,
    });

    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    console.error("[POST /products]", error);
    return NextResponse.json(
      { error: "Failed to create product" },
      { status: 500 }
    );
  }
}
