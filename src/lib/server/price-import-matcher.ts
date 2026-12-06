import type { ParsedSheetTable } from "@/lib/server/spreadsheet-parser";

export interface DbProductForImport {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  series_id: string | null;
  board_type: string;
  surface_kind: string;
  double_sided: boolean;
  price_mode: string;
  enquiry_only: boolean;
}

export interface DbVariantForImport {
  id: string;
  product_id: string;
  sku: string;
  title: string;
  options: Record<string, string> | null;
  price_mode: string;
  price_inr: number | string | null;
  compare_at_inr: number | string | null;
  weight_g: number | null;
  pack_qty: number;
  available: boolean;
}

export interface PriceImportDiffItem {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  sku: string;
  variantTitle: string;
  sheetRow: number;
  sheetName: string;
  matchedBy: "sku" | "frame+board+size";
  oldPriceInr: number | null;
  newPriceInr: number | null;
  oldMrpInr: number | null;
  newMrpInr: number | null;
  oldWeightG: number | null;
  newWeightG: number | null;
  oldPriceMode: string;
  newPriceMode: "fixed" | "on_request";
}

export interface PriceImportMatchReport {
  sheetName: string;
  totalRows: number;
  matchedChanges: PriceImportDiffItem[];
  unchangedCount: number;
  skippedPackRows: number;
  unmatchedRows: { row: number; reason: string; preview: string }[];
}

function normKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findColumn(headers: string[], aliases: string[], excludeSubstrings: string[] = []): string | null {
  for (const alias of aliases) {
    for (const h of headers) {
      const k = normKey(h);
      if (excludeSubstrings.some((ex) => k.includes(ex))) continue;
      if (k === alias) return h;
    }
  }
  return null;
}

function parsePositiveNum(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,\s]/g, "").trim();
  if (!cleaned || /^(na|n\/a|none|on\s*request|-)$/i.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function parseWeightGrams(raw: string | undefined, headerName: string | null): number | null {
  const n = parsePositiveNum(raw);
  if (n === null) return null;
  const hk = headerName ? normKey(headerName) : "";
  if (hk.includes("kg")) return Math.round(n * 1000);
  if (hk.includes("gram") || hk === "weightg" || hk.endsWith("g")) return Math.round(n);
  // Client sheets use kg decimals (e.g. 1, 1.5, 3.85, 12.4) while direct DB exports use grams (>= 100)
  return n < 100 ? Math.round(n * 1000) : Math.round(n);
}

/** Normalizes `1*1`, `4*5`, `5 x 4 ft`, `1.5*2`, etc. into canonical sorted-ft pair key `1x1`, `4x5`, `1.5x2`. */
function normalizeSizeKey(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/\bft\b|\bfeet\b/g, "")
    .replace(/[×*xX]/g, "x")
    .replace(/\s+/g, "");
  const m = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(cleaned);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    return `${lo}x${hi}`;
  }
  return cleaned.replace(/[^a-z0-9]/g, "");
}

function parsePackQty(raw: string | undefined): number {
  if (!raw) return 1;
  const m = /(\d+)/.exec(raw);
  if (m) return Math.max(1, Number(m[1]));
  return 1;
}

function resolveSeriesIdFromFrame(rawFrame: string): string | null {
  const s = rawFrame.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("metallic")) return "metallic-premium";
  if (s.includes("eco") && s.includes("reg")) return "eco-regular";
  if (s.includes("eco") && s.includes("20")) return "eco-regular";
  if (s.includes("eco")) return "eco-premium";
  if (s.includes("deluxe")) return "deluxe-standard";
  return null;
}

function resolveProductByFrameAndBoard(
  rawFrame: string,
  rawBoard: string,
  products: DbProductForImport[]
): DbProductForImport | null {
  const b = rawBoard.trim().toLowerCase();
  const seriesId = resolveSeriesIdFromFrame(rawFrame);
  if (!b) return null;

  let wantCategory = "";
  let wantBoardType = "";
  let wantSurfaceKind = "";
  let wantDoubleSided = false;

  if (b.includes("both") || b.includes("double side") || b.includes("dual")) {
    wantCategory = "double-sided-boards";
    wantDoubleSided = true;
  } else if (b.includes("chalk") || b.includes("c/b")) {
    wantCategory = "chalk-boards";
    wantSurfaceKind = "chalk";
    wantBoardType = b.includes("ceramic") || b.includes("cer.")
      ? "ceramic"
      : b.includes("non") || !b.includes("mag")
        ? "non-magnetic"
        : "magnetic";
  } else if (b.includes("adc") || b.includes("acrylic")) {
    wantCategory = "acrylic-door-cover-notice-boards";
    wantSurfaceKind = "pin-up";
  } else if (b.includes("notice") || b.includes("n/b") || b.includes("pin")) {
    wantCategory = "notice-boards";
    wantSurfaceKind = "pin-up";
  } else if (b.includes("w/b") || b.includes("white") || b.includes("marker")) {
    wantCategory = "white-boards";
    wantSurfaceKind = "marker";
    wantBoardType = b.includes("ceramic") || b.includes("cer.")
      ? "ceramic"
      : b.includes("non")
        ? "non-magnetic"
        : b.includes("mag")
          ? "magnetic"
          : "non-magnetic";
  }

  if (!wantCategory) return null;

  // Exact structural match
  const candidates = products.filter((p) => {
    if (wantCategory && p.category_id !== wantCategory) return false;
    if (seriesId && p.series_id !== seriesId) return false;
    if (wantDoubleSided && !p.double_sided) return false;
    if (wantSurfaceKind && p.surface_kind !== wantSurfaceKind) return false;
    if (wantBoardType && p.board_type !== wantBoardType) return false;
    return true;
  });

  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1) return candidates[0];

  // Fallback fuzzy token match on slug/name when custom names exist
  const frameToken = seriesId ?? "";
  return (
    products.find(
      (p) =>
        (!frameToken || p.series_id === frameToken || p.slug.includes(frameToken)) &&
        (!wantCategory || p.category_id === wantCategory) &&
        (!wantBoardType || p.board_type === wantBoardType)
    ) ?? null
  );
}

/**
 * Matches parsed spreadsheet rows from either client multi-column sheets (`Frame`, `Board Type`, `Size`,
 * `price with gst`, `mrp`, `weight`) OR direct SKU exports (`sku`, `price_inr`, `compare_at_inr`, `weight_g`)
 * against existing Supabase products & variants.
 */
export function matchPricingTable(
  tables: ParsedSheetTable[],
  products: DbProductForImport[],
  variants: DbVariantForImport[]
): PriceImportMatchReport {
  const bestTable =
    tables.find((t) =>
      t.headers.some((h) => /(pricewithgst|priceinr|mrp|sku)/i.test(normKey(h)))
    ) ?? tables[0];

  if (!bestTable) {
    return {
      sheetName: "Sheet1",
      totalRows: 0,
      matchedChanges: [],
      unchangedCount: 0,
      skippedPackRows: 0,
      unmatchedRows: []
    };
  }

  const headers = bestTable.headers;
  const colSku = findColumn(headers, ["sku", "skucode", "sellersku", "modelsku", "productsku", "imagename"]);
  const colFrame = findColumn(headers, ["frame", "series", "grade", "framegrade", "seriesid"]);
  const colBoard = findColumn(headers, ["boardtype", "producttype", "category", "board", "productname"]);
  const colSlug = findColumn(headers, ["slug", "productslug"]);
  const colSize = findColumn(headers, ["size", "sizelabel", "boardsizes", "dimension", "dimensions"]);
  const colPack = findColumn(headers, ["imagetype", "pack", "packqty", "packsize"]);
  const colPrice = findColumn(headers, [
    "pricewithgst",
    "priceinr",
    "sellingprice",
    "price",
    "ourprice",
    "saleprice",
    "rate"
  ]);
  const colMrp = findColumn(headers, ["mrp", "mrpinr", "compareatinr", "listprice", "maxretailprice"]);
  const colWeight = findColumn(headers, ["weightg", "weightgrams", "weightkg", "weight", "itemweight"]);

  if (!colPrice && !colMrp && !colWeight) {
    throw new Error(
      `Could not find a Price, MRP, or Weight column in "${bestTable.sheetName}". Headers found: ${headers.join(", ")}`
    );
  }

  const productById = new Map(products.map((p) => [p.id, p]));
  const productBySlug = new Map(products.map((p) => [p.slug.toLowerCase(), p]));
  const variantsByProduct = new Map<string, DbVariantForImport[]>();
  const variantsBySku = new Map<string, DbVariantForImport[]>();
  for (const v of variants) {
    const pList = variantsByProduct.get(v.product_id) ?? [];
    pList.push(v);
    variantsByProduct.set(v.product_id, pList);
    const sk = v.sku.trim().toLowerCase();
    if (sk) {
      const sList = variantsBySku.get(sk) ?? [];
      sList.push(v);
      variantsBySku.set(sk, sList);
    }
  }

  const matchedChanges: PriceImportDiffItem[] = [];
  const unmatchedRows: { row: number; reason: string; preview: string }[] = [];
  const seenVariantIds = new Set<string>();
  let unchangedCount = 0;
  let skippedPackRows = 0;

  bestTable.rows.forEach((rec, idx) => {
    const rowNum = idx + 2;
    const rawPack = colPack ? rec[colPack] : "";
    const packQty = parsePackQty(rawPack);
    if (packQty > 1) {
      // Multi-board pack buttons are removed; storefront multiplies single-board quantity cleanly
      skippedPackRows += 1;
      return;
    }

    const rawPrice = colPrice ? rec[colPrice] : "";
    const rawMrp = colMrp ? rec[colMrp] : "";
    const rawWeight = colWeight ? rec[colWeight] : "";
    const newPrice = colPrice ? parsePositiveNum(rawPrice) : null;
    const parsedMrp = colMrp ? parsePositiveNum(rawMrp) : null;
    const newWeight = colWeight ? parseWeightGrams(rawWeight, colWeight) : null;

    if (newPrice === null && parsedMrp === null && newWeight === null) {
      // Blank / price-on-request placeholder row with no data to apply
      if (!rawPrice && !rawMrp && !rawWeight) return;
    }

    const skuVal = colSku ? rec[colSku].trim() : "";
    const frameVal = colFrame ? rec[colFrame].trim() : "";
    const boardVal = colBoard ? rec[colBoard].trim() : "";
    const slugVal = colSlug ? rec[colSlug].trim().toLowerCase() : "";
    const sizeVal = colSize ? rec[colSize].trim() : "";

    let matchedProduct: DbProductForImport | null = null;
    let matchedVariant: DbVariantForImport | null = null;
    let matchedBy: "sku" | "frame+board+size" = "sku";

    if (slugVal && productBySlug.has(slugVal)) {
      matchedProduct = productBySlug.get(slugVal) ?? null;
    } else if (frameVal && boardVal) {
      matchedProduct = resolveProductByFrameAndBoard(frameVal, boardVal, products);
    }

    if (matchedProduct) {
      const pVariants = variantsByProduct.get(matchedProduct.id) ?? [];
      if (sizeVal) {
        const targetSize = normalizeSizeKey(sizeVal);
        matchedVariant =
          pVariants.find(
            (v) =>
              (v.pack_qty ?? 1) === 1 &&
              normalizeSizeKey(v.options?.Size ?? v.title) === targetSize
          ) ?? null;
      }
      if (!matchedVariant && skuVal) {
        matchedVariant =
          pVariants.find((v) => v.sku.trim().toLowerCase() === skuVal.toLowerCase()) ?? null;
        matchedBy = "sku";
      } else if (matchedVariant) {
        matchedBy = "frame+board+size";
      }
    }

    if (!matchedVariant && skuVal) {
      const skuMatches = variantsBySku.get(skuVal.toLowerCase()) ?? [];
      if (skuMatches.length === 1) {
        matchedVariant = skuMatches[0];
        matchedProduct = productById.get(matchedVariant.product_id) ?? null;
        matchedBy = "sku";
      }
    }

    if (!matchedVariant || !matchedProduct) {
      unmatchedRows.push({
        row: rowNum,
        reason: matchedProduct ? `Size "${sizeVal || skuVal}" not found on ${matchedProduct.name}` : "Product / SKU not matched",
        preview: [frameVal, boardVal, sizeVal, skuVal].filter(Boolean).join(" · ") || `Row ${rowNum}`
      });
      return;
    }

    if (seenVariantIds.has(matchedVariant.id)) return;
    seenVariantIds.add(matchedVariant.id);

    const oldPrice =
      matchedVariant.price_inr !== null && matchedVariant.price_inr !== undefined
        ? Number(matchedVariant.price_inr)
        : null;
    const oldMrp =
      matchedVariant.compare_at_inr !== null && matchedVariant.compare_at_inr !== undefined
        ? Number(matchedVariant.compare_at_inr)
        : null;
    const oldWeight =
      matchedVariant.weight_g !== null && matchedVariant.weight_g !== undefined
        ? Number(matchedVariant.weight_g)
        : null;

    const effectivePrice = colPrice ? newPrice : oldPrice;
    const effectiveMrp =
      parsedMrp !== null && effectivePrice !== null && parsedMrp >= effectivePrice
        ? parsedMrp
        : colMrp && parsedMrp === null
          ? oldMrp
          : parsedMrp ?? oldMrp;
    const effectiveWeight = newWeight ?? oldWeight;
    const nextMode: "fixed" | "on_request" = effectivePrice !== null ? "fixed" : "on_request";

    const changed =
      effectivePrice !== oldPrice ||
      effectiveMrp !== oldMrp ||
      effectiveWeight !== oldWeight ||
      nextMode !== matchedVariant.price_mode;

    if (!changed) {
      unchangedCount += 1;
      return;
    }

    matchedChanges.push({
      variantId: matchedVariant.id,
      productId: matchedProduct.id,
      productSlug: matchedProduct.slug,
      productName: matchedProduct.name,
      sku: matchedVariant.sku,
      variantTitle: matchedVariant.title,
      sheetRow: rowNum,
      sheetName: bestTable.sheetName,
      matchedBy,
      oldPriceInr: oldPrice,
      newPriceInr: effectivePrice,
      oldMrpInr: oldMrp,
      newMrpInr: effectiveMrp,
      oldWeightG: oldWeight,
      newWeightG: effectiveWeight,
      oldPriceMode: matchedVariant.price_mode,
      newPriceMode: nextMode
    });
  });

  return {
    sheetName: bestTable.sheetName,
    totalRows: bestTable.rows.length,
    matchedChanges,
    unchangedCount,
    skippedPackRows,
    unmatchedRows
  };
}
