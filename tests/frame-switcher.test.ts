import { describe, expect, it } from "vitest";
import type { RelatedProductCandidate } from "@/components/admin/product-editor-types";
import {
  FRAME_TIER_OPTIONS,
  parseFrameLinkEntries,
  parseFrameLinksTag,
  parseFrameLinkTierMap
} from "@/lib/catalog";
import {
  buildUpdatedFrameTags,
  resolveFourFrameSlots
} from "@/lib/frame-switcher";

describe("frame-links tag parsing", () => {
  it("defines the 4 standard frame tier options", () => {
    expect(FRAME_TIER_OPTIONS.map((t) => t.id)).toEqual([
      "metallic-premium",
      "eco-premium",
      "deluxe-standard",
      "eco-regular"
    ]);
  });

  it("parses tier=slug entries and maps slugs to tier IDs", () => {
    const tags = [
      "classroom",
      "frame-links:metallic-premium=mp-wb|eco-premium=ep-wb|deluxe-standard=ds-wb"
    ];
    expect(parseFrameLinkEntries(tags)).toEqual([
      { tier: "metallic-premium", slug: "mp-wb" },
      { tier: "eco-premium", slug: "ep-wb" },
      { tier: "deluxe-standard", slug: "ds-wb" }
    ]);
    expect(parseFrameLinksTag(tags)).toEqual(["mp-wb", "ep-wb", "ds-wb"]);
    expect(parseFrameLinkTierMap(tags)).toEqual({
      "mp-wb": "metallic-premium",
      "ep-wb": "eco-premium",
      "ds-wb": "deluxe-standard"
    });
  });

  it("parses legacy slug-only frame-links tags without tiers", () => {
    const tags = ["frame-links:slug-one|slug-two"];
    expect(parseFrameLinkEntries(tags)).toEqual([
      { tier: null, slug: "slug-one" },
      { tier: null, slug: "slug-two" }
    ]);
    expect(parseFrameLinksTag(tags)).toEqual(["slug-one", "slug-two"]);
    expect(parseFrameLinkTierMap(tags)).toEqual({});
  });
});

describe("buildUpdatedFrameTags", () => {
  it("preserves regular keywords and serializes selected frame tiers", () => {
    const nextMap = new Map<
      "metallic-premium" | "eco-premium" | "deluxe-standard" | "eco-regular",
      string
    >([
      ["metallic-premium", "mp-white-board"],
      ["deluxe-standard", "ds-white-board"]
    ]);

    const result = buildUpdatedFrameTags({
      tagsText: "classroom, frame:off, frame-links:old-slug, magnetic",
      nextMap
    });

    const parsedTags = result
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    expect(parsedTags).toContain("classroom");
    expect(parsedTags).toContain("magnetic");
    expect(parsedTags).not.toContain("frame:off");
    expect(parseFrameLinkTierMap(parsedTags)).toEqual({
      "mp-white-board": "metallic-premium",
      "ds-white-board": "deluxe-standard"
    });
  });

  it("sets frame:off when all frame slots are unchecked", () => {
    const result = buildUpdatedFrameTags({
      tagsText: "school, frame-links:eco-premium=ep-wb",
      nextMap: new Map()
    });
    const parsedTags = result
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    expect(parsedTags).toContain("school");
    expect(parsedTags).toContain("frame:off");
    expect(parseFrameLinksTag(parsedTags)).toEqual([]);
  });
});

describe("resolveFourFrameSlots", () => {
  const sampleProducts: RelatedProductCandidate[] = [
    {
      id: "id-mp",
      slug: "mp-white-board",
      name: "Metallic Premium White Board",
      category_id: "white-boards",
      series_id: "metallic-premium",
      board_type: "non-magnetic",
      surface_kind: "marker",
      double_sided: false,
      frame: "Metallic anodized frame"
    },
    {
      id: "id-ep",
      slug: "ep-white-board",
      name: "Eco Premium White Board",
      category_id: "white-boards",
      series_id: "eco-premium",
      board_type: "non-magnetic",
      surface_kind: "marker",
      double_sided: false,
      frame: "Ribbed anodized frame"
    },
    {
      id: "id-ds",
      slug: "ds-white-board",
      name: "Deluxe Standard White Board",
      category_id: "white-boards",
      series_id: "deluxe-standard",
      board_type: "non-magnetic",
      surface_kind: "marker",
      double_sided: false,
      frame: "Deluxe anodized frame"
    }
  ];

  it("resolves explicit tier=slug mappings into the 4 frame slots", () => {
    const resolved = resolveFourFrameSlots({
      id: "id-ds",
      slug: "ds-white-board",
      categoryId: "white-boards",
      seriesId: "deluxe-standard",
      boardType: "non-magnetic",
      surfaceKind: "marker",
      doubleSided: false,
      frame: "Deluxe anodized frame",
      tagsText: "frame-links:metallic-premium=mp-white-board|eco-premium=ep-white-board",
      products: sampleProducts
    });

    expect(resolved.isOff).toBe(false);
    expect(resolved.currentTier).toBe("deluxe-standard");
    const byTier = Object.fromEntries(
      resolved.slots.map((slot) => [slot.tierId, slot])
    );
    expect(byTier["metallic-premium"]?.linkedProduct?.slug).toBe("mp-white-board");
    expect(byTier["eco-premium"]?.linkedProduct?.slug).toBe("ep-white-board");
    expect(byTier["eco-regular"]?.linkedProduct).toBeNull();
  });

  it("returns empty slots when frame:off is set", () => {
    const resolved = resolveFourFrameSlots({
      id: "id-ds",
      slug: "ds-white-board",
      categoryId: "white-boards",
      seriesId: "deluxe-standard",
      boardType: "non-magnetic",
      surfaceKind: "marker",
      doubleSided: false,
      frame: "Deluxe anodized frame",
      tagsText: "frame:off",
      products: sampleProducts
    });

    expect(resolved.isOff).toBe(true);
    expect(resolved.slots.every((slot) => slot.linkedProduct === null)).toBe(true);
  });

  it("falls back to matching frame-group family products when core series products have no frame:off tag", () => {
    const resolved = resolveFourFrameSlots({
      id: "id-ds",
      slug: "ds-white-board",
      categoryId: "white-boards",
      seriesId: "deluxe-standard",
      boardType: "non-magnetic",
      surfaceKind: "marker",
      doubleSided: false,
      frame: "Deluxe anodized frame",
      tagsText: "",
      products: sampleProducts
    });

    expect(resolved.isOff).toBe(false);
    expect(resolved.isGroupDerived).toBe(true);
    const byTier = Object.fromEntries(
      resolved.slots.map((slot) => [slot.tierId, slot])
    );
    expect(byTier["metallic-premium"]?.linkedSlug).toBe("mp-white-board");
    expect(byTier["eco-premium"]?.linkedSlug).toBe("ep-white-board");
  });
});
