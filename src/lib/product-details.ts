/**
 * Minimal, decision-focused detail content derived from live product data.
 */
import { formatDimension, variantLabel } from "@/lib/format";
import type { Product, Variant } from "@/types";

export interface DetailSpec {
  term: string;
  detail: string;
}

export interface ProductDetailContent {
  description: string[];
  specs: DetailSpec[];
}

const BOILERPLATE_PATTERNS = [
  /^Standard sizes on this page are /i,
  /^Prices depend on series, size and quantity/i
];

function splitDescription(description: string): string[] {
  return description
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0 && !BOILERPLATE_PATTERNS.some((re) => re.test(paragraph)));
}

function buildSpecs(product: Product, selectedVariant?: Variant | null): DetailSpec[] {
  const rows: DetailSpec[] = [];
  const pushUnique = (term: string, detail: string | null | undefined) => {
    const clean = detail?.trim();
    if (!clean) return;
    if (rows.some((row) => row.term.toLowerCase() === term.toLowerCase())) return;
    rows.push({ term, detail: clean });
  };

  pushUnique("Surface", product.surface);
  pushUnique("Frame", product.frame);
  pushUnique("Corners", product.corners);

  if (product.boardType !== "n/a") {
    pushUnique("Magnetic", product.magnetic ? "Yes" : "No");
    pushUnique("Sides", product.doubleSided ? "Double-sided" : "Single-sided");
  }

  for (const spec of product.specs) {
    pushUnique(spec.label, spec.value);
  }

  if (selectedVariant) {
    const dim = formatDimension(selectedVariant.size.widthCm, selectedVariant.size.heightCm);
    pushUnique("Selected size", dim ? `${variantLabel(selectedVariant)} (${dim})` : variantLabel(selectedVariant));
    const core = selectedVariant.coreType?.trim();
    if (core && !rows.some((r) => r.term.toLowerCase() === "inside material" && r.detail.toLowerCase() === core.toLowerCase())) {
      pushUnique("Inside material", core);
    }
    pushUnique("Package dimensions", selectedVariant.packageCm);
    if (selectedVariant.weightKg) {
      pushUnique("Shipping weight", `${selectedVariant.weightKg} kg`);
    }
    pushUnique("SKU", selectedVariant.sku);
  }

  pushUnique("Warranty", product.warranty);
  pushUnique("HSN code", product.hsnCode);
  return rows;
}

export function buildProductDetailContent(
  product: Product,
  selectedVariant?: Variant | null
): ProductDetailContent {
  return {
    description: splitDescription(product.description),
    specs: buildSpecs(product, selectedVariant)
  };
}
