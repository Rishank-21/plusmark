import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CatalogCategoryRecord,
  CatalogExcelDataset,
  CatalogOptionRecord,
  CatalogProductRecord,
  CatalogSeriesRecord,
  CatalogVariantRecord
} from "@/lib/server/catalog-excel";
import type { CatalogImportPlan } from "@/lib/server/catalog-import-planner";

export interface CatalogDatasetFilter {
  categoryId?: string | null;
  seriesId?: string | null;
  status?: "active" | "published" | "draft" | null;
  search?: string | null;
}

export async function fetchCatalogExcelDataset(
  client: SupabaseClient,
  filter?: CatalogDatasetFilter
): Promise<CatalogExcelDataset> {
  const [serRes, catRes, prodRes, optRes, varRes] = await Promise.all([
    client.from("series").select("id,name,rank").order("rank").limit(100),
    client.from("categories").select("id,name,parent_id,sort_order").order("sort_order").limit(300),
    client
      .from("products")
      .select(
        "id,slug,name,category_id,series_id,subcategory_ids,board_type,surface_kind,magnetic,double_sided,surface,frame,corners,hsn_code,gst_rate,blurb,specs,tags,price_mode,minimum_order_quantity,bulk_suggestion_quantity,published,featured,enquiry_only,sort_order,amazon_price_inr,flipkart_price_inr"
      )
      .is("deleted_at", null)
      .order("name")
      .limit(2000),
    client
      .from("product_options")
      .select("product_id,name,kind,product_option_values(value,swatch_hex,sort_order)")
      .limit(3000),
    client
      .from("product_variants")
      .select("id,product_id,sku,title,options,price_mode,price_inr,compare_at_inr,stock,weight_g,length_cm,breadth_cm,height_cm,pack_qty,available,sort_order")
      .eq("pack_qty", 1)
      .order("sort_order")
      .limit(10000)
  ]);

  if (serRes.error) throw new Error(serRes.error.message);
  if (catRes.error) throw new Error(catRes.error.message);
  if (prodRes.error) throw new Error(prodRes.error.message);
  if (optRes.error) throw new Error(optRes.error.message);
  let varData = varRes.data;
  if (varRes.error) {
    if (/length_cm|breadth_cm|height_cm/i.test(varRes.error.message)) {
      const fbVarRes = await client
        .from("product_variants")
        .select("id,product_id,sku,title,options,price_mode,price_inr,compare_at_inr,stock,weight_g,pack_qty,available,sort_order")
        .eq("pack_qty", 1)
        .order("sort_order")
        .limit(10000);
      if (fbVarRes.error) throw new Error(fbVarRes.error.message);
      varData = (fbVarRes.data ?? []).map((v) => ({
        ...v,
        length_cm: null,
        breadth_cm: null,
        height_cm: null
      }));
    } else {
      throw new Error(varRes.error.message);
    }
  }

  let products = (prodRes.data ?? []) as CatalogProductRecord[];
  const variants = (varData ?? []) as CatalogVariantRecord[];

  if (filter) {
    if (filter.categoryId) {
      products = products.filter((p) => p.category_id === filter.categoryId);
    }
    if (filter.seriesId) {
      products = products.filter((p) =>
        filter.seriesId === "__general__" ? !p.series_id : p.series_id === filter.seriesId
      );
    }
    if (filter.status === "published") {
      products = products.filter((p) => Boolean(p.published));
    } else if (filter.status === "draft") {
      products = products.filter((p) => !p.published);
    }
    const needle = filter.search?.trim().toLowerCase();
    if (needle) {
      const prodIdsWithMatchingSku = new Set(
        variants
          .filter((v) => v.sku.toLowerCase().includes(needle) || v.title.toLowerCase().includes(needle))
          .map((v) => v.product_id)
      );
      products = products.filter(
        (p) =>
          p.name.toLowerCase().includes(needle) ||
          p.slug.toLowerCase().includes(needle) ||
          prodIdsWithMatchingSku.has(p.id)
      );
    }
  }

  return {
    series: (serRes.data ?? []) as CatalogSeriesRecord[],
    categories: (catRes.data ?? []) as CatalogCategoryRecord[],
    products,
    options: (optRes.data ?? []) as CatalogOptionRecord[],
    variants
  };
}

async function syncColourOption(
  client: SupabaseClient,
  productId: string,
  colours: { value: string; swatch_hex: string }[]
) {
  const { data: existingOpts, error: optErr } = await client
    .from("product_options")
    .select("id,kind,name")
    .eq("product_id", productId);
  if (optErr) throw new Error(optErr.message);

  const colorOpt = (existingOpts ?? []).find(
    (o) => o.kind === "color" || o.name.toLowerCase().includes("col")
  );

  if (colours.length === 0) {
    if (colorOpt) {
      const { error } = await client.from("product_options").delete().eq("id", colorOpt.id);
      if (error) throw new Error(error.message);
    }
    return;
  }

  let optionId = colorOpt?.id;
  if (!optionId) {
    const { data: inserted, error: insErr } = await client
      .from("product_options")
      .insert({
        product_id: productId,
        name: "Colour",
        kind: "color",
        sort_order: (existingOpts ?? []).length
      })
      .select("id")
      .single();
    if (insErr) throw new Error(insErr.message);
    optionId = inserted.id as string;
  } else {
    const { error: delErr } = await client
      .from("product_option_values")
      .delete()
      .eq("option_id", optionId);
    if (delErr) throw new Error(delErr.message);
  }

  const { error: valErr } = await client.from("product_option_values").insert(
    colours.map((c, idx) => ({
      option_id: optionId,
      value: c.value,
      swatch_hex: c.swatch_hex,
      sort_order: idx
    }))
  );
  if (valErr) throw new Error(valErr.message);
}

async function ensureSizeOptionValue(client: SupabaseClient, productId: string, sizeValue: string) {
  const { data: existingOpts, error: optErr } = await client
    .from("product_options")
    .select("id,kind,name,product_option_values(id,value,sort_order)")
    .eq("product_id", productId);
  if (optErr) throw new Error(optErr.message);

  const sizeOpt = (existingOpts ?? []).find((o) => o.kind === "size" || o.name.toLowerCase() === "size");
  if (!sizeOpt) {
    const { data: created, error } = await client
      .from("product_options")
      .insert({ product_id: productId, name: "Size", kind: "size", sort_order: 0 })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const { error: vErr } = await client
      .from("product_option_values")
      .insert({ option_id: created.id, value: sizeValue, sort_order: 0 });
    if (vErr) throw new Error(vErr.message);
    return;
  }

  const existingVals = (sizeOpt.product_option_values ?? []) as { value: string; sort_order: number }[];
  if (!existingVals.some((v) => v.value.toLowerCase() === sizeValue.toLowerCase())) {
    const { error } = await client.from("product_option_values").insert({
      option_id: sizeOpt.id,
      value: sizeValue,
      sort_order: existingVals.length
    });
    if (error) throw new Error(error.message);
  }
}

export async function applyCatalogImportPlan(
  client: SupabaseClient,
  plan: CatalogImportPlan
): Promise<{ touchedSlugs: string[] }> {
  const touchedSlugs = new Set<string>();
  const newlyPricedProductIds = new Set<string>();

  // 1. Update product-level attributes, series, category, features, tags, and colour options
  for (const pu of plan.productUpdates) {
    touchedSlugs.add(pu.productSlug);
    if (Object.keys(pu.patch).length > 0) {
      const { error } = await client.from("products").update(pu.patch).eq("id", pu.productId);
      if (error) throw new Error(`Product "${pu.productName}": ${error.message}`);
    }
    if (pu.coloursUpdate !== undefined && pu.coloursUpdate !== null) {
      await syncColourOption(client, pu.productId, pu.coloursUpdate);
    }
  }

  // 2. Update variant prices, MRPs, stocks, availability, SKU/size, weights & box dimensions
  const explicitEnquiryTrueIds = new Set(
    plan.productUpdates.filter((pu) => pu.patch.enquiry_only === true).map((pu) => pu.productId)
  );
  const BATCH_SIZE = 20;
  for (let i = 0; i < plan.variantUpdates.length; i += BATCH_SIZE) {
    const batch = plan.variantUpdates.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((ch) => {
        touchedSlugs.add(ch.productSlug);
        if (ch.newPriceMode === "fixed" && ch.newPriceInr !== null) {
          newlyPricedProductIds.add(ch.productId);
        }
        const patch: Record<string, unknown> = {
          price_mode: ch.newPriceMode,
          price_inr: ch.newPriceInr,
          compare_at_inr: ch.newMrpInr,
          stock: ch.newStock,
          available: ch.newAvailable,
          weight_g: ch.newWeightG,
          length_cm: ch.newLengthCm,
          breadth_cm: ch.newBreadthCm,
          height_cm: ch.newHeightCm
        };
        if (ch.sku && ch.sku !== ch.oldSku) patch.sku = ch.sku;
        if (ch.newSize) {
          patch.title = ch.newSize;
          patch.options = { Size: ch.newSize };
        }
        return client.from("product_variants").update(patch).eq("id", ch.variantId);
      })
    );
    const failed = results.find((r) => r.error)?.error;
    if (failed) throw new Error(failed.message);
  }

  for (const pid of newlyPricedProductIds) {
    const prodUpdate: Record<string, unknown> = { price_mode: "fixed" };
    if (!explicitEnquiryTrueIds.has(pid)) prodUpdate.enquiry_only = false;
    await client.from("products").update(prodUpdate).eq("id", pid);
  }

  // 3. Create new variants on existing products
  for (const nv of plan.newVariants) {
    touchedSlugs.add(nv.productSlug);
    await ensureSizeOptionValue(client, nv.productId, nv.size);
    const { error } = await client.from("product_variants").insert({
      product_id: nv.productId,
      sku: nv.sku,
      title: nv.size,
      options: { Size: nv.size },
      price_mode: nv.priceMode,
      price_inr: nv.priceInr,
      compare_at_inr: nv.compareAtInr,
      stock: nv.stock,
      weight_g: nv.weightG,
      length_cm: nv.lengthCm,
      breadth_cm: nv.breadthCm,
      height_cm: nv.heightCm,
      pack_qty: 1,
      available: nv.available !== false,
      sort_order: 99
    });
    if (error) throw new Error(`New size "${nv.size}" for "${nv.productName}": ${error.message}`);
  }

  // 4. Create brand-new products with their sizes, colours, attributes & specs
  for (const np of plan.newProducts) {
    touchedSlugs.add(np.slug);
    const hasFixed = np.variants.some((v) => v.priceMode === "fixed" && v.priceInr !== null);
    const { data: createdProd, error: prodErr } = await client
      .from("products")
      .insert({
        slug: np.slug,
        name: np.name,
        category_id: np.categoryId,
        series_id: np.seriesId,
        board_type: np.boardType,
        surface_kind: np.surfaceKind,
        magnetic: np.magnetic,
        double_sided: np.doubleSided,
        surface: np.surface,
        frame: np.frame,
        corners: np.corners,
        hsn_code: np.hsnCode,
        gst_rate: np.gstRate,
        minimum_order_quantity: np.moq,
        bulk_suggestion_quantity: np.bulkQty,
        published: np.published,
        featured: np.featured,
        enquiry_only: np.enquiryOnly,
        price_mode: hasFixed ? "fixed" : "on_request",
        blurb: np.blurb,
        amazon_price_inr: np.amazonPriceInr,
        flipkart_price_inr: np.flipkartPriceInr,
        specs: np.specs,
        tags: np.tags
      })
      .select("id")
      .single();
    if (prodErr) throw new Error(`New product "${np.name}": ${prodErr.message}`);

    const newProdId = createdProd.id as string;

    // Create Size option + values
    const { data: sizeOpt, error: soErr } = await client
      .from("product_options")
      .insert({ product_id: newProdId, name: "Size", kind: "size", sort_order: 0 })
      .select("id")
      .single();
    if (soErr) throw new Error(soErr.message);

    const { error: svErr } = await client.from("product_option_values").insert(
      np.variants.map((v, idx) => ({
        option_id: sizeOpt.id,
        value: v.size,
        sort_order: idx
      }))
    );
    if (svErr) throw new Error(svErr.message);

    if (np.colours.length > 0) {
      await syncColourOption(client, newProdId, np.colours);
    }

    const { error: varErr } = await client.from("product_variants").insert(
      np.variants.map((v, idx) => ({
        product_id: newProdId,
        sku: v.sku,
        title: v.size,
        options: { Size: v.size },
        price_mode: v.priceMode,
        price_inr: v.priceInr,
        compare_at_inr: v.compareAtInr,
        stock: v.stock,
        weight_g: v.weightG,
        length_cm: v.lengthCm,
        breadth_cm: v.breadthCm,
        height_cm: v.heightCm,
        pack_qty: 1,
        available: v.available !== false,
        sort_order: idx + 1
      }))
    );
    if (varErr) throw new Error(varErr.message);
  }

  if (plan.variantUpdates.some((v) => v.newPriceMode === "fixed" && v.newPriceInr !== null)) {
    await client.from("store_settings").update({ price_includes_gst: true }).eq("id", true);
  }

  return { touchedSlugs: Array.from(touchedSlugs) };
}
