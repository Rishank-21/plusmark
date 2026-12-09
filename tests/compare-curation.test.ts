import { describe, expect, it } from "vitest";
import {
  buildCompareEntry,
  buildCompareRows,
  computeComparisonModel,
  getDefaultCompareRowsForEntry
} from "@/lib/compare";
import { normalizeCompareCurationMap } from "@/lib/compare-meta";
import type { Product } from "@/types";

function sampleBoard(overrides: Partial<Product> = {}): Product {
  return {
    id: overrides.id ?? "p-1",
    slug: overrides.slug ?? "board-one",
    name: overrides.name ?? "Board One",
    categoryId: overrides.categoryId ?? "white-boards",
    seriesId: overrides.seriesId ?? "eco-premium",
    subcategoryIds: [],
    boardType: overrides.boardType ?? "non-magnetic",
    surfaceKind: overrides.surfaceKind ?? "marker",
    magnetic: overrides.magnetic ?? false,
    doubleSided: overrides.doubleSided ?? false,
    surface: overrides.surface ?? "Melamine Surface",
    frame: overrides.frame ?? "Ribbed Aluminium Frame",
    corners: overrides.corners ?? "ABS Corners",
    colours: [],
    minimumOrderQuantity: 1,
    blurb: "",
    description: "",
    specs: overrides.specs ?? [],
    media: [],
    variants: [
      {
        id: "v-1",
        sku: "SKU-1",
        size: { id: "2x3", label: "2 x 3 ft", widthCm: 60, heightCm: 90 },
        packQty: 1,
        priceMode: "fixed",
        priceInr: 1200,
        compareAtInr: null,
        available: true,
        leadTimeDays: 3,
        weightGrams: 3000,
        dimensionsCm: null
      }
    ],
    hsnCode: "96100000",
    gstRate: 12,
    enquiryOnly: false,
    needsData: false,
    featured: false
  };
}

describe("normalizeCompareCurationMap", () => {
  it("normalizes hiddenRows, rowLabels, rowValues, and custom attributes cleanly", () => {
    const map = normalizeCompareCurationMap({
      "eco-premium-white-board": {
        bestFor: " Daily classrooms ",
        usageLevel: "regular",
        lockable: false,
        hiddenRows: ["series", "corners", "series", "  "],
        rowLabels: { frame: " Body Frame ", empty: "   " },
        rowValues: { surface: " High Gloss Marker Surface " },
        attributes: { Warranty: " 2 Years " }
      }
    });

    expect(map["eco-premium-white-board"]).toEqual({
      bestFor: "Daily classrooms",
      usageLevel: "regular",
      lockable: false,
      hiddenRows: ["series", "corners"],
      rowLabels: { frame: "Body Frame" },
      rowValues: { surface: "High Gloss Marker Surface" },
      attributes: { Warranty: "2 Years" }
    });
  });
});

describe("buildCompareRows & getDefaultCompareRowsForEntry", () => {
  const boardA = sampleBoard({ slug: "board-a", name: "Board A" });
  const boardB = sampleBoard({
    slug: "board-b",
    name: "Board B",
    seriesId: "metallic-premium",
    magnetic: true,
    frame: "Metallic Heavy Frame"
  });

  it("exposes default rows and allows hiding, renaming, and overriding any default attribute", () => {
    const entryA = buildCompareEntry(boardA, {
      hiddenRows: ["series", "corners", "custom-size"],
      rowLabels: { frame: "Frame Finish" },
      rowValues: { surface: "Custom Enamel Steel" },
      attributes: { Warranty: "5 Years" }
    });
    const entryB = buildCompareEntry(boardB, {});

    const defaults = getDefaultCompareRowsForEntry(entryA);
    expect(defaults.map((r) => r.key)).toContain("series");
    expect(defaults.map((r) => r.key)).toContain("surface");
    expect(defaults.map((r) => r.key)).toContain("frame");

    const rows = buildCompareRows([entryA, entryB]);
    const keys = rows.map((r) => r.key);
    expect(keys).not.toContain("series");
    expect(keys).not.toContain("corners");
    expect(keys).not.toContain("custom-size");
    expect(keys).toContain("cmp-warranty");

    const surfaceRow = rows.find((r) => r.key === "surface");
    expect(surfaceRow?.values[0]).toBe("Custom Enamel Steel");
    expect(surfaceRow?.values[1]).toBe("Melamine Surface");

    const frameRow = rows.find((r) => r.key === "frame");
    expect(frameRow?.label).toBe("Frame Finish");
    expect(frameRow?.values).toEqual(["Ribbed Aluminium Frame", "Metallic Heavy Frame"]);
  });

  it("exposes peer-derived spec rows in getDefaultCompareRowsForEntry so they can be edited or hidden", () => {
    const main = sampleBoard({
      slug: "acrylic-folder-display-board",
      name: "Acrylic Folder Display Board",
      categoryId: "specialty-boards",
      specs: [{ label: "Folders", value: "Transparent A4 pockets" }]
    });
    const peerA = sampleBoard({
      slug: "adc-single",
      name: "ADC Single Door",
      categoryId: "acrylic-door-cover-notice-boards",
      specs: [
        { label: "Type", value: "Single door ADC" },
        { label: "Framing", value: "45mm aluminium" },
        { label: "Cover", value: "Acrylic door" },
        { label: "Locking", value: "Key lock" }
      ]
    });
    const peerB = sampleBoard({
      slug: "adc-double",
      name: "ADC Double Door",
      categoryId: "acrylic-door-cover-notice-boards",
      specs: [
        { label: "Type", value: "Double door ADC" },
        { label: "Framing", value: "45mm aluminium" },
        { label: "Cover", value: "Acrylic door" },
        { label: "Locking", value: "Key lock" }
      ]
    });

    const entryMain = buildCompareEntry(main, {});
    const entryA = buildCompareEntry(peerA, {});
    const entryB = buildCompareEntry(peerB, {});

    const templates = getDefaultCompareRowsForEntry(entryMain, [entryA, entryB]);
    const keys = templates.map((t) => t.key);
    expect(keys).toContain("spec-type");
    expect(keys).toContain("spec-framing");
    expect(keys).toContain("spec-cover");
    expect(keys).toContain("spec-locking");
    expect(templates.find((t) => t.key === "spec-type")?.fromPeerOnly).toBe(true);

    // Hiding all peer-derived spec rows + built-in rows removes them from buildCompareRows too
    const clearedMain = buildCompareEntry(main, {
      hiddenRows: keys,
      rowValues: {}
    });
    expect(buildCompareRows([clearedMain, entryA, entryB])).toEqual([]);

    // Editing a peer-derived row fills the current product cell instead of "-"
    const editedMain = buildCompareEntry(main, {
      rowValues: { "spec-type": "Multi-pocket folder display" }
    });
    const typeRow = buildCompareRows([editedMain, entryA, entryB]).find((r) => r.key === "spec-type");
    expect(typeRow?.values[0]).toBe("Multi-pocket folder display");
  });

  it("computes real storefront comparison model without blowing up rows", () => {
    const model = computeComparisonModel("eco-premium-white-board", [
      "metallic-premium-white-board",
      "deluxe-standard-white-board"
    ]);
    expect(model).not.toBeNull();
    expect(model?.columns).toHaveLength(3);
    expect(model?.rows.length).toBeGreaterThanOrEqual(4);
  });
});
