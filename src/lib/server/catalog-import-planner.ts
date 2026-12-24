import {
  applyUnitToSizeLabel,
  normalizeDimensionUnit,
  parseDimensionInputToCm,
  parseWeightInputToGrams
} from "@/lib/logistics/types";
import { swatchHexForColour } from "@/lib/product-colours";
import type {
  CatalogCategoryRecord,
  CatalogOptionRecord,
  CatalogProductRecord,
  CatalogSeriesRecord,
  CatalogVariantRecord
} from "@/lib/server/catalog-excel";
import {
  matchPricingTable,
  type DbProductForImport,
  type DbVariantForImport
} from "@/lib/server/price-import-matcher";
import type { ParsedSheetTable } from "@/lib/server/spreadsheet-parser";

export interface PlannedProductPatch {
  productId: string;
  productSlug: string;
  productName: string;
  changedFields: string[];
  patch: Record<string, unknown>;
  coloursUpdate?: { value: string; swatch_hex: string }[] | null;
}

export interface PlannedVariantPatch {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  oldSku: string;
  sku: string;
  oldVariantTitle: string;
  variantTitle: string;
  newSize?: string | null;
  sheetRow: number;
  oldPriceInr: number | null;
  newPriceInr: number | null;
  oldMrpInr: number | null;
  newMrpInr: number | null;
  oldStock: number;
  newStock: number;
  oldAvailable: boolean;
  newAvailable: boolean;
  oldWeightG: number | null;
  newWeightG: number | null;
  oldLengthCm: number | null;
  newLengthCm: number | null;
  oldBreadthCm: number | null;
  newBreadthCm: number | null;
  oldHeightCm: number | null;
  newHeightCm: number | null;
  oldPriceMode: string;
  newPriceMode: "fixed" | "on_request";
}

export interface PlannedNewVariant {
  productId: string;
  productSlug: string;
  productName: string;
  sku: string;
  size: string;
  priceMode: "fixed" | "on_request";
  priceInr: number | null;
  compareAtInr: number | null;
  stock: number;
  available: boolean;
  weightG: number | null;
  lengthCm: number | null;
  breadthCm: number | null;
  heightCm: number | null;
  sheetRow: number;
}

export interface PlannedNewProduct {
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string | null;
  boardType: "non-magnetic" | "magnetic" | "ceramic" | "n/a";
  surfaceKind: "marker" | "chalk" | "pin-up" | "other";
  magnetic: boolean;
  doubleSided: boolean;
  surface: string | null;
  frame: string | null;
  corners: string | null;
  hsnCode: string | null;
  gstRate: number;
  moq: number;
  bulkQty: number;
  published: boolean;
  featured: boolean;
  enquiryOnly: boolean;
  blurb: string | null;
  amazonPriceInr: number | null;
  flipkartPriceInr: number | null;
  specs: { label: string; value: string }[];
  tags: string[];
  colours: { value: string; swatch_hex: string }[];
  variants: {
    sku: string;
    size: string;
    priceMode: "fixed" | "on_request";
    priceInr: number | null;
    compareAtInr: number | null;
    stock: number;
    available: boolean;
    weightG: number | null;
    lengthCm: number | null;
    breadthCm: number | null;
    heightCm: number | null;
  }[];
  firstRow: number;
}

export interface CatalogImportPlan {
  format: "full-catalog" | "pricing-only";
  sheetName: string;
  totalRows: number;
  productUpdates: PlannedProductPatch[];
  variantUpdates: PlannedVariantPatch[];
  newVariants: PlannedNewVariant[];
  newProducts: PlannedNewProduct[];
  unchangedCount: number;
  skippedPackRows: number;
  warnings: { row: number; reason: string; preview: string }[];
}

export interface CatalogImportDataset {
  series: CatalogSeriesRecord[];
  categories: CatalogCategoryRecord[];
  products: CatalogProductRecord[];
  options: CatalogOptionRecord[];
  variants: CatalogVariantRecord[];
}

function normKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findCol(headers: string[], aliases: string[]): string | null {
  for (const alias of aliases) {
    for (const h of headers) {
      if (normKey(h) === alias) return h;
    }
  }
  return null;
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function parseBoolCell(raw: string | undefined): boolean | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (["yes", "true", "1", "y"].includes(s)) return true;
  if (["no", "false", "0", "n"].includes(s)) return false;
  return null;
}

function parseNumCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹%,\s]/g, "").trim();
  if (!cleaned || /^(na|n\/a|none|on\s*request|-|—)$/i.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function parseIntCell(raw: string | undefined): number | null {
  const n = parseNumCell(raw);
  if (n === null) return null;
  return Math.max(0, Math.round(n));
}

function roundCmOrNull(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

function resolveRowSizeLabel(rawSize: string | undefined, rawSizeUnit: string | undefined): string {
  const clean = (rawSize ?? "").trim();
  if (!clean) return "";
  const unit = normalizeDimensionUnit(rawSizeUnit);
  return unit ? applyUnitToSizeLabel(clean, unit) : clean;
}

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
    return `${Math.min(a, b)}x${Math.max(a, b)}`;
  }
  return cleaned.replace(/[^a-z0-9]/g, "");
}

function resolveSeriesId(
  raw: string,
  series: CatalogSeriesRecord[]
): { ok: true; seriesId: string | null } | { ok: false } {
  const clean = raw.trim();
  const low = clean.toLowerCase();
  if (!clean || /^(none|null|general|general\s*\/\s*standard|standard\s*\/\s*general|-|—)$/i.test(clean)) {
    return { ok: true, seriesId: null };
  }
  const byId = series.find((s) => s.id.toLowerCase() === low);
  if (byId) return { ok: true, seriesId: byId.id };
  const byName = series.find((s) => s.name.toLowerCase() === low);
  if (byName) return { ok: true, seriesId: byName.id };
  if (low.includes("metallic")) return { ok: true, seriesId: "metallic-premium" };
  if (low.includes("eco") && low.includes("reg")) return { ok: true, seriesId: "eco-regular" };
  if (low.includes("eco") && low.includes("prem")) return { ok: true, seriesId: "eco-premium" };
  if (low.includes("deluxe")) return { ok: true, seriesId: "deluxe-standard" };
  return { ok: false };
}

function resolveCategoryId(
  raw: string,
  categories: CatalogCategoryRecord[]
): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  const low = clean.toLowerCase();
  const byId = categories.find((c) => c.id.toLowerCase() === low);
  if (byId) return byId.id;
  const byName = categories.find((c) => c.name.toLowerCase() === low);
  if (byName) return byName.id;
  return null;
}

function parseBoardType(raw: string): "non-magnetic" | "magnetic" | "ceramic" | "n/a" | null {
  const low = raw.trim().toLowerCase();
  if (!low) return null;
  if (low === "non-magnetic" || low === "non magnetic") return "non-magnetic";
  if (low === "magnetic") return "magnetic";
  if (low === "ceramic" || low === "ceramic steel") return "ceramic";
  if (low === "n/a" || low === "na") return "n/a";
  return null;
}

function parseSurfaceKind(raw: string): "marker" | "chalk" | "pin-up" | "other" | null {
  const low = raw.trim().toLowerCase();
  if (!low) return null;
  if (low === "marker") return "marker";
  if (low === "chalk") return "chalk";
  if (low === "pin-up" || low === "pinup" || low === "pin up") return "pin-up";
  if (low === "other") return "other";
  return null;
}

function parseSpecsFromSummary(raw: string): { label: string; value: string }[] {
  if (!raw.trim()) return [];
  const out: { label: string; value: string }[] = [];
  for (const part of raw.split(";")) {
    const t = part.trim();
    if (!t) continue;
    const eqIdx = t.indexOf("=");
    const colonIdx = t.indexOf(":");
    const sepIdx = eqIdx > 0 ? eqIdx : colonIdx;
    if (sepIdx > 0 && sepIdx < t.length - 1) {
      out.push({ label: t.slice(0, sepIdx).trim(), value: t.slice(sepIdx + 1).trim() });
    } else {
      out.push({ label: `Feature ${out.length + 1}`, value: t });
    }
  }
  return out;
}

function parseSpecsFromFeatureCols(values: string[]): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  values.forEach((raw, idx) => {
    const t = raw.trim();
    if (!t) return;
    const colonIdx = t.indexOf(":");
    const eqIdx = t.indexOf("=");
    const sep = colonIdx > 0 && (eqIdx < 0 || colonIdx < eqIdx) ? colonIdx : eqIdx;
    if (sep > 0 && sep < t.length - 1 && sep <= 64) {
      out.push({ label: t.slice(0, sep).trim(), value: t.slice(sep + 1).trim() });
    } else {
      out.push({ label: `Feature ${idx + 1}`, value: t });
    }
  });
  return out;
}

function canonicalSpecsJson(specs: { label?: string; value?: string }[] | null | undefined): string {
  const list = Array.isArray(specs) ? specs : [];
  return JSON.stringify(
    list
      .map((s) => ({ label: (s.label ?? "").trim(), value: (s.value ?? "").trim() }))
      .filter((s) => s.label || s.value)
  );
}

function parseListString(raw: string): string[] {
  return raw
    .split(/[,|]/)
    .map((s) => s.trim())
    .filter((s) => s && s !== "—" && s !== "-");
}

function sanitizeSkuCandidate(baseSlug: string, sizeLabel: string, fallbackIdx: number): string {
  const slugTok = baseSlug
    .split("-")
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.slice(0, 3).toUpperCase())
    .join("-");
  const sizeTok = sizeLabel.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 8) || `V${fallbackIdx}`;
  return `PM-${slugTok || "ITEM"}-${sizeTok}`;
}

function pickCatalogSheet(tables: ParsedSheetTable[]): ParsedSheetTable | null {
  const candidates = tables.filter((t) => normKey(t.sheetName) !== "seriescategoryguide");
  if (candidates.length === 0) return tables[0] ?? null;
  const full = candidates.find(
    (t) =>
      t.headers.some((h) => ["productslug", "productname"].includes(normKey(h))) &&
      t.headers.some((h) => ["series", "category"].includes(normKey(h)))
  );
  return full ?? candidates[0];
}

function isFullCatalogSheet(table: ParsedSheetTable): boolean {
  const keys = new Set(table.headers.map(normKey));
  return keys.has("productslug") || (keys.has("series") && keys.has("category") && keys.has("productname"));
}

/**
 * Plans catalog + price updates (or legacy price-only updates) from a parsed Excel/CSV upload
 * without mutating the database, returning structured diffs and validation warnings.
 */
export function planCatalogImport(
  tables: ParsedSheetTable[],
  dataset: CatalogImportDataset
): CatalogImportPlan {
  const table = pickCatalogSheet(tables);
  if (!table || table.rows.length === 0) {
    return {
      format: "full-catalog",
      sheetName: table?.sheetName ?? "Sheet1",
      totalRows: 0,
      productUpdates: [],
      variantUpdates: [],
      newVariants: [],
      newProducts: [],
      unchangedCount: 0,
      skippedPackRows: 0,
      warnings: []
    };
  }

  // Fallback seamlessly to legacy client sheet matcher when uploading raw factory price sheets
  if (!isFullCatalogSheet(table)) {
    const legacy = matchPricingTable(
      tables,
      dataset.products as unknown as DbProductForImport[],
      dataset.variants as unknown as DbVariantForImport[]
    );
    const varMap = new Map(dataset.variants.map((v) => [v.id, v]));
    return {
      format: "pricing-only",
      sheetName: legacy.sheetName,
      totalRows: legacy.totalRows,
      productUpdates: [],
      variantUpdates: legacy.matchedChanges.map((c) => {
        const curVar = varMap.get(c.variantId);
        const curStock = Math.round(Number(curVar?.stock ?? 0));
        const curAvail = curVar ? curVar.available !== false : true;
        return {
          variantId: c.variantId,
          productId: c.productId,
          productSlug: c.productSlug,
          productName: c.productName,
          oldSku: c.sku,
          sku: c.sku,
          oldVariantTitle: c.variantTitle,
          variantTitle: c.variantTitle,
          newSize: null,
          sheetRow: c.sheetRow,
          oldPriceInr: c.oldPriceInr,
          newPriceInr: c.newPriceInr,
          oldMrpInr: c.oldMrpInr,
          newMrpInr: c.newMrpInr,
          oldStock: curStock,
          newStock: curStock,
          oldAvailable: curAvail,
          newAvailable: curAvail,
          oldWeightG: c.oldWeightG,
          newWeightG: c.newWeightG,
          oldLengthCm: null,
          newLengthCm: null,
          oldBreadthCm: null,
          newBreadthCm: null,
          oldHeightCm: null,
          newHeightCm: null,
          oldPriceMode: c.oldPriceMode,
          newPriceMode: c.newPriceMode
        };
      }),
      newVariants: [],
      newProducts: [],
      unchangedCount: legacy.unchangedCount,
      skippedPackRows: legacy.skippedPackRows,
      warnings: legacy.unmatchedRows
    };
  }

  const h = table.headers;
  const colSeries = findCol(h, ["series", "seriesid", "framegrade"]);
  const colCategory = findCol(h, ["category", "categoryid", "catagory"]);
  const colSize = findCol(h, ["size", "sizelabel", "dimension", "dimensions"]);
  const colSizeUnit = findCol(h, ["sizeunit", "dimensionunit"]);
  const colName = findCol(h, ["productname", "name", "title"]);
  const colColour = findCol(h, ["colour", "color", "swatch"]);
  const colSku = findCol(h, ["sku", "skucode", "modelsku"]);
  const colSlug = findCol(h, ["productslug", "slug"]);
  const colBoardType = findCol(h, ["boardtype", "type"]);
  const colSurfaceKind = findCol(h, ["surfacekind"]);
  const colMagnetic = findCol(h, ["magnetic"]);
  const colDoubleSided = findCol(h, ["doublesided"]);
  const colSurface = findCol(h, ["surface", "surfacespec"]);
  const colFrame = findCol(h, ["frame", "framespec"]);
  const colCorners = findCol(h, ["corners", "cornersspec"]);
  const colAvailColours = findCol(h, ["availablecolours", "availablecolors", "colours", "colors"]);
  const colPriceMode = findCol(h, ["pricemode"]);
  const colPrice = findCol(h, ["pricewithgstinr", "pricewithgst", "priceinr", "sellingprice", "price"]);
  const colMrp = findCol(h, ["mrpinr", "mrp", "compareatinr", "listprice"]);
  const colStock = findCol(h, ["stock", "qty", "inventory"]);
  const colAvailable = findCol(h, ["available", "instock", "active"]);
  const colWeight = findCol(h, ["weight", "weightg", "weightgrams", "weightkg"]);
  const colWeightUnit = findCol(h, ["weightunit", "wtunit"]);
  const colBoxL = findCol(h, ["boxl", "boxlength", "lengthcm", "length"]);
  const colBoxB = findCol(h, ["boxb", "boxbreadth", "breadthcm", "breadth", "widthcm"]);
  const colBoxH = findCol(h, ["boxh", "boxheight", "heightcm", "height"]);
  const colBoxUnit = findCol(h, ["boxunit", "parcelunit", "boxsizeunit"]);
  const colHsn = findCol(h, ["hsncode", "hsn"]);
  const colGst = findCol(h, ["gstrate", "gst"]);
  const colMoq = findCol(h, ["moq", "minimumorderquantity"]);
  const colBulk = findCol(h, ["bulkqty", "bulksuggestionquantity"]);
  const colPublished = findCol(h, ["published", "live"]);
  const colFeatured = findCol(h, ["featured"]);
  const colEnquiryOnly = findCol(h, ["enquiryonly"]);
  const colSpecsAll = findCol(h, ["specfeaturesall", "specs", "allspecs"]);
  const featureCols = h
    .map((header) => ({ header, m: /^feature\s*(\d+)$/i.exec(header.trim()) }))
    .filter((x): x is { header: string; m: RegExpExecArray } => Boolean(x.m))
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]))
    .map((x) => x.header);
  const colTags = findCol(h, ["keytags", "tags"]);
  const colBlurb = findCol(h, ["summaryblurb", "blurb", "shortdescription"]);
  const colAmazonPrice = findCol(h, ["amazonpriceinr", "amazonprice"]);
  const colFlipkartPrice = findCol(h, ["flipkartpriceinr", "flipkartprice"]);

  const productBySlug = new Map(dataset.products.map((p) => [p.slug.toLowerCase(), p]));
  const productById = new Map(dataset.products.map((p) => [p.id, p]));
  const productByName = new Map(dataset.products.map((p) => [p.name.trim().toLowerCase(), p]));

  const variantsByProduct = new Map<string, CatalogVariantRecord[]>();
  const variantBySku = new Map<string, CatalogVariantRecord>();
  for (const v of dataset.variants) {
    if ((v.pack_qty ?? 1) > 1) continue;
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push(v);
    variantsByProduct.set(v.product_id, list);
    if (v.sku.trim()) variantBySku.set(v.sku.trim().toLowerCase(), v);
  }

  const dbColoursByProduct = new Map<string, string[]>();
  for (const opt of dataset.options) {
    if (opt.kind !== "color" && !opt.name.toLowerCase().includes("col")) continue;
    const vals = [...(opt.product_option_values ?? [])]
      .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
      .map((v) => v.value.trim())
      .filter(Boolean);
    if (vals.length > 0) dbColoursByProduct.set(opt.product_id, vals);
  }

  const existingSkus = new Set(dataset.variants.map((v) => v.sku.trim().toLowerCase()));
  const warnings: CatalogImportPlan["warnings"] = [];

  // Track aggregated rows per existing product and per existing variant
  const productRowBucket = new Map<
    string,
    { product: CatalogProductRecord; rows: { rowNum: number; rec: Record<string, string> }[] }
  >();
  const variantRowBucket = new Map<
    string,
    { product: CatalogProductRecord; variant: CatalogVariantRecord; rows: { rowNum: number; rec: Record<string, string> }[] }
  >();
  const pendingNewVariants = new Map<string, PlannedNewVariant>();
  const pendingNewProducts = new Map<string, PlannedNewProduct>();

  table.rows.forEach((rec, idx) => {
    const rowNum = idx + 2;
    const slugRaw = colSlug ? rec[colSlug].trim().toLowerCase() : "";
    const skuRaw = colSku ? rec[colSku].trim() : "";
    const nameRaw = colName ? rec[colName].trim() : "";
    const sizeRaw = resolveRowSizeLabel(colSize ? rec[colSize] : undefined, colSizeUnit ? rec[colSizeUnit] : undefined);
    const catRaw = colCategory ? rec[colCategory].trim() : "";
    const seriesRaw = colSeries ? rec[colSeries].trim() : "";

    if (!slugRaw && !skuRaw && !nameRaw) return;

    const prod: CatalogProductRecord | null =
      (slugRaw ? productBySlug.get(slugRaw) : undefined) ??
      (skuRaw && variantBySku.has(skuRaw.toLowerCase())
        ? productById.get(variantBySku.get(skuRaw.toLowerCase())!.product_id)
        : undefined) ??
      (nameRaw ? productByName.get(nameRaw.toLowerCase()) : undefined) ??
      null;

    if (prod) {
      const pEntry = productRowBucket.get(prod.id) ?? { product: prod, rows: [] };
      pEntry.rows.push({ rowNum, rec });
      productRowBucket.set(prod.id, pEntry);

      const pVars = variantsByProduct.get(prod.id) ?? [];
      const variant =
        (skuRaw ? pVars.find((v) => v.sku.trim().toLowerCase() === skuRaw.toLowerCase()) : undefined) ??
        (sizeRaw
          ? pVars.find((v) => normalizeSizeKey(v.options?.Size ?? v.title) === normalizeSizeKey(sizeRaw))
          : undefined) ??
        null;

      if (variant) {
        const vEntry = variantRowBucket.get(variant.id) ?? { product: prod, variant, rows: [] };
        vEntry.rows.push({ rowNum, rec });
        variantRowBucket.set(variant.id, vEntry);
      } else if (sizeRaw) {
        const newKey = `${prod.id}|${normalizeSizeKey(sizeRaw)}`;
        if (!pendingNewVariants.has(newKey)) {
          const rawPrice = colPrice ? parseNumCell(rec[colPrice]) : null;
          const rawMrp = colMrp ? parseNumCell(rec[colMrp]) : null;
          const rawStock = colStock ? parseIntCell(rec[colStock]) ?? 0 : 0;
          const rawAvail = colAvailable ? parseBoolCell(rec[colAvailable]) ?? true : true;
          const rawWeight = colWeight
            ? parseWeightInputToGrams(rec[colWeight], colWeightUnit ? rec[colWeightUnit] : null, colWeight)
            : null;
          const rawLength = colBoxL
            ? parseDimensionInputToCm(rec[colBoxL], colBoxUnit ? rec[colBoxUnit] : null, colBoxL)
            : null;
          const rawBreadth = colBoxB
            ? parseDimensionInputToCm(rec[colBoxB], colBoxUnit ? rec[colBoxUnit] : null, colBoxB)
            : null;
          const rawHeight = colBoxH
            ? parseDimensionInputToCm(rec[colBoxH], colBoxUnit ? rec[colBoxUnit] : null, colBoxH)
            : null;
          const sku =
            skuRaw && !existingSkus.has(skuRaw.toLowerCase())
              ? skuRaw
              : sanitizeSkuCandidate(prod.slug, sizeRaw, pendingNewVariants.size + 1);
          existingSkus.add(sku.toLowerCase());
          const pMode: "fixed" | "on_request" = rawPrice !== null && rawPrice > 0 ? "fixed" : "on_request";
          pendingNewVariants.set(newKey, {
            productId: prod.id,
            productSlug: prod.slug,
            productName: prod.name,
            sku,
            size: sizeRaw,
            priceMode: pMode,
            priceInr: pMode === "fixed" ? rawPrice : null,
            compareAtInr: rawMrp !== null && rawMrp > 0 ? rawMrp : null,
            stock: rawStock,
            available: rawAvail,
            weightG: rawWeight,
            lengthCm: rawLength,
            breadthCm: rawBreadth,
            heightCm: rawHeight,
            sheetRow: rowNum
          });
        }
      }
      return;
    }

    // New product creation path
    if (!nameRaw || !catRaw) {
      warnings.push({
        row: rowNum,
        reason: "New row requires both Product Name and Category",
        preview: [seriesRaw, catRaw, nameRaw, sizeRaw].filter(Boolean).join(" · ") || `Row ${rowNum}`
      });
      return;
    }

    const resolvedCat = resolveCategoryId(catRaw, dataset.categories);
    if (!resolvedCat) {
      warnings.push({
        row: rowNum,
        reason: `Unknown category "${catRaw}"`,
        preview: `${nameRaw} (${catRaw})`
      });
      return;
    }

    const newSlug = slugRaw && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slugRaw) ? slugRaw : slugify(nameRaw);
    if (!newSlug) {
      warnings.push({ row: rowNum, reason: "Invalid Product Slug", preview: nameRaw });
      return;
    }

    const seriesCheck = colSeries ? resolveSeriesId(seriesRaw, dataset.series) : { ok: true as const, seriesId: null };
    if (!seriesCheck.ok) {
      warnings.push({ row: rowNum, reason: `Unknown series "${seriesRaw}"`, preview: nameRaw });
      return;
    }

    const sizeLabel = sizeRaw || "Standard";
    const priceNum = colPrice ? parseNumCell(rec[colPrice]) : null;
    const mrpNum = colMrp ? parseNumCell(rec[colMrp]) : null;
    const stockNum = colStock ? parseIntCell(rec[colStock]) ?? 0 : 0;
    const availBool = colAvailable ? parseBoolCell(rec[colAvailable]) ?? true : true;
    const rawAmz = colAmazonPrice ? parseNumCell(rec[colAmazonPrice]) : null;
    const rawFlp = colFlipkartPrice ? parseNumCell(rec[colFlipkartPrice]) : null;
    const weightNum = colWeight
      ? parseWeightInputToGrams(rec[colWeight], colWeightUnit ? rec[colWeightUnit] : null, colWeight)
      : null;
    const lengthNum = colBoxL
      ? parseDimensionInputToCm(rec[colBoxL], colBoxUnit ? rec[colBoxUnit] : null, colBoxL)
      : null;
    const breadthNum = colBoxB
      ? parseDimensionInputToCm(rec[colBoxB], colBoxUnit ? rec[colBoxUnit] : null, colBoxB)
      : null;
    const heightNum = colBoxH
      ? parseDimensionInputToCm(rec[colBoxH], colBoxUnit ? rec[colBoxUnit] : null, colBoxH)
      : null;
    const pMode: "fixed" | "on_request" = priceNum !== null && priceNum > 0 ? "fixed" : "on_request";

    const rawFeatVals = featureCols.map((fc) => rec[fc] ?? "").filter((x) => x.trim() !== "");
    const specsFromFeat = rawFeatVals.length > 0 ? parseSpecsFromFeatureCols(featureCols.map((fc) => rec[fc] ?? "")) : [];
    const specsFromAll = colSpecsAll ? parseSpecsFromSummary(rec[colSpecsAll] ?? "") : [];
    const specs = specsFromFeat.length > 0 ? specsFromFeat : specsFromAll;

    const availCols = colAvailColours ? parseListString(rec[colAvailColours] ?? "") : [];
    const singleCol = colColour ? parseListString(rec[colColour] ?? "") : [];
    const colList = Array.from(new Set([...availCols, ...singleCol]));

    let np = pendingNewProducts.get(newSlug);
    if (!np) {
      const bt = (colBoardType ? parseBoardType(rec[colBoardType] ?? "") : null) ?? "n/a";
      const sk = (colSurfaceKind ? parseSurfaceKind(rec[colSurfaceKind] ?? "") : null) ?? "other";
      const gst = (colGst ? parseNumCell(rec[colGst]) : null) ?? 18;
      np = {
        slug: newSlug,
        name: nameRaw,
        categoryId: resolvedCat,
        seriesId: seriesCheck.seriesId,
        boardType: bt,
        surfaceKind: sk,
        magnetic: (colMagnetic ? parseBoolCell(rec[colMagnetic]) : null) ?? bt !== "non-magnetic",
        doubleSided: (colDoubleSided ? parseBoolCell(rec[colDoubleSided]) : null) ?? false,
        surface: colSurface ? rec[colSurface].trim() || null : null,
        frame: colFrame ? rec[colFrame].trim() || null : null,
        corners: colCorners ? rec[colCorners].trim() || null : null,
        hsnCode: colHsn ? rec[colHsn].trim() || null : null,
        gstRate: Math.min(40, Math.max(0, gst)),
        moq: Math.max(1, (colMoq ? parseIntCell(rec[colMoq]) : null) ?? 1),
        bulkQty: Math.max(1, (colBulk ? parseIntCell(rec[colBulk]) : null) ?? 10),
        published: (colPublished ? parseBoolCell(rec[colPublished]) : null) ?? true,
        featured: (colFeatured ? parseBoolCell(rec[colFeatured]) : null) ?? false,
        enquiryOnly: (colEnquiryOnly ? parseBoolCell(rec[colEnquiryOnly]) : null) ?? false,
        blurb: colBlurb ? rec[colBlurb].trim() || null : null,
        amazonPriceInr: rawAmz !== null && rawAmz > 0 ? rawAmz : null,
        flipkartPriceInr: rawFlp !== null && rawFlp > 0 ? rawFlp : null,
        specs,
        tags: colTags ? parseListString(rec[colTags] ?? "") : [],
        colours: colList.map((value) => ({ value, swatch_hex: swatchHexForColour(value) })),
        variants: [],
        firstRow: rowNum
      };
      pendingNewProducts.set(newSlug, np);
    } else {
      for (const c of colList) {
        if (!np.colours.some((x) => x.value.toLowerCase() === c.toLowerCase())) {
          np.colours.push({ value: c, swatch_hex: swatchHexForColour(c) });
        }
      }
    }

    if (!np.variants.some((v) => normalizeSizeKey(v.size) === normalizeSizeKey(sizeLabel))) {
      const sku =
        skuRaw && !existingSkus.has(skuRaw.toLowerCase())
          ? skuRaw
          : sanitizeSkuCandidate(newSlug, sizeLabel, np.variants.length + 1);
      existingSkus.add(sku.toLowerCase());
      np.variants.push({
        sku,
        size: sizeLabel,
        priceMode: pMode,
        priceInr: pMode === "fixed" ? priceNum : null,
        compareAtInr: mrpNum !== null && mrpNum > 0 ? mrpNum : null,
        stock: stockNum,
        available: availBool,
        weightG: weightNum,
        lengthCm: lengthNum,
        breadthCm: breadthNum,
        heightCm: heightNum
      });
    }
  });

  // Compute diffs for existing products
  const productUpdates: PlannedProductPatch[] = [];
  for (const { product: prod, rows } of productRowBucket.values()) {
    const first = rows[0].rec;
    const firstRowNum = rows[0].rowNum;
    const patch: Record<string, unknown> = {};
    const changedFields: string[] = [];

    if (colSeries) {
      const sRes = resolveSeriesId(first[colSeries] ?? "", dataset.series);
      if (!sRes.ok) {
        warnings.push({
          row: firstRowNum,
          reason: `Unknown series "${first[colSeries]}" kept existing series`,
          preview: prod.name
        });
      } else if ((sRes.seriesId ?? null) !== (prod.series_id ?? null)) {
        patch.series_id = sRes.seriesId;
        changedFields.push("series");
      }
    }

    if (colCategory && (first[colCategory] ?? "").trim()) {
      const nextCat = resolveCategoryId(first[colCategory], dataset.categories);
      if (!nextCat) {
        warnings.push({
          row: firstRowNum,
          reason: `Unknown category "${first[colCategory]}" kept existing category`,
          preview: prod.name
        });
      } else if (nextCat !== prod.category_id) {
        patch.category_id = nextCat;
        changedFields.push("category");
      }
    }

    if (colName && first[colName].trim() && first[colName].trim() !== prod.name) {
      patch.name = first[colName].trim();
      changedFields.push("name");
    }

    if (colBoardType && (first[colBoardType] ?? "").trim()) {
      const bt = parseBoardType(first[colBoardType]);
      if (!bt) {
        warnings.push({
          row: firstRowNum,
          reason: `Invalid Board Type "${first[colBoardType]}" (use non-magnetic, magnetic, ceramic, n/a)`,
          preview: prod.name
        });
      } else if (bt !== prod.board_type) {
        patch.board_type = bt;
        changedFields.push("board_type");
      }
    }

    if (colSurfaceKind && (first[colSurfaceKind] ?? "").trim()) {
      const sk = parseSurfaceKind(first[colSurfaceKind]);
      if (!sk) {
        warnings.push({
          row: firstRowNum,
          reason: `Invalid Surface Kind "${first[colSurfaceKind]}" (use marker, chalk, pin-up, other)`,
          preview: prod.name
        });
      } else if (sk !== prod.surface_kind) {
        patch.surface_kind = sk;
        changedFields.push("surface_kind");
      }
    }

    const applyBool = (col: string | null, fieldLabel: string, curVal: boolean, patchKey: string) => {
      if (!col || !(first[col] ?? "").trim()) return;
      const b = parseBoolCell(first[col]);
      if (b === null) {
        warnings.push({
          row: firstRowNum,
          reason: `Invalid ${fieldLabel} "${first[col]}" (use Yes or No)`,
          preview: prod.name
        });
        return;
      }
      if (b !== curVal) {
        patch[patchKey] = b;
        changedFields.push(fieldLabel);
      }
    };
    applyBool(colMagnetic, "magnetic", prod.magnetic, "magnetic");
    applyBool(colDoubleSided, "double_sided", prod.double_sided, "double_sided");
    if (colSurface && (first[colSurface] ?? "").trim() !== (prod.surface ?? "").trim()) {
      patch.surface = first[colSurface].trim() || null;
      changedFields.push("surface");
    }
    if (colFrame && (first[colFrame] ?? "").trim() !== (prod.frame ?? "").trim()) {
      patch.frame = first[colFrame].trim() || null;
      changedFields.push("frame");
    }
    if (colCorners && (first[colCorners] ?? "").trim() !== (prod.corners ?? "").trim()) {
      patch.corners = first[colCorners].trim() || null;
      changedFields.push("corners");
    }
    if (colHsn && (first[colHsn] ?? "").trim() !== (prod.hsn_code ?? "").trim()) {
      patch.hsn_code = first[colHsn].trim() || null;
      changedFields.push("hsn_code");
    }
    if (colGst) {
      const rawG = (first[colGst] ?? "").trim();
      const g = parseNumCell(first[colGst]);
      const curG = Number(prod.gst_rate ?? 18);
      if (rawG && (g === null || g < 0 || g > 40)) {
        warnings.push({
          row: firstRowNum,
          reason: `Invalid GST Rate "${rawG}" (must be between 0 and 40)`,
          preview: prod.name
        });
      } else if (g !== null && Math.abs(g - curG) > 0.01) {
        patch.gst_rate = g;
        changedFields.push("gst_rate");
      }
    }
    if (colMoq) {
      const m = parseIntCell(first[colMoq]);
      if (m !== null && m >= 1 && m !== (prod.minimum_order_quantity ?? 1)) {
        patch.minimum_order_quantity = m;
        changedFields.push("moq");
      }
    }
    if (colBulk) {
      const bq = parseIntCell(first[colBulk]);
      if (bq !== null && bq >= 1 && bq !== (prod.bulk_suggestion_quantity ?? 10)) {
        patch.bulk_suggestion_quantity = bq;
        changedFields.push("bulk_qty");
      }
    }
    applyBool(colPublished, "published", prod.published, "published");
    applyBool(colFeatured, "featured", prod.featured, "featured");
    applyBool(colEnquiryOnly, "enquiry_only", prod.enquiry_only, "enquiry_only");
    if (colBlurb && (first[colBlurb] ?? "").trim() !== (prod.blurb ?? "").trim()) {
      patch.blurb = first[colBlurb].trim() || null;
      changedFields.push("blurb");
    }
    if (colAmazonPrice) {
      const rawAmz = (first[colAmazonPrice] ?? "").trim();
      const curAmz = prod.amazon_price_inr !== null && prod.amazon_price_inr !== undefined && prod.amazon_price_inr !== "" ? Number(prod.amazon_price_inr) : null;
      const nextAmz = parseNumCell(rawAmz);
      if (rawAmz && !/^(na|n\/a|none|-|—)$/i.test(rawAmz) && (nextAmz === null || nextAmz <= 0)) {
        warnings.push({ row: firstRowNum, reason: `Invalid Amazon Price "${rawAmz}" (must be > 0 or blank)`, preview: prod.name });
      } else if (nextAmz !== curAmz) {
        patch.amazon_price_inr = nextAmz;
        changedFields.push("amazon_price");
      }
    }
    if (colFlipkartPrice) {
      const rawFlp = (first[colFlipkartPrice] ?? "").trim();
      const curFlp = prod.flipkart_price_inr !== null && prod.flipkart_price_inr !== undefined && prod.flipkart_price_inr !== "" ? Number(prod.flipkart_price_inr) : null;
      const nextFlp = parseNumCell(rawFlp);
      if (rawFlp && !/^(na|n\/a|none|-|—)$/i.test(rawFlp) && (nextFlp === null || nextFlp <= 0)) {
        warnings.push({ row: firstRowNum, reason: `Invalid Flipkart Price "${rawFlp}" (must be > 0 or blank)`, preview: prod.name });
      } else if (nextFlp !== curFlp) {
        patch.flipkart_price_inr = nextFlp;
        changedFields.push("flipkart_price");
      }
    }
    if (colTags) {
      const nextTags = parseListString(first[colTags] ?? "");
      const curTags = Array.isArray(prod.tags) ? prod.tags.map((t) => t.trim()).filter(Boolean) : [];
      if (JSON.stringify(nextTags) !== JSON.stringify(curTags)) {
        patch.tags = nextTags;
        changedFields.push("tags");
      }
    }

    // Reconcile specs cleanly whether admin edited Feature 1..N columns OR Spec Features (All)
    if (featureCols.length > 0 || colSpecsAll) {
      const curSpecs = Array.isArray(prod.specs)
        ? prod.specs.filter((s) => s && (s.label || s.value))
        : [];
      const curCanon = canonicalSpecsJson(curSpecs);
      const expectedSummary = curSpecs
        .map((s) => (s.label && s.value ? `${s.label}=${s.value}` : (s.value ?? s.label ?? "")))
        .filter(Boolean)
        .join("; ");
      const rawSummary = colSpecsAll ? (first[colSpecsAll] ?? "").trim() : "";
      const summaryEdited = Boolean(colSpecsAll) && rawSummary !== expectedSummary;

      const specsFromFeat =
        featureCols.length > 0 ? parseSpecsFromFeatureCols(featureCols.map((fc) => first[fc] ?? "")) : null;
      const specsFromSummary = summaryEdited ? parseSpecsFromSummary(rawSummary) : null;

      // Compare against exported Feature slice so trailing specs beyond column N are preserved cleanly
      const exportedSliceCanon =
        featureCols.length > 0 ? canonicalSpecsJson(curSpecs.slice(0, featureCols.length)) : curCanon;

      let chosenSpecs: { label: string; value: string }[] | null = null;
      if (specsFromFeat && canonicalSpecsJson(specsFromFeat) !== exportedSliceCanon) {
        chosenSpecs = [
          ...specsFromFeat,
          ...curSpecs.slice(featureCols.length).map((s) => ({
            label: (s.label ?? "").trim(),
            value: (s.value ?? "").trim()
          }))
        ];
      } else if (specsFromSummary && canonicalSpecsJson(specsFromSummary) !== curCanon) {
        chosenSpecs = specsFromSummary;
      }

      if (chosenSpecs && canonicalSpecsJson(chosenSpecs) !== curCanon) {
        patch.specs = chosenSpecs;
        changedFields.push("features");
      }
    }

    // Reconcile Colour option list from Available Colours (compared as order-insensitive sets so
    // re-importing an unedited export never produces a false diff)
    let coloursUpdate: { value: string; swatch_hex: string }[] | null | undefined;
    if (colAvailColours || colColour) {
      const curCols = dbColoursByProduct.get(prod.id) ?? [];
      const curSetKey = [...new Set(curCols.map((c) => c.toLowerCase()))].sort().join("|");
      const fromAvail = colAvailColours ? parseListString(first[colAvailColours] ?? "") : [];
      const availSetKey = [...new Set(fromAvail.map((c) => c.toLowerCase()))].sort().join("|");
      const fromRows = colColour
        ? Array.from(
            new Set(
              rows
                .map((r) => (r.rec[colColour] ?? "").trim())
                .filter((c) => c && c !== "—" && c !== "-")
            )
          )
        : [];
      const rowsSetKey = [...new Set(fromRows.map((c) => c.toLowerCase()))].sort().join("|");

      const nextColours =
        colAvailColours && availSetKey !== curSetKey
          ? fromAvail
          : !colAvailColours && rowsSetKey !== curSetKey
            ? fromRows
            : null;
      if (nextColours) {
        coloursUpdate = nextColours.map((value) => ({ value, swatch_hex: swatchHexForColour(value) }));
        changedFields.push("colours");
      }
    }

    if (changedFields.length > 0) {
      productUpdates.push({
        productId: prod.id,
        productSlug: prod.slug,
        productName: (patch.name as string | undefined) ?? prod.name,
        changedFields,
        patch,
        coloursUpdate
      });
    }
  }

  // Compute diffs for existing variants (merging colour-expanded rows of the same SKU smartly)
  const variantUpdates: PlannedVariantPatch[] = [];
  let unchangedCount = 0;

  for (const { product: prod, variant: v, rows } of variantRowBucket.values()) {
    const oldPrice = v.price_inr !== null && v.price_inr !== undefined ? Number(v.price_inr) : null;
    const oldMrp = v.compare_at_inr !== null && v.compare_at_inr !== undefined ? Number(v.compare_at_inr) : null;
    const oldStock = Math.round(Number(v.stock ?? 0));
    const oldAvail = v.available !== false;
    const oldWeight = v.weight_g !== null && v.weight_g !== undefined ? Math.round(Number(v.weight_g)) : null;
    const oldLength = roundCmOrNull(v.length_cm);
    const oldBreadth = roundCmOrNull(v.breadth_cm);
    const oldHeight = roundCmOrNull(v.height_cm);

    const isClearToken = (raw: string | undefined) => {
      const s = (raw ?? "").trim();
      return s === "" || /^(na|n\/a|none|on\s*request|-|—)$/i.test(s);
    };

    const pickChanged = <T>(
      col: string | null,
      parser: (raw: string | undefined, rec: Record<string, string>) => T | null,
      oldVal: T | null,
      allowClear = false
    ): { value: T | null; conflicted: boolean } => {
      if (!col) return { value: oldVal, conflicted: false };
      const changedVals: T[] = [];
      for (const r of rows) {
        const parsed = parser(r.rec[col], r.rec);
        if (parsed !== null && parsed !== oldVal) changedVals.push(parsed);
      }
      if (changedVals.length === 0) {
        if (allowClear && oldVal !== null && rows.every((r) => isClearToken(r.rec[col]))) {
          return { value: null, conflicted: false };
        }
        return { value: oldVal, conflicted: false };
      }
      const unique = Array.from(new Set(changedVals.map((x) => String(x))));
      return { value: changedVals[changedVals.length - 1], conflicted: unique.length > 1 };
    };

    const pricePick = pickChanged(
      colPrice,
      (raw) => {
        const n = parseNumCell(raw);
        return n !== null && n > 0 ? n : null;
      },
      oldPrice,
      true
    );
    const mrpPick = pickChanged(
      colMrp,
      (raw) => {
        const n = parseNumCell(raw);
        return n !== null && n > 0 ? n : null;
      },
      oldMrp,
      true
    );
    const stockPick = pickChanged(colStock, (raw) => parseIntCell(raw), oldStock);
    const availPick = pickChanged(colAvailable, (raw) => parseBoolCell(raw), oldAvail);
    if (colAvailable && rows[0].rec[colAvailable]?.trim() && parseBoolCell(rows[0].rec[colAvailable]) === null) {
      warnings.push({
        row: rows[0].rowNum,
        reason: `Invalid Available "${rows[0].rec[colAvailable]}" (use Yes or No)`,
        preview: `${prod.name} · ${v.title}`
      });
    }
    const weightPick = pickChanged(
      colWeight,
      (raw, rec) => parseWeightInputToGrams(raw, colWeightUnit ? rec[colWeightUnit] : null, colWeight),
      oldWeight,
      true
    );
    const lengthPick = pickChanged(
      colBoxL,
      (raw, rec) => parseDimensionInputToCm(raw, colBoxUnit ? rec[colBoxUnit] : null, colBoxL),
      oldLength,
      true
    );
    const breadthPick = pickChanged(
      colBoxB,
      (raw, rec) => parseDimensionInputToCm(raw, colBoxUnit ? rec[colBoxUnit] : null, colBoxB),
      oldBreadth,
      true
    );
    const heightPick = pickChanged(
      colBoxH,
      (raw, rec) => parseDimensionInputToCm(raw, colBoxUnit ? rec[colBoxUnit] : null, colBoxH),
      oldHeight,
      true
    );

    // Allow SKU rename when matched by Size (if new SKU is globally unused)
    let nextSku = v.sku;
    if (colSku) {
      const candidateSku = (rows[0].rec[colSku] ?? "").trim();
      if (candidateSku && candidateSku !== v.sku) {
        if (existingSkus.has(candidateSku.toLowerCase())) {
          warnings.push({
            row: rows[0].rowNum,
            reason: `SKU "${candidateSku}" already exists; kept "${v.sku}"`,
            preview: `${prod.name} · ${v.title}`
          });
        } else {
          existingSkus.add(candidateSku.toLowerCase());
          nextSku = candidateSku;
        }
      }
    }

    // Allow Size rename when matched by SKU
    let nextSizeLabel: string | null = null;
    if (colSize) {
      const rawNewSize = resolveRowSizeLabel(rows[0].rec[colSize], colSizeUnit ? rows[0].rec[colSizeUnit] : undefined);
      const curSize = (v.options?.Size ?? v.title ?? "").trim();
      if (rawNewSize && normalizeSizeKey(rawNewSize) !== normalizeSizeKey(curSize)) {
        nextSizeLabel = rawNewSize;
      }
    }

    if (pricePick.conflicted || stockPick.conflicted) {
      warnings.push({
        row: rows[0].rowNum,
        reason: `Multiple colour rows for ${v.sku} had differing edits; applied last edited value`,
        preview: `${prod.name} · ${v.title}`
      });
    }

    const explicitModeRaw = colPriceMode ? (rows[0].rec[colPriceMode] ?? "").trim().toLowerCase() : "";
    const forceOnRequest = explicitModeRaw === "on_request" || explicitModeRaw === "on request";
    const nextPrice = forceOnRequest ? null : pricePick.value;
    const rawMrp = mrpPick.value;
    let nextMrp = rawMrp;
    if (rawMrp !== null && nextPrice !== null && rawMrp < nextPrice) {
      warnings.push({
        row: rows[0].rowNum,
        reason: `MRP (₹${rawMrp}) is lower than Selling Price (₹${nextPrice}); kept old MRP`,
        preview: `${prod.name} · ${v.title}`
      });
      nextMrp = oldMrp;
    }
    const nextStock = stockPick.value ?? oldStock;
    const nextAvail = availPick.value ?? oldAvail;
    const nextWeight = weightPick.value;
    const nextLength = lengthPick.value;
    const nextBreadth = breadthPick.value;
    const nextHeight = heightPick.value;
    const nextMode: "fixed" | "on_request" = forceOnRequest || nextPrice === null ? "on_request" : "fixed";

    const changed =
      nextSku !== v.sku ||
      nextSizeLabel !== null ||
      nextPrice !== oldPrice ||
      nextMrp !== oldMrp ||
      nextStock !== oldStock ||
      nextAvail !== oldAvail ||
      nextWeight !== oldWeight ||
      nextLength !== oldLength ||
      nextBreadth !== oldBreadth ||
      nextHeight !== oldHeight ||
      nextMode !== v.price_mode;

    if (!changed) {
      unchangedCount += 1;
      continue;
    }

    variantUpdates.push({
      variantId: v.id,
      productId: prod.id,
      productSlug: prod.slug,
      productName: prod.name,
      oldSku: v.sku,
      sku: nextSku,
      oldVariantTitle: v.title,
      variantTitle: nextSizeLabel ?? v.title,
      newSize: nextSizeLabel,
      sheetRow: rows[0].rowNum,
      oldPriceInr: oldPrice,
      newPriceInr: nextPrice,
      oldMrpInr: oldMrp,
      newMrpInr: nextMrp,
      oldStock,
      newStock: nextStock,
      oldAvailable: oldAvail,
      newAvailable: nextAvail,
      oldWeightG: oldWeight,
      newWeightG: nextWeight,
      oldLengthCm: oldLength,
      newLengthCm: nextLength,
      oldBreadthCm: oldBreadth,
      newBreadthCm: nextBreadth,
      oldHeightCm: oldHeight,
      newHeightCm: nextHeight,
      oldPriceMode: v.price_mode,
      newPriceMode: nextMode
    });
  }

  return {
    format: "full-catalog",
    sheetName: table.sheetName,
    totalRows: table.rows.length,
    productUpdates,
    variantUpdates,
    newVariants: Array.from(pendingNewVariants.values()),
    newProducts: Array.from(pendingNewProducts.values()),
    unchangedCount,
    skippedPackRows: 0,
    warnings
  };
}
