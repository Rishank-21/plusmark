import { priceRangeFor, products } from "@/lib/catalog";
import type { Product } from "@/types";

function roundRobinBySeries(items: Product[]): Product[] {
  const bySeries = new Map<string, Product[]>();
  for (const product of items) {
    const key = product.seriesId ?? "other";
    bySeries.set(key, [...(bySeries.get(key) ?? []), product]);
  }
  const buckets = [...bySeries.values()];
  const out: Product[] = [];
  for (let round = 0; out.length < items.length; round += 1) {
    let added = false;
    for (const bucket of buckets) {
      const next = bucket[round];
      if (next) {
        out.push(next);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

/** Picks ready-to-buy and remaining catalog showcase strips for the storefront homepage. */
export function buildHomeSelections(): { featured: Product[]; more: Product[] } {
  const photographed = products.filter((product) => product.media.length > 0);
  const priced = roundRobinBySeries(photographed.filter((product) => priceRangeFor(product).min !== null));
  const onRequest = roundRobinBySeries(photographed.filter((product) => priceRangeFor(product).min === null));

  const ordered = [...priced, ...onRequest];
  const sellCount = priced.length >= 10 ? Math.min(15, priced.length) : Math.min(10, ordered.length);
  return {
    featured: ordered.slice(0, sellCount),
    more: ordered.slice(sellCount, sellCount + 10)
  };
}
