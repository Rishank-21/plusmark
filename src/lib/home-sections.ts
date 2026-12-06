import { priceRangeFor, products } from "@/lib/catalog";
import { compareFrameWiseProducts, compareShowcaseProducts } from "@/lib/showcase-order";
import type { Product } from "@/types";

const CORE_SHOWCASE_SERIES = new Set(["metallic-premium", "eco-premium", "deluxe-standard", "eco-regular"]);

function isHomeShowcaseProduct(product: Product): boolean {
  if (!product.published || product.media.length === 0) return false;
  if (priceRangeFor(product).min !== null) return true;
  const seriesKey = product.frameSeries ?? product.seriesId;
  return Boolean(seriesKey && CORE_SHOWCASE_SERIES.has(seriesKey));
}

/**
 * Builds both homepage shelves from all priced boards plus the full 4-frame board range
 * (Metallic Premium, Eco Premium, Deluxe Standard, Eco Regular):
 * - `featured` (above Collections & Banner 2): arranged Frame-wise
 *   (Metallic Premium -> Eco Premium -> Deluxe Standard -> Eco Regular).
 * - `more` (below Banner 2): arranged Product-wise
 *   (Whiteboards -> Chalkboards -> Notice Pinboards -> ADC Pinboards -> Double-Sided).
 */
export function buildHomeSelections(): { featured: Product[]; more: Product[] } {
  const showcase = products.filter(isHomeShowcaseProduct);

  return {
    featured: [...showcase].sort(compareFrameWiseProducts),
    more: [...showcase].sort(compareShowcaseProducts)
  };
}
