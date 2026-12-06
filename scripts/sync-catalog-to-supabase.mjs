#!/usr/bin/env node
/**
 * Syncs the compiled Excel + Drive storefront catalog (src/lib/catalog.ts + src/data/catalog.json)
 * to a Supabase project over the REST API using SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY.
 *
 * Usage:
 *   node scripts/sync-catalog-to-supabase.mjs           # dry-run summary (safe)
 *   node scripts/sync-catalog-to-supabase.mjs --apply   # upserts all tables + sets price_includes_gst=true
 */
import { createClient } from "@supabase/supabase-js";
import { build } from "esbuild";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import process from "node:process";

const ROOT = process.cwd();
const apply = process.argv.includes("--apply");

function loadEnv() {
  const env = { ...process.env };
  for (const file of [".env.local", ".env"]) {
    const abs = resolve(ROOT, file);
    if (!existsSync(abs)) continue;
    for (const line of readFileSync(abs, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!m || line.trim().startsWith("#")) continue;
      if (!env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
    }
  }
  return env;
}

async function compileCatalog() {
  mkdirSync(resolve(ROOT, ".work"), { recursive: true });
  const out = resolve(ROOT, ".work/sync-catalog.bundle.mjs");
  await build({
    stdin: {
      contents: `
        export * from "./src/lib/catalog.ts";
        export * from "./src/lib/product-colours.ts";
      `,
      resolveDir: ROOT,
      loader: "ts"
    },
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: out,
    alias: { "@": resolve(ROOT, "src") },
    loader: { ".json": "json" },
    logLevel: "error"
  });
  const mod = await import(pathToFileURL(out).href + "?t=" + Date.now());
  rmSync(out, { force: true });
  return mod;
}

function uniqueSkuFactory() {
  const used = new Set();
  return (base, fallbackIndex) => {
    let candidate = String(base || `PM-${fallbackIndex}`).trim();
    let i = fallbackIndex || 1;
    while (used.has(candidate)) {
      candidate = `${base}-${i++}`;
    }
    used.add(candidate);
    return candidate;
  };
}

function assertOk(res, label) {
  if (res.error) {
    throw new Error(`${label}: ${res.error.message} (${res.error.code ?? "err"})`);
  }
  return res.data;
}

async function main() {
  const env = loadEnv();
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  const cat = await compileCatalog();
  const totalVariants = cat.allProducts.reduce((sum, p) => sum + p.variants.length, 0);
  const pricedVariants = cat.allProducts.reduce(
    (sum, p) => sum + p.variants.filter((v) => v.priceInr !== null && v.priceMode !== "on_request").length,
    0
  );

  console.log(`Compiled catalog: ${cat.categories.length} categories, ${cat.seriesList.length} series, ${cat.allProducts.length} products, ${totalVariants} variants (${pricedVariants} priced).`);

  if (!apply) {
    console.log("Dry-run only. Re-run with --apply when ready to write to Supabase.");
    console.log(`Target NEXT_PUBLIC_SUPABASE_URL: ${url || "(unset)"}`);
    console.log(`SUPABASE_SECRET_KEY present: ${Boolean(key)}`);
    return;
  }

  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY in environment or .env.local.");
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const uniqueSku = uniqueSkuFactory();

  // 1. Store settings: mark prices GST-inclusive so server compute_cart matches storefront prices
  assertOk(
    await supabase.from("store_settings").update({ price_includes_gst: true }).eq("id", true),
    "store_settings.update"
  );

  // 2. Series
  const seriesRows = cat.seriesList.map((s) => ({
    id: s.id,
    name: s.name,
    rank: s.rank,
    surface: s.surface,
    frame: s.frame,
    corners: s.corners,
    sizes: s.sizes
  }));
  assertOk(await supabase.from("series").upsert(seriesRows, { onConflict: "id" }), "series.upsert");

  // 3. Categories + subcategories
  const categoryRows = [];
  let sort = 0;
  for (const c of cat.categories) {
    categoryRows.push({
      id: c.id,
      parent_id: null,
      name: c.name,
      description: c.description,
      subject: c.subject,
      image: c.image,
      sort_order: sort++,
      active: true,
      default_gst_rate: 18
    });
    let subSort = 0;
    for (const sub of c.subcategories) {
      categoryRows.push({
        id: sub.id,
        parent_id: c.id,
        name: sub.name,
        description: null,
        subject: null,
        image: sub.image,
        sort_order: subSort++,
        active: true,
        default_gst_rate: 18
      });
    }
  }
  assertOk(await supabase.from("categories").upsert(categoryRows, { onConflict: "id" }), "categories.upsert");

  // Check optional migration-16 marketplace columns before product payload build
  const mpProbe = await supabase.from("products").select("amazon_url").limit(1);
  const hasMarketplaceCols = !mpProbe.error;

  // 4. Products, media, options & variants
  let pOrder = 0;
  let syncedVariants = 0;
  for (const p of cat.allProducts) {
    const anyPriced = p.variants.some((v) => v.priceInr !== null && v.priceMode !== "on_request");
    const mergedTags = [...new Set([...(p.tags ?? []), ...(p.keywords ?? [])])];

    const productRow = {
      slug: p.slug,
      name: p.name,
      brand: "Plusmark",
      category_id: p.categoryId,
      series_id: p.seriesId,
      subcategory_ids: p.subcategoryIds ?? [],
      surface: p.surface,
      frame: p.frame,
      corners: p.corners,
      magnetic: p.magnetic,
      double_sided: p.doubleSided,
      board_type: p.boardType,
      surface_kind: p.surfaceKind,
      blurb: p.blurb,
      description: p.description,
      specs: p.specs ?? [],
      video_id: p.videoId,
      tags: mergedTags,
      price_mode: anyPriced ? "fixed" : "on_request",
      gst_rate: p.gstRatePercent ?? 18,
      hsn_code: p.hsnCode ?? null,
      minimum_order_quantity: p.minimumOrderQuantity ?? 1,
      bulk_suggestion_quantity: p.bulkSuggestionQuantity ?? 10,
      enquiry_only: p.enquiryOnly ?? false,
      needs_data: p.needsData ?? false,
      published: p.published !== false,
      featured: p.featured ?? false,
      sort_order: pOrder++,
      deleted_at: null,
      ...(hasMarketplaceCols
        ? {
            amazon_url: p.amazonUrl ?? null,
            amazon_price_inr: p.amazonPriceInr ?? null,
            flipkart_url: p.flipkartUrl ?? null,
            flipkart_price_inr: p.flipkartPriceInr ?? null
          }
        : {})
    };

    const upsertedProduct = assertOk(
      await supabase.from("products").upsert(productRow, { onConflict: "slug" }).select("id").single(),
      `products.upsert(${p.slug})`
    );
    const pid = upsertedProduct.id;

    // Replace product_media (gallery + A+ banners)
    assertOk(await supabase.from("product_media").delete().eq("product_id", pid), `product_media.delete(${p.slug})`);
    const mediaRows = [];
    let mo = 0;
    for (const m of p.media ?? []) {
      mediaRows.push({
        product_id: pid,
        public_id: m.publicId,
        alt: m.alt,
        width: m.width,
        height: m.height,
        source: m.source || "product",
        sort_order: mo++
      });
    }
    for (const am of p.aPlusMedia ?? []) {
      mediaRows.push({
        product_id: pid,
        public_id: am.publicId,
        alt: am.alt,
        width: am.width,
        height: am.height,
        source: "a_plus",
        sort_order: mo++
      });
    }
    if (mediaRows.length > 0) {
      assertOk(await supabase.from("product_media").insert(mediaRows), `product_media.insert(${p.slug})`);
    }

    // Option axes: Size (+ Pack when multi-pack present + Colour when cloth colours exist)
    const sizeOpt = assertOk(
      await supabase
        .from("product_options")
        .upsert({ product_id: pid, name: "Size", kind: "size", sort_order: 0 }, { onConflict: "product_id,name" })
        .select("id")
        .single(),
      `product_options.size(${p.slug})`
    );

    const uniqueSizes = [...new Map(p.variants.map((v) => [v.size.label, v.size])).values()];
    if (uniqueSizes.length > 0) {
      assertOk(
        await supabase.from("product_option_values").upsert(
          uniqueSizes.map((s, idx) => ({
            option_id: sizeOpt.id,
            value: s.label,
            width_cm: s.widthCm,
            height_cm: s.heightCm,
            sort_order: idx
          })),
          { onConflict: "option_id,value" }
        ),
        `product_option_values.size(${p.slug})`
      );
    }

    const hasPacks = p.variants.some((v) => (v.packQty ?? 1) > 1);
    if (hasPacks) {
      const packOpt = assertOk(
        await supabase
          .from("product_options")
          .upsert({ product_id: pid, name: "Pack", kind: "custom", sort_order: 1 }, { onConflict: "product_id,name" })
          .select("id")
          .single(),
        `product_options.pack(${p.slug})`
      );
      const packValues = ["Single", ...[...new Set(p.variants.map((v) => v.packQty ?? 1).filter((q) => q > 1))].map((q) => `Pack of ${q}`)];
      assertOk(
        await supabase.from("product_option_values").upsert(
          packValues.map((val, idx) => ({ option_id: packOpt.id, value: val, sort_order: idx })),
          { onConflict: "option_id,value" }
        ),
        `product_option_values.pack(${p.slug})`
      );
    }

    const colours = cat.productColours(p.slug, p.colours);
    if (colours.length > 0) {
      const colOpt = assertOk(
        await supabase
          .from("product_options")
          .upsert({ product_id: pid, name: "Colour", kind: "color", sort_order: 2 }, { onConflict: "product_id,name" })
          .select("id")
          .single(),
        `product_options.colour(${p.slug})`
      );
      assertOk(
        await supabase.from("product_option_values").upsert(
          colours.map((c, idx) => ({
            option_id: colOpt.id,
            value: c,
            swatch_hex: cat.swatchHexForColour(c),
            sort_order: idx
          })),
          { onConflict: "option_id,value" }
        ),
        `product_option_values.colour(${p.slug})`
      );
    }

    // Variants
    const hash = [...p.slug].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36).toUpperCase().slice(0, 4);
    const variantRows = p.variants.map((v, vo) => {
      const pack = v.packQty ?? 1;
      const options = hasPacks ? { Size: v.size.label, Pack: pack > 1 ? `Pack of ${pack}` : "Single" } : { Size: v.size.label };
      const title = hasPacks ? `${v.size.label} / ${options.Pack}` : v.size.label;
      const isPriced = v.priceInr !== null && v.priceMode !== "on_request";
      return {
        product_id: pid,
        sku: uniqueSku(v.sku || `${v.sku}-${hash}`, vo + 1),
        external_ref: v.id,
        title,
        options,
        price_mode: isPriced ? "fixed" : "on_request",
        price_inr: isPriced ? v.priceInr : null,
        compare_at_inr: isPriced ? (v.compareAtInr ?? null) : null,
        stock: 0,
        track_inventory: false,
        allow_backorder: true,
        available: v.available,
        lead_time_days: v.leadTimeDays ?? 3,
        pack_qty: pack,
        weight_g: v.weightKg ? Math.round(v.weightKg * 1000) : null,
        image_public_id: v.imageOverride?.publicId ?? null,
        sort_order: vo
      };
    });

    if (variantRows.length > 0) {
      assertOk(
        await supabase.from("product_variants").upsert(variantRows, { onConflict: "external_ref" }),
        `product_variants.upsert(${p.slug})`
      );
      syncedVariants += variantRows.length;
    }

    // Remove stale Pack option axis when single-board variants only remain, and disable retired variants
    const activeOptionNames = colours.length > 0 ? ["Size", "Colour"] : ["Size"];
    await supabase.from("product_options").delete().eq("product_id", pid).not("name", "in", `(${activeOptionNames.map((n) => `"${n}"`).join(",")})`);
    const keepRefs = new Set(variantRows.map((v) => v.external_ref));
    const { data: existingVars } = await supabase.from("product_variants").select("id,external_ref").eq("product_id", pid);
    const staleIds = (existingVars ?? []).filter((v) => !v.external_ref || !keepRefs.has(v.external_ref)).map((v) => v.id);
    if (staleIds.length > 0) {
      await supabase.from("product_variants").update({ available: false }).in("id", staleIds);
    }
  }

  console.log(`Supabase sync complete: ${cat.categories.length} categories, ${cat.allProducts.length} products, ${syncedVariants} variants.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
