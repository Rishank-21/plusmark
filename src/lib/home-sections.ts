import { isStorefrontListed, products } from "@/lib/catalog";
import { compareFrameWiseProducts, compareShowcaseProducts } from "@/lib/showcase-order";
import type { Product } from "@/types";

function isHomeShowcaseProduct(product: Product): boolean {
  return isStorefrontListed(product) && product.media.length > 0;
}

/**
 * Builds both homepage shelves strictly from priced, storefront-listed products:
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
