import {
  detectSizeUnit,
  type DimensionUnit,
  type WeightUnit
} from "@/lib/logistics/types";
import { swatchHexForColour } from "@/lib/product-colours";
import {
  buildXlsxBuffer,
  columnIndexToLetters,
  readableTextHexForBg,
  type CellStyleSpec,
  type StyledCell,
  type StyledWorksheet,
  type WorksheetListValidation
} from "@/lib/server/xlsx-writer";

export interface CatalogSeriesRecord {
  id: string;
  name: string;
  rank: number | null;
}

export interface CatalogCategoryRecord {
  id: string;
  name: string;
  parent_id: string | null;
  sort_order: number | null;
}

export interface CatalogOptionRecord {
  product_id: string;
  name: string;
  kind: string;
  product_option_values?: {
    value: string;
    swatch_hex: string | null;
    sort_order: number | null;
  }[];
}

export interface CatalogVariantRecord {
  id: string;
  product_id: string;
  sku: string;
  title: string;
  options: Record<string, string> | null;
  price_mode: string;
  price_inr: number | string | null;
  compare_at_inr: number | string | null;
  stock: number | null;
  weight_g: number | null;
  length_cm?: number | null;
  breadth_cm?: number | null;
  height_cm?: number | null;
  pack_qty: number;
  available: boolean;
  sort_order: number | null;
}

export interface CatalogProductRecord {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  series_id: string | null;
  subcategory_ids?: string[] | null;
  board_type: string;
  surface_kind: string;
  magnetic: boolean;
  double_sided: boolean;
  surface: string | null;
  frame: string | null;
  corners: string | null;
  hsn_code: string | null;
  gst_rate: number | string | null;
  blurb: string | null;
  specs: { label?: string; value?: string }[] | null;
  tags: string[] | null;
  price_mode: string;
  minimum_order_quantity: number | null;
  bulk_suggestion_quantity: number | null;
  published: boolean;
  featured: boolean;
  enquiry_only: boolean;
  sort_order: number | null;
  amazon_price_inr?: number | string | null;
  flipkart_price_inr?: number | string | null;
}

export interface CatalogExcelDataset {
  series: CatalogSeriesRecord[];
  categories: CatalogCategoryRecord[];
  products: CatalogProductRecord[];
  options: CatalogOptionRecord[];
  variants: CatalogVariantRecord[];
}

export interface CatalogExportRow {
  seriesId: string;
  seriesName: string;
  categoryId: string;
  categoryName: string;
  boardType: string;
  size: string;
  sizeUnit: string;
  productName: string;
  colour: string;
  colourHex: string | null;
  sku: string;
  productSlug: string;
  surfaceKind: string;
  magnetic: boolean;
  doubleSided: boolean;
  surface: string;
  frame: string;
  corners: string;
  availableColours: string;
  priceMode: string;
  priceInr: number | null;
  mrpInr: number | null;
  stock: number;
  available: boolean;
  weightG: number | null;
  weightUnit: WeightUnit;
  lengthCm: number | null;
  breadthCm: number | null;
  heightCm: number | null;
  boxUnit: DimensionUnit;
  hsnCode: string;
  gstRate: number;
  moq: number;
  bulkQty: number;
  published: boolean;
  featured: boolean;
  enquiryOnly: boolean;
  specsSummary: string;
  features: string[];
  tags: string;
  blurb: string;
  amazonPriceInr: number | null;
  flipkartPriceInr: number | null;
}

const SERIES_PALETTE: Record<string, { fill: string; text: string }> = {
  "metallic-premium": { fill: "#D6E4F5", text: "#163A5F" },
  "eco-premium": { fill: "#D7EFE2", text: "#134E2E" },
  "deluxe-standard": { fill: "#FCEAC7", text: "#6B3F00" },
  "eco-regular": { fill: "#FADBD2", text: "#6D2315" },
  "__general__": { fill: "#E2E8F0", text: "#1E293B" }
};

const EXTRA_SERIES_PALETTES = [
  { fill: "#E8E0F8", text: "#3B1F71" },
  { fill: "#D8F1F5", text: "#114E57" },
  { fill: "#F7E1EE", text: "#681947" }
];

const CATEGORY_BOARD_PALETTE: Record<string, string> = {
  "white-boards|non-magnetic": "#EDF4FC",
  "white-boards|magnetic": "#DBEAFE",
  "white-boards|ceramic": "#E0E7FF",
  "white-boards|n/a": "#EDF4FC",
  "chalk-boards|non-magnetic": "#ECFDF5",
  "chalk-boards|magnetic": "#D1FAE5",
  "chalk-boards|ceramic": "#E4F6D6",
  "chalk-boards|n/a": "#ECFDF5",
  "double-sided-boards|non-magnetic": "#E0F7FA",
  "double-sided-boards|magnetic": "#CFFAFE",
  "double-sided-boards|ceramic": "#D6F0FA",
  "double-sided-boards|n/a": "#E0F7FA",
  "notice-boards": "#FEF9C3",
  "acrylic-door-cover-notice-boards": "#FFEDD5",
  "specialty-boards": "#F3E8FF",
  "schedule-boards": "#FCE7F3",
  "display-boards": "#EEF2FF",
  "board-stands": "#F1F5F9",
  "clipboards": "#FEF3C7",
  "board-study-essentials": "#CCFBF1",
  "school-benches": "#F5EFE6"
};

const EXCEL_SWATCH_OVERRIDE: Record<string, string> = {
  blue: "#2563EB",
  "royal blue": "#1D4ED8",
  "navy blue": "#1E3A5F",
  green: "#16A34A",
  "dark green": "#15803D",
  maroon: "#881337",
  red: "#DC2626",
  grey: "#9CA3AF",
  gray: "#9CA3AF",
  "light grey": "#CBD5E1",
  "dark grey": "#475569",
  yellow: "#FACC15",
  orange: "#F97316",
  black: "#1E293B",
  white: "#F8FAFC"
};

const BOARD_TYPE_ORDER: Record<string, number> = {
  "non-magnetic": 1,
  magnetic: 2,
  ceramic: 3,
  "n/a": 4
};

const COLOUR_ORDER = ["blue", "green", "maroon", "red", "navy blue", "grey", "gray", "black", "white"];

export function seriesBadgeColors(seriesId: string | null): { fill: string; text: string } {
  if (!seriesId) return SERIES_PALETTE["__general__"];
  if (SERIES_PALETTE[seriesId]) return SERIES_PALETTE[seriesId];
  let hash = 0;
  for (let i = 0; i < seriesId.length; i++) hash = (hash * 31 + seriesId.charCodeAt(i)) >>> 0;
  return EXTRA_SERIES_PALETTES[hash % EXTRA_SERIES_PALETTES.length];
}

export function categoryGroupFill(categoryId: string, boardType: string): string {
  const exact = CATEGORY_BOARD_PALETTE[`${categoryId}|${boardType}`];
  if (exact) return exact;
  if (CATEGORY_BOARD_PALETTE[categoryId]) return CATEGORY_BOARD_PALETTE[categoryId];
  return "#F8FAFC";
}

export function excelColourFill(colourName: string, dbHex?: string | null): string {
  const key = colourName.trim().toLowerCase();
  if (EXCEL_SWATCH_OVERRIDE[key]) return EXCEL_SWATCH_OVERRIDE[key];
  const hex = dbHex?.trim() || swatchHexForColour(colourName);
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : "#94A3B8";
}

/** Parses `1.5 x 2 ft`, `2*3`, `8x4 ft` into sortable `[area, minSide, maxSide]` tuple. */
export function sizeSortKey(sizeLabel: string): [number, number, number, string] {
  const cleaned = sizeLabel.trim().toLowerCase();
  const dim = /(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/.exec(cleaned);
  if (dim) {
    const a = Number(dim[1]);
    const b = Number(dim[2]);
    return [0, a * b, Math.min(a, b), cleaned];
  }
  if (cleaned.includes("standard")) return [1, 0, 0, cleaned];
  if (cleaned.includes("custom") || cleaned.includes("made to order")) return [2, 0, 0, cleaned];
  return [1, Number.MAX_SAFE_INTEGER / 2, 0, cleaned];
}

export function compareCatalogSizes(a: string, b: string): number {
  const ka = sizeSortKey(a);
  const kb = sizeSortKey(b);
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  if (ka[2] !== kb[2]) return ka[2] - kb[2];
  return ka[3].localeCompare(kb[3]);
}

function colourRank(c: string): number {
  const idx = COLOUR_ORDER.indexOf(c.trim().toLowerCase());
  return idx >= 0 ? idx : 999;
}

function toNum(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Produces strictly sorted, hierarchy-grouped flat export rows matching:
 * Series -> Category -> Board Type -> Product Name -> Size (natural) -> Colour.
 */
export function buildSortedCatalogExportRows(dataset: CatalogExcelDataset): {
  rows: CatalogExportRow[];
  maxFeatures: number;
} {
  const seriesById = new Map(dataset.series.map((s) => [s.id, s]));
  const catById = new Map(dataset.categories.map((c) => [c.id, c]));

  const colourOptionsByProduct = new Map<string, { value: string; swatch_hex: string | null }[]>();
  for (const opt of dataset.options) {
    if (opt.kind !== "color" && !opt.name.toLowerCase().includes("col")) continue;
    const vals = [...(opt.product_option_values ?? [])]
      .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
      .map((v) => ({ value: v.value.trim(), swatch_hex: v.swatch_hex }))
      .filter((v) => Boolean(v.value));
    if (vals.length > 0) colourOptionsByProduct.set(opt.product_id, vals);
  }

  const variantsByProduct = new Map<string, CatalogVariantRecord[]>();
  for (const v of dataset.variants) {
    if ((v.pack_qty ?? 1) > 1) continue;
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push(v);
    variantsByProduct.set(v.product_id, list);
  }

  const sortedProducts = [...dataset.products].sort((a, b) => {
    const sa = a.series_id ? seriesById.get(a.series_id) : null;
    const sb = b.series_id ? seriesById.get(b.series_id) : null;
    const rankA = a.series_id ? (sa?.rank ?? 500) : 9999;
    const rankB = b.series_id ? (sb?.rank ?? 500) : 9999;
    if (rankA !== rankB) return rankA - rankB;
    const sNameA = sa?.name ?? "Standard / General";
    const sNameB = sb?.name ?? "Standard / General";
    if (sNameA !== sNameB) return sNameA.localeCompare(sNameB);

    const ca = catById.get(a.category_id);
    const cb = catById.get(b.category_id);
    const cSortA = ca?.sort_order ?? 500;
    const cSortB = cb?.sort_order ?? 500;
    if (cSortA !== cSortB) return cSortA - cSortB;
    const cNameA = ca?.name ?? a.category_id;
    const cNameB = cb?.name ?? b.category_id;
    if (cNameA !== cNameB) return cNameA.localeCompare(cNameB);

    const btA = BOARD_TYPE_ORDER[a.board_type] ?? 99;
    const btB = BOARD_TYPE_ORDER[b.board_type] ?? 99;
    if (btA !== btB) return btA - btB;

    const pSort = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (pSort !== 0) return pSort;
    return a.name.localeCompare(b.name);
  });

  const rows: CatalogExportRow[] = [];
  let maxFeatures = 6;

  for (const prod of sortedProducts) {
    const seriesObj = prod.series_id ? seriesById.get(prod.series_id) : null;
    const seriesName = seriesObj?.name ?? (prod.series_id || "General / Standard");
    const categoryName = catById.get(prod.category_id)?.name ?? prod.category_id;

    const specItems = Array.isArray(prod.specs)
      ? prod.specs.filter((s) => s && (s.label || s.value))
      : [];
    const features = specItems.map((s) =>
      s.label && s.value ? `${s.label}: ${s.value}` : (s.value ?? s.label ?? "").trim()
    );
    if (features.length > maxFeatures) maxFeatures = Math.min(10, features.length);

    const specsSummary = specItems
      .map((s) => (s.label && s.value ? `${s.label}=${s.value}` : (s.value ?? s.label ?? "")))
      .filter(Boolean)
      .join("; ");

    const rawColours = colourOptionsByProduct.get(prod.id) ?? [];
    const sortedColours = [...rawColours].sort((a, b) => {
      const ra = colourRank(a.value);
      const rb = colourRank(b.value);
      return ra !== rb ? ra - rb : a.value.localeCompare(b.value);
    });
    const availableColoursStr = sortedColours.map((c) => c.value).join(", ");

    const pVariants = [...(variantsByProduct.get(prod.id) ?? [])].sort((a, b) => {
      const sa = a.options?.Size ?? a.title;
      const sb = b.options?.Size ?? b.title;
      const cmp = compareCatalogSizes(sa, sb);
      return cmp !== 0 ? cmp : (a.sort_order ?? 0) - (b.sort_order ?? 0);
    });

    const variantsToEmit =
      pVariants.length > 0
        ? pVariants
        : [
            {
              id: "",
              product_id: prod.id,
              sku: "",
              title: "",
              options: null,
              price_mode: prod.price_mode,
              price_inr: null,
              compare_at_inr: null,
              stock: 0,
              weight_g: null,
              length_cm: null,
              breadth_cm: null,
              height_cm: null,
              pack_qty: 1,
              available: true,
              sort_order: 0
            }
          ];

    for (const v of variantsToEmit) {
      const sizeStr = (v.options?.Size ?? v.title ?? "").trim();
      const sizeUnit = sizeStr ? detectSizeUnit(sizeStr) ?? "" : "";
      const colourTargets =
        sortedColours.length > 0 ? sortedColours : [{ value: "", swatch_hex: null }];

      for (const col of colourTargets) {
        rows.push({
          seriesId: prod.series_id ?? "",
          seriesName,
          categoryId: prod.category_id,
          categoryName,
          boardType: prod.board_type,
          size: sizeStr,
          sizeUnit,
          productName: prod.name,
          colour: col.value,
          colourHex: col.value ? excelColourFill(col.value, col.swatch_hex) : null,
          sku: v.sku,
          productSlug: prod.slug,
          surfaceKind: prod.surface_kind,
          magnetic: prod.magnetic,
          doubleSided: prod.double_sided,
          surface: prod.surface ?? "",
          frame: prod.frame ?? "",
          corners: prod.corners ?? "",
          availableColours: availableColoursStr,
          priceMode: v.price_mode || prod.price_mode,
          priceInr: toNum(v.price_inr),
          mrpInr: toNum(v.compare_at_inr),
          stock: Math.round(Number(v.stock ?? 0)),
          available: v.available !== false,
          weightG: v.weight_g === null || v.weight_g === undefined ? null : Math.round(Number(v.weight_g)),
          weightUnit: "g",
          lengthCm: toNum(v.length_cm),
          breadthCm: toNum(v.breadth_cm),
          heightCm: toNum(v.height_cm),
          boxUnit: "cm",
          hsnCode: prod.hsn_code ?? "",
          gstRate: toNum(prod.gst_rate) ?? 18,
          moq: prod.minimum_order_quantity ?? 1,
          bulkQty: prod.bulk_suggestion_quantity ?? 10,
          published: prod.published,
          featured: prod.featured,
          enquiryOnly: prod.enquiry_only,
          specsSummary,
          features: features.slice(0, maxFeatures),
          tags: Array.isArray(prod.tags) ? prod.tags.join(", ") : "",
          blurb: prod.blurb ?? "",
          amazonPriceInr: toNum(prod.amazon_price_inr),
          flipkartPriceInr: toNum(prod.flipkart_price_inr)
        });
      }
    }
  }

  return { rows, maxFeatures };
}

/**
 * Generates a styled, AutoFiltered, frozen-header OOXML `.xlsx` workbook matching the Plusmark
 * catalog structure (grouped by Series -> Category -> Size -> Product Name -> Attributes +
 * colour-coded Series/Category bands & authentic colour fills for Pinboard/Notice Board variants).
 */
export function buildCatalogWorkbookBuffer(dataset: CatalogExcelDataset): Buffer {
  const { rows, maxFeatures } = buildSortedCatalogExportRows(dataset);

  const featureHeaders = Array.from({ length: maxFeatures }, (_, i) => `Feature ${i + 1}`);
  const headers = [
    "Series",
    "Category",
    "Size",
    "Size Unit",
    "Product Name",
    "Colour",
    "SKU",
    "Product Slug",
    "Board Type",
    "Surface Kind",
    "Magnetic",
    "Double Sided",
    "Surface",
    "Frame",
    "Corners",
    "Available Colours",
    "Price Mode",
    "Price with GST (INR)",
    "MRP (INR)",
    "Stock",
    "Available",
    "Weight",
    "Weight Unit",
    "Box L",
    "Box B",
    "Box H",
    "Box Unit",
    "HSN Code",
    "GST Rate (%)",
    "MOQ",
    "Bulk Qty",
    "Published",
    "Featured",
    "Enquiry Only",
    "Spec Features (All)",
    ...featureHeaders,
    "Key Tags",
    "Summary Blurb",
    "Amazon Price (INR)",
    "Flipkart Price (INR)"
  ];

  const headerStyle: CellStyleSpec = {
    fillHex: "#1E293B",
    textHex: "#FFFFFF",
    bold: true,
    fontSize: 10,
    hAlign: "left",
    vAlign: "center",
    wrapText: true
  };

  const sheetRows: StyledWorksheet["rows"] = [
    {
      height: 28,
      cells: headers.map((h) => ({ value: h, style: headerStyle }))
    }
  ];

  let prevSeriesKey = "";
  let prevGroupKey = "";
  let prevProdKey = "";
  let prevColouredSizeKey = "";

  const blankBreakStyle: CellStyleSpec = {
    fillHex: "#FFFFFF",
    noBorders: true
  };

  for (const r of rows) {
    const seriesKey = r.seriesName;
    const groupKey = `${r.seriesName}|${r.categoryId}|${r.boardType}`;
    const prodKey = `${groupKey}|${r.productSlug}`;
    const colouredSizeKey = r.colour ? `${prodKey}|${r.size}` : "";

    const seriesChanged = Boolean(prevSeriesKey) && prevSeriesKey !== seriesKey;
    const categoryChanged = !seriesChanged && Boolean(prevGroupKey) && prevGroupKey !== groupKey;
    const productChanged = !seriesChanged && !categoryChanged && Boolean(prevProdKey) && prevProdKey !== prodKey;
    const colouredSizeChanged =
      !seriesChanged &&
      !categoryChanged &&
      !productChanged &&
      Boolean(colouredSizeKey) &&
      Boolean(prevColouredSizeKey) &&
      prevColouredSizeKey !== colouredSizeKey;

    if (seriesChanged || categoryChanged || productChanged || colouredSizeChanged) {
      sheetRows.push({
        height: seriesChanged ? 15 : 11,
        cells: headers.map(() => ({ value: "", style: blankBreakStyle }))
      });
    }

    prevSeriesKey = seriesKey;
    prevGroupKey = groupKey;
    prevProdKey = prodKey;
    prevColouredSizeKey = colouredSizeKey;

    const topBorder: CellStyleSpec["topBorder"] = seriesChanged || categoryChanged || productChanged ? "medium" : "thin";
    const topBorderHex = seriesChanged ? "#1E293B" : categoryChanged ? "#64748B" : productChanged ? "#94A3B8" : "#E2E8F0";

    const sBadge = seriesBadgeColors(r.seriesId || null);
    const hasColour = Boolean(r.colour && r.colourHex);
    const rowFillHex = hasColour && r.colourHex ? r.colourHex : categoryGroupFill(r.categoryId, r.boardType);
    const rowTextHex = hasColour && r.colourHex ? readableTextHexForBg(r.colourHex) : "#0F172A";

    const seriesCellStyle: CellStyleSpec = {
      fillHex: sBadge.fill,
      textHex: sBadge.text,
      bold: true,
      topBorder,
      topBorderHex
    };

    const baseStyle: CellStyleSpec = {
      fillHex: rowFillHex,
      textHex: rowTextHex,
      bold: hasColour,
      topBorder,
      topBorderHex
    };

    const numStyle = (fmt: "inr" | "int" | "decimal" | "percent"): CellStyleSpec => ({
      ...baseStyle,
      hAlign: "right",
      numFmt: fmt
    });

    const centerStyle: CellStyleSpec = {
      ...baseStyle,
      hAlign: "center"
    };

    const paddedFeatures = Array.from({ length: maxFeatures }, (_, i) => r.features[i] ?? "");

    const cells: StyledCell[] = [
      { value: r.seriesName, style: seriesCellStyle },
      { value: r.categoryName, style: { ...baseStyle, bold: true } },
      { value: r.size, style: { ...baseStyle, bold: true } },
      { value: r.sizeUnit, style: centerStyle },
      { value: r.productName, style: { ...baseStyle, bold: true } },
      { value: r.colour || "—", style: centerStyle },
      { value: r.sku, style: baseStyle },
      { value: r.productSlug, style: baseStyle },
      { value: r.boardType, style: baseStyle },
      { value: r.surfaceKind, style: baseStyle },
      { value: r.magnetic ? "Yes" : "No", style: centerStyle },
      { value: r.doubleSided ? "Yes" : "No", style: centerStyle },
      { value: r.surface, style: baseStyle },
      { value: r.frame, style: baseStyle },
      { value: r.corners, style: baseStyle },
      { value: r.availableColours, style: baseStyle },
      { value: r.priceMode, style: centerStyle },
      { value: r.priceInr, style: numStyle("inr") },
      { value: r.mrpInr, style: numStyle("inr") },
      { value: r.stock, style: numStyle("int") },
      { value: r.available ? "Yes" : "No", style: centerStyle },
      { value: r.weightG, style: numStyle("decimal") },
      { value: r.weightUnit, style: centerStyle },
      { value: r.lengthCm, style: numStyle("decimal") },
      { value: r.breadthCm, style: numStyle("decimal") },
      { value: r.heightCm, style: numStyle("decimal") },
      { value: r.boxUnit, style: centerStyle },
      { value: r.hsnCode, style: centerStyle },
      { value: r.gstRate, style: numStyle("percent") },
      { value: r.moq, style: numStyle("int") },
      { value: r.bulkQty, style: numStyle("int") },
      { value: r.published ? "Yes" : "No", style: centerStyle },
      { value: r.featured ? "Yes" : "No", style: centerStyle },
      { value: r.enquiryOnly ? "Yes" : "No", style: centerStyle },
      { value: r.specsSummary, style: baseStyle },
      ...paddedFeatures.map((f) => ({ value: f, style: baseStyle })),
      { value: r.tags, style: baseStyle },
      { value: r.blurb, style: baseStyle },
      { value: r.amazonPriceInr, style: numStyle("inr") },
      { value: r.flipkartPriceInr, style: numStyle("inr") }
    ];

    sheetRows.push({ height: 22, cells });
  }

  const valEndRow = Math.max(sheetRows.length + 250, 500);
  const colValidation = (headerName: string, options: string[]): WorksheetListValidation | null => {
    const idx = headers.indexOf(headerName);
    if (idx < 0 || options.length === 0) return null;
    // Excel corrupts inline list validations longer than 255 characters
    if (options.join(",").replace(/"/g, "").length > 250) return null;
    const colLetter = columnIndexToLetters(idx);
    return { sqref: `${colLetter}2:${colLetter}${valEndRow}`, options };
  };
  const seriesOptions = [...dataset.series]
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
    .map((s) => s.name.trim())
    .filter(Boolean);
  const categoryOptions = [...dataset.categories]
    .filter((c) => !c.parent_id)
    .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
    .map((c) => c.name.trim())
    .filter(Boolean);
  const validations = [
    colValidation("Series", seriesOptions),
    colValidation("Category", categoryOptions),
    colValidation("Size Unit", ["ft", "cm", "mm", "in"]),
    colValidation("Board Type", ["non-magnetic", "magnetic", "ceramic", "n/a"]),
    colValidation("Surface Kind", ["marker", "chalk", "pin-up", "other"]),
    colValidation("Price Mode", ["fixed", "on_request"]),
    colValidation("Available", ["Yes", "No"]),
    colValidation("Weight Unit", ["g", "kg"]),
    colValidation("Box Unit", ["cm", "mm", "in", "ft"]),
    colValidation("Magnetic", ["Yes", "No"]),
    colValidation("Double Sided", ["Yes", "No"]),
    colValidation("Published", ["Yes", "No"]),
    colValidation("Featured", ["Yes", "No"]),
    colValidation("Enquiry Only", ["Yes", "No"])
  ].filter((v): v is WorksheetListValidation => Boolean(v));

  const catalogSheet: StyledWorksheet = {
    name: "Catalog",
    freezeTopRow: true,
    autoFilter: true,
    validations,
    columnWidths: [
      18, 26, 14, 10, 34, 13, 21, 34, 15, 13, 10, 12, 30, 28, 24, 22, 12, 16, 14, 9, 10, 11, 11, 9, 9, 9, 10, 12, 11, 8, 10, 10, 10, 12, 38,
      ...Array.from({ length: maxFeatures }, () => 30),
      32,
      36,
      15,
      15
    ],
    rows: sheetRows
  };

  // Sheet 2: Series & Category Legend + Import Guide
  const guideRows: StyledWorksheet["rows"] = [
    {
      height: 26,
      cells: [
        { value: "Group", style: headerStyle },
        { value: "Name (Display)", style: headerStyle },
        { value: "ID (System Key)", style: headerStyle },
        { value: "Color / Accepted Values & Import Notes", style: headerStyle }
      ]
    },
    ...[...dataset.series]
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
      .map((s) => {
        const badge = seriesBadgeColors(s.id);
        return {
          height: 21,
          cells: [
            { value: "Series", style: { fillHex: "#F1F5F9", textHex: "#0F172A", bold: true } },
            { value: s.name, style: { fillHex: badge.fill, textHex: badge.text, bold: true } },
            { value: s.id, style: { fillHex: badge.fill, textHex: badge.text } },
            { value: "All products in this Series are grouped together with this Series color", style: { fillHex: "#FFFFFF", textHex: "#0F172A" } }
          ]
        };
      }),
    ...[...dataset.categories]
      .filter((c) => !c.parent_id)
      .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
      .map((c) => {
        const fill = categoryGroupFill(c.id, "non-magnetic");
        return {
          height: 21,
          cells: [
            { value: "Category", style: { fillHex: "#F1F5F9", textHex: "#0F172A", bold: true } },
            { value: c.name, style: { fillHex: fill, textHex: "#0F172A", bold: true } },
            { value: c.id, style: { fillHex: fill, textHex: "#0F172A" } },
            { value: "Category rows are grouped together inside each Series", style: { fillHex: "#FFFFFF", textHex: "#0F172A" } }
          ]
        };
      }),
    ...["Blue", "Green", "Maroon", "Red", "Navy Blue", "Grey"].map((cName) => {
      const hex = excelColourFill(cName);
      const txt = readableTextHexForBg(hex);
      return {
        height: 21,
        cells: [
          { value: "Pinboard Colour", style: { fillHex: "#F1F5F9", textHex: "#0F172A", bold: true } },
          { value: cName, style: { fillHex: hex, textHex: txt, bold: true } },
          { value: hex, style: { fillHex: hex, textHex: txt } },
          { value: "Pin-Up / Notice Board rows render in their exact fabric colour", style: { fillHex: "#FFFFFF", textHex: "#0F172A" } }
        ]
      };
    }),
    {
      height: 22,
      cells: [
        { value: "Import Tips", style: { fillHex: "#FEF3C7", textHex: "#78350F", bold: true } },
        { value: "Board Types", style: { fillHex: "#FEF3C7", textHex: "#78350F" } },
        { value: "non-magnetic, magnetic, ceramic, n/a", style: { fillHex: "#FEF3C7", textHex: "#78350F" } },
        { value: "Use row 1 filter dropdowns in Catalog sheet to filter Series, Category, Size, Colour, Magnetic, Frame or Features.", style: { fillHex: "#FEF3C7", textHex: "#78350F" } }
      ]
    },
    {
      height: 22,
      cells: [
        { value: "Import Tips", style: { fillHex: "#FEF3C7", textHex: "#78350F", bold: true } },
        { value: "Surface Kinds", style: { fillHex: "#FEF3C7", textHex: "#78350F" } },
        { value: "marker, chalk, pin-up, other", style: { fillHex: "#FEF3C7", textHex: "#78350F" } },
        { value: "Edit any price, MRP, stock, weight, box L/B/H, series, category, colours, specs or add new rows, then re-import in Admin -> Products.", style: { fillHex: "#FEF3C7", textHex: "#78350F" } }
      ]
    },
    {
      height: 24,
      cells: [
        { value: "Unit Dropdowns", style: { fillHex: "#E0F2FE", textHex: "#075985", bold: true } },
        { value: "Size / Weight / Box Units", style: { fillHex: "#E0F2FE", textHex: "#075985" } },
        { value: "Size Unit: ft/cm/mm/in | Weight Unit: g/kg | Box Unit: cm/mm/in/ft", style: { fillHex: "#E0F2FE", textHex: "#075985" } },
        { value: "Pick any unit from the cell dropdowns when editing or creating products; importer automatically converts all weights & dimensions into Shipping Engine metrics.", style: { fillHex: "#E0F2FE", textHex: "#075985" } }
      ]
    },
    {
      height: 24,
      cells: [
        { value: "Add New Product", style: { fillHex: "#DCFCE7", textHex: "#14532D", bold: true } },
        { value: "Required Columns", style: { fillHex: "#DCFCE7", textHex: "#14532D" } },
        { value: "Product Name, Category (+ Size for variants)", style: { fillHex: "#DCFCE7", textHex: "#14532D" } },
        { value: "Leave Product Slug blank to auto-generate, or enter lowercase-hyphen-slug. Clear MRP / Price / Weight / Box cells to remove existing values. Keep Amazon/Flipkart prices > 0 or blank.", style: { fillHex: "#DCFCE7", textHex: "#14532D" } }
      ]
    }
  ];

  const guideSheet: StyledWorksheet = {
    name: "Series & Category Guide",
    freezeTopRow: true,
    autoFilter: false,
    columnWidths: [18, 30, 34, 62],
    rows: guideRows
  };

  return buildXlsxBuffer([catalogSheet, guideSheet]);
}

/**
 * Generates an empty catalog template (.xlsx) with all headers, dropdown validations,
 * and the Series & Category Guide sheet so admins can fill in new products cleanly.
 */
export function buildBlankCatalogTemplateBuffer(
  series: CatalogSeriesRecord[],
  categories: CatalogCategoryRecord[]
): Buffer {
  return buildCatalogWorkbookBuffer({
    series,
    categories,
    products: [],
    options: [],
    variants: []
  });
}
