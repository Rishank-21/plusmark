import { DEMO_PRICING_ENABLED } from "@/lib/config";
import type { Product, Variant } from "@/types";

export interface BundleLineEntry {
  product: Product;
  variant: Variant | null;
  checked: boolean;
}

export interface BundleSummary {
  selectedCount: number;
  pricedItems: { product: Product; variant: Variant; unitPriceInr: number; quantity: number }[];
  quotedItems: Product[];
  totalInr: number;
}

export function singlePackVariantsFor(product: Product): Variant[] {
  const single = product.variants.filter((v) => (v.packQty ?? 1) === 1);
  return single.length > 0 ? single : product.variants;
}

export function pickDefaultBundleVariant(product: Product): Variant | null {
  const pool = singlePackVariantsFor(product);
  return (
    pool.find((v) => v.available && v.priceMode !== "on_request" && v.priceInr !== null) ??
    pool.find((v) => v.available) ??
    pool[0] ??
    null
  );
}

export function isPricedBundleVariant(product: Product, variant: Variant | null): boolean {
  return Boolean(
    DEMO_PRICING_ENABLED &&
      !product.enquiryOnly &&
      variant &&
      variant.available &&
      variant.priceMode !== "on_request" &&
      variant.priceInr !== null
  );
}

export function computeBundleSummary(entries: BundleLineEntry[]): BundleSummary {
  const pricedItems: BundleSummary["pricedItems"] = [];
  const quotedItems: Product[] = [];
  let selectedCount = 0;
  let totalInr = 0;

  for (const entry of entries) {
    if (!entry.checked) continue;
    selectedCount += 1;
    if (isPricedBundleVariant(entry.product, entry.variant) && entry.variant) {
      const qty = Math.max(1, entry.product.minimumOrderQuantity || 1);
      const unitPriceInr = entry.variant.priceInr as number;
      totalInr += unitPriceInr * qty;
      pricedItems.push({
        product: entry.product,
        variant: entry.variant,
        unitPriceInr,
        quantity: qty
      });
    } else {
      quotedItems.push(entry.product);
    }
  }

  return { selectedCount, pricedItems, quotedItems, totalInr };
}
