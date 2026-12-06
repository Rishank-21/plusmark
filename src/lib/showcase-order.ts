import type { BoardType, Product } from "@/types";

const CATEGORY_SHOWCASE_ORDER: Record<string, number> = {
  "white-boards": 0,
  "chalk-boards": 1,
  "notice-boards": 2,
  "acrylic-door-cover-notice-boards": 3,
  "double-sided-boards": 4,
  "specialty-boards": 5,
  "display-boards": 6,
  "schedule-boards": 7,
  "board-study-essentials": 8,
  "board-stands": 9,
  clipboards: 10,
  "school-benches": 11
};

const BOARD_TYPE_ORDER: Record<BoardType, number> = {
  "non-magnetic": 0,
  magnetic: 1,
  ceramic: 2,
  "n/a": 3
};

const SERIES_SHOWCASE_ORDER: Record<string, number> = {
  "metallic-premium": 0,
  "eco-premium": 1,
  "deluxe-standard": 2,
  "eco-regular": 3
};

/**
 * Product-wise storefront order:
 * Whiteboards (all frame/surface variants) -> Chalkboards -> Notice / Pinboards
 * -> Double-Sided -> other categories in sequence.
 */
export function compareShowcaseProducts(a: Product, b: Product): number {
  const catDiff = (CATEGORY_SHOWCASE_ORDER[a.categoryId] ?? 99) - (CATEGORY_SHOWCASE_ORDER[b.categoryId] ?? 99);
  if (catDiff !== 0) return catDiff;

  const typeDiff = (BOARD_TYPE_ORDER[a.boardType] ?? 9) - (BOARD_TYPE_ORDER[b.boardType] ?? 9);
  if (typeDiff !== 0) return typeDiff;

  const seriesDiff =
    (a.seriesId ? SERIES_SHOWCASE_ORDER[a.seriesId] ?? 9 : 9) -
    (b.seriesId ? SERIES_SHOWCASE_ORDER[b.seriesId] ?? 9 : 9);
  if (seriesDiff !== 0) return seriesDiff;

  return a.name.localeCompare(b.name);
}

/**
 * Frame-wise storefront order:
 * Groups every priced board within its engineering frame grade first
 * (Metallic Premium -> Eco Premium -> Deluxe Standard -> Eco Regular),
 * then sorts boards cleanly inside each frame by board category and type.
 */
export function compareFrameWiseProducts(a: Product, b: Product): number {
  const seriesA = a.frameSeries ?? a.seriesId;
  const seriesB = b.frameSeries ?? b.seriesId;
  const seriesDiff =
    (seriesA ? SERIES_SHOWCASE_ORDER[seriesA] ?? 9 : 9) -
    (seriesB ? SERIES_SHOWCASE_ORDER[seriesB] ?? 9 : 9);
  if (seriesDiff !== 0) return seriesDiff;

  const catDiff = (CATEGORY_SHOWCASE_ORDER[a.categoryId] ?? 99) - (CATEGORY_SHOWCASE_ORDER[b.categoryId] ?? 99);
  if (catDiff !== 0) return catDiff;

  const typeDiff = (BOARD_TYPE_ORDER[a.boardType] ?? 9) - (BOARD_TYPE_ORDER[b.boardType] ?? 9);
  if (typeDiff !== 0) return typeDiff;

  return a.name.localeCompare(b.name);
}
