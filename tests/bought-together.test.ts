import { describe, expect, it } from "vitest";
import {
  computeBundleSummary,
  isPricedBundleVariant,
  pickDefaultBundleVariant,
  singlePackVariantsFor
} from "@/lib/bought-together";
import type { Product, Variant } from "@/types";

function makeVariant(overrides: Partial<Variant> = {}): Variant {
  return {
    id: overrides.id ?? "var-1",
    sku: overrides.sku ?? "SKU-1",
    size: overrides.size ?? { id: "s1", label: "2 x 3 ft", widthCm: 60, heightCm: 90 },
    packQty: overrides.packQty ?? 1,
    priceMode: overrides.priceMode ?? "fixed",
    priceInr: overrides.priceInr === undefined ? 1000 : overrides.priceInr,
    compareAtInr: overrides.compareAtInr ?? null,
    available: overrides.available ?? true,
    leadTimeDays: overrides.leadTimeDays ?? 3,
    weightGrams: overrides.weightGrams ?? 4000,
    dimensionsCm: overrides.dimensionsCm ?? null
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: overrides.id ?? "p-1",
    slug: overrides.slug ?? "sample-board",
    name: overrides.name ?? "Sample Board",
    categoryId: overrides.categoryId ?? "white-boards",
    seriesId: overrides.seriesId ?? "eco-premium",
    subcategoryIds: [],
    boardType: "non-magnetic",
    surfaceKind: "marker",
    magnetic: false,
    doubleSided: false,
    surface: "Melamine",
    frame: "Aluminium",
    corners: "ABS",
    colours: [],
    minimumOrderQuantity: overrides.minimumOrderQuantity ?? 1,
    blurb: "",
    description: "",
    specs: [],
    media: [],
    variants: overrides.variants ?? [makeVariant()],
    hsnCode: "96100000",
    gstRate: 12,
    enquiryOnly: overrides.enquiryOnly ?? false,
    needsData: false,
    featured: false
  };
}

describe("pickDefaultBundleVariant & singlePackVariantsFor", () => {
  it("prefers available priced single-pack variant", () => {
    const prod = makeProduct({
      variants: [
        makeVariant({ id: "pack-2", packQty: 2, priceInr: 1800 }),
        makeVariant({ id: "quote", priceMode: "on_request", priceInr: null }),
        makeVariant({ id: "unavail", available: false, priceInr: 900 }),
        makeVariant({ id: "good", priceMode: "fixed", priceInr: 1250 })
      ]
    });

    expect(singlePackVariantsFor(prod).map((v) => v.id)).toEqual(["quote", "unavail", "good"]);
    expect(pickDefaultBundleVariant(prod)?.id).toBe("good");
  });

  it("falls back to available on-request variant when no numeric price exists", () => {
    const stand = makeProduct({
      slug: "three-leg-stand",
      enquiryOnly: true,
      variants: [makeVariant({ id: "std-1", priceMode: "on_request", priceInr: null })]
    });

    expect(pickDefaultBundleVariant(stand)?.id).toBe("std-1");
    expect(isPricedBundleVariant(stand, stand.variants[0])).toBe(false);
  });
});

describe("computeBundleSummary", () => {
  const board = makeProduct({
    slug: "eco-premium-white-board",
    name: "Eco Premium White Board",
    variants: [makeVariant({ id: "wb-1", priceInr: 1500 })]
  });
  const notice = makeProduct({
    slug: "eco-premium-notice-board",
    name: "Eco Premium Notice Board",
    variants: [makeVariant({ id: "nb-1", priceInr: 950 })]
  });
  const stand = makeProduct({
    slug: "three-leg-stand",
    name: "Three Leg Stand",
    enquiryOnly: true,
    variants: [makeVariant({ id: "st-1", priceMode: "on_request", priceInr: null })]
  });

  it("computes total strictly for checked priced items and tracks quoted companions", () => {
    const summary = computeBundleSummary([
      { product: board, variant: board.variants[0], checked: true },
      { product: notice, variant: notice.variants[0], checked: true },
      { product: stand, variant: stand.variants[0], checked: true }
    ]);

    expect(summary.selectedCount).toBe(3);
    expect(summary.pricedItems).toHaveLength(2);
    expect(summary.totalInr).toBe(2450);
    expect(summary.quotedItems.map((q) => q.slug)).toEqual(["three-leg-stand"]);
  });

  it("excludes unchecked items and respects minimumOrderQuantity", () => {
    const bulkBoard = makeProduct({
      slug: "bulk-board",
      minimumOrderQuantity: 2,
      variants: [makeVariant({ id: "bb-1", priceInr: 600 })]
    });
    const summary = computeBundleSummary([
      { product: bulkBoard, variant: bulkBoard.variants[0], checked: true },
      { product: notice, variant: notice.variants[0], checked: false }
    ]);

    expect(summary.selectedCount).toBe(1);
    expect(summary.totalInr).toBe(1200);
    expect(summary.pricedItems[0]?.quantity).toBe(2);
  });

  it("handles all-quoted or empty selections cleanly without zero-rupee cartable items", () => {
    const quotedOnly = computeBundleSummary([
      { product: stand, variant: stand.variants[0], checked: true }
    ]);
    expect(quotedOnly.selectedCount).toBe(1);
    expect(quotedOnly.pricedItems).toEqual([]);
    expect(quotedOnly.totalInr).toBe(0);
    expect(quotedOnly.quotedItems).toHaveLength(1);

    const noneChecked = computeBundleSummary([
      { product: board, variant: board.variants[0], checked: false }
    ]);
    expect(noneChecked.selectedCount).toBe(0);
    expect(noneChecked.pricedItems).toEqual([]);
    expect(noneChecked.quotedItems).toEqual([]);
  });
});
