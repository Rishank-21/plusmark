import { isStorefrontListed, relatedProducts } from "@/lib/catalog";
import type { Product } from "@/types";

export const MAX_CLIENT_RECENT_VIEWS = 24;

/** Prepends `slug` cleanly, preserving unique chronological order (newest first). */
export function mergeRecentSlugs(incoming: string[], existing: string[], limit = MAX_CLIENT_RECENT_VIEWS): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...incoming, ...existing]) {
    const slug = raw.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
    if (out.length >= limit) break;
  }
  return out;
}

const COMPLEMENTARY_CATEGORIES: Record<string, string[]> = {
  "white-boards": ["board-study-essentials", "board-stands", "notice-boards", "double-sided-boards"],
  "chalk-boards": ["board-stands", "board-study-essentials", "notice-boards", "double-sided-boards"],
  "notice-boards": ["acrylic-door-cover-notice-boards", "display-boards", "white-boards"],
  "acrylic-door-cover-notice-boards": ["notice-boards", "display-boards", "specialty-boards"],
  "school-benches": ["white-boards", "chalk-boards", "clipboards", "acrylic-door-cover-notice-boards"],
  "board-stands": ["white-boards", "chalk-boards", "double-sided-boards"],
  "clipboards": ["board-study-essentials", "white-boards", "school-benches"]
};

/**
 * Pure Amazon/YouTube-style recommendation scorer for browser/offline fallback
 * or augmenting DB relations when a user just viewed new products in the current tab.
 */
export function scoreClientRecommendations({
  viewedProducts,
  allProducts,
  excludeSlugs = [],
  limit = 10
}: {
  viewedProducts: Product[];
  allProducts: Product[];
  excludeSlugs?: string[];
  limit?: number;
}): Product[] {
  const published = allProducts.filter(isStorefrontListed);
  if (viewedProducts.length === 0) return [];

  const excludeSet = new Set(excludeSlugs);
  // Exclude the top 2 just-viewed products so recommendations introduce discovery,
  // while older browsed items' companions stay eligible.
  for (const v of viewedProducts.slice(0, 2)) {
    excludeSet.add(v.slug);
  }

  const catScores = new Map<string, number>();
  const seriesScores = new Map<string, number>();
  const companionCatScores = new Map<string, number>();
  const relationScores = new Map<string, number>();

  viewedProducts.slice(0, 10).forEach((vp, idx) => {
    const recencyWeight = Math.max(1, 10 - idx);
    catScores.set(vp.categoryId, (catScores.get(vp.categoryId) ?? 0) + recencyWeight * 6);
    if (vp.seriesId) {
      seriesScores.set(vp.seriesId, (seriesScores.get(vp.seriesId) ?? 0) + recencyWeight * 4);
    }
    for (const compCat of COMPLEMENTARY_CATEGORIES[vp.categoryId] ?? []) {
      companionCatScores.set(compCat, (companionCatScores.get(compCat) ?? 0) + recencyWeight * 3);
    }
    if (idx < 4) {
      for (const rel of relatedProducts(vp, 5)) {
        relationScores.set(rel.slug, (relationScores.get(rel.slug) ?? 0) + recencyWeight * 8);
      }
    }
  });

  return published
    .filter((candidate) => !excludeSet.has(candidate.slug))
    .map((candidate) => {
      let score = 0;
      score += relationScores.get(candidate.slug) ?? 0;
      score += catScores.get(candidate.categoryId) ?? 0;
      score += companionCatScores.get(candidate.categoryId) ?? 0;
      if (candidate.seriesId) {
        score += seriesScores.get(candidate.seriesId) ?? 0;
      }
      if (candidate.featured) score += 8;
      if (viewedProducts[0]?.magnetic && candidate.magnetic) score += 6;
      return { product: candidate, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.product.featured ? 1 : 0) - (a.product.featured ? 1 : 0))
    .slice(0, limit)
    .map((entry) => entry.product);
}
