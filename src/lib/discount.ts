/**
 * Shared pricing and discount calculation helpers for storefront cards and admin tools.
 */

export function computeDiscountPercent(priceInr: number | null | undefined, compareAtInr: number | null | undefined): number {
  if (
    priceInr === null ||
    priceInr === undefined ||
    compareAtInr === null ||
    compareAtInr === undefined ||
    !Number.isFinite(priceInr) ||
    !Number.isFinite(compareAtInr) ||
    priceInr <= 0 ||
    compareAtInr <= priceInr
  ) {
    return 0;
  }
  const pct = Math.round((1 - priceInr / compareAtInr) * 100);
  return pct > 0 ? pct : 0;
}

/**
 * Computes `{ priceInr, compareAtInr }` from a target discount percentage.
 * Always derives from the underlying MRP (`compareAtInr ?? currentPriceInr`) so repeated
 * adjustments never compound-discount an already discounted price. Pass `percent <= 0`
 * to clear the discount and restore the full MRP as the selling price.
 */
export function calculateDiscountedPrice(
  currentPriceInr: number | null | undefined,
  currentCompareAtInr: number | null | undefined,
  percent: number
): { priceInr: number; compareAtInr: number | null } | null {
  const mrp =
    currentCompareAtInr !== null &&
      currentCompareAtInr !== undefined &&
      Number.isFinite(currentCompareAtInr) &&
      currentCompareAtInr > 0
      ? currentCompareAtInr
      : currentPriceInr;

  if (mrp === null || mrp === undefined || !Number.isFinite(mrp) || mrp <= 0) {
    return null;
  }

  const roundedMrp = Math.round(mrp);
  if (!Number.isFinite(percent) || percent <= 0) {
    return { priceInr: roundedMrp, compareAtInr: null };
  }

  const clamped = Math.min(95, Math.max(1, percent));
  const maxDiscounted = roundedMrp > 1 ? roundedMrp - 1 : roundedMrp;
  const discounted = Math.max(1, Math.min(maxDiscounted, Math.round(roundedMrp * (1 - clamped / 100))));

  return {
    priceInr: discounted,
    compareAtInr: roundedMrp
  };
}

