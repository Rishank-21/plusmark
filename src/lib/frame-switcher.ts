import type { RelatedProductCandidate } from "@/components/admin/product-editor-types";
import {
  FRAME_LABEL_PREFIX,
  FRAME_LINKS_PREFIX,
  FRAME_TAG_PREFIX,
  FRAME_TIER_OPTIONS,
  type FrameTierId,
  canonicalFrameSeries,
  deriveFrameGroupKey,
  isInternalFrameTag,
  parseFrameLabelTag,
  parseFrameLinkEntries,
  parseFrameTag
} from "@/lib/catalog";
import type { BoardType, SurfaceKind } from "@/types";

export interface ResolvedFrameSlot {
  tierId: FrameTierId;
  label: string;
  isCurrent: boolean;
  linkedProduct: RelatedProductCandidate | null;
  linkedSlug: string | null;
}

const VALID_TIER_SET = new Set<string>(FRAME_TIER_OPTIONS.map((t) => t.id));

/**
 * Resolves the 4 frame slots (`metallic-premium`, `eco-premium`, `deluxe-standard`, `eco-regular`)
 * from either explicit `frame-links:` tags or legacy `frame:` family groups.
 */
export function resolveFourFrameSlots({
  id,
  slug,
  categoryId,
  seriesId,
  boardType,
  surfaceKind,
  doubleSided,
  frame,
  tagsText,
  products
}: {
  id: string | null;
  slug: string;
  categoryId: string;
  seriesId: string;
  boardType: BoardType | string;
  surfaceKind: SurfaceKind | string;
  doubleSided: boolean;
  frame: string;
  tagsText: string;
  products: RelatedProductCandidate[];
}): {
  isOff: boolean;
  isGroupDerived: boolean;
  currentTier: FrameTierId | null;
  slots: ResolvedFrameSlot[];
} {
  const tags = tagsText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const bySlug = new Map(products.map((p) => [p.slug.toLowerCase(), p]));
  const rawCanonical = canonicalFrameSeries(seriesId, slug, frame);
  const currentTier: FrameTierId | null =
    rawCanonical && VALID_TIER_SET.has(rawCanonical) ? (rawCanonical as FrameTierId) : null;

  const explicitTag = parseFrameTag(tags);
  const explicitEntries = parseFrameLinkEntries(tags);

  const slotSlugMap = new Map<FrameTierId, string>();
  let isGroupDerived = false;

  if (explicitEntries.length > 0) {
    for (const entry of explicitEntries) {
      if (entry.tier && VALID_TIER_SET.has(entry.tier)) {
        slotSlugMap.set(entry.tier, entry.slug);
      } else {
        const match = bySlug.get(entry.slug);
        const inferred = match ? canonicalFrameSeries(match.series_id, match.slug, match.frame) : null;
        if (inferred && VALID_TIER_SET.has(inferred) && !slotSlugMap.has(inferred as FrameTierId)) {
          slotSlugMap.set(inferred as FrameTierId, entry.slug);
        }
      }
    }
  } else if (explicitTag !== null) {
    const groupKey = deriveFrameGroupKey({
      slug,
      categoryId,
      seriesId,
      boardType,
      surfaceKind,
      doubleSided,
      tags
    });
    if (groupKey) {
      isGroupDerived = true;
      for (const cand of products) {
        if ((id && cand.id === id) || (slug && cand.slug === slug)) continue;
        const candGroup = deriveFrameGroupKey({
          slug: cand.slug,
          name: cand.name,
          categoryId: cand.category_id,
          seriesId: cand.series_id,
          boardType: cand.board_type,
          surfaceKind: cand.surface_kind,
          doubleSided: cand.double_sided,
          tags: cand.tags
        });
        if (candGroup !== groupKey) continue;
        const candSeries = canonicalFrameSeries(cand.series_id, cand.slug, cand.frame);
        if (candSeries && VALID_TIER_SET.has(candSeries) && !slotSlugMap.has(candSeries as FrameTierId)) {
          slotSlugMap.set(candSeries as FrameTierId, cand.slug.toLowerCase());
        }
      }
    }
  }

  const isOff = explicitTag === null && explicitEntries.length === 0;

  const slots: ResolvedFrameSlot[] = FRAME_TIER_OPTIONS.map((opt) => {
    const isCurrent = currentTier === opt.id;
    const linkedSlug = isCurrent ? null : (slotSlugMap.get(opt.id) ?? null);
    const linkedProduct = linkedSlug ? (bySlug.get(linkedSlug) ?? null) : null;
    return {
      tierId: opt.id,
      label: opt.label,
      isCurrent,
      linkedProduct,
      linkedSlug
    };
  });

  return { isOff, isGroupDerived, currentTier, slots };
}

/**
 * Updates `tagsText` with explicit `frame-links:tier=slug|...` mappings
 * (or `frame:off` when all linked frame options are removed).
 */
export function buildUpdatedFrameTags({
  tagsText,
  nextMap
}: {
  tagsText: string;
  nextMap: Map<FrameTierId, string>;
}): string {
  const rawTags = tagsText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const cleanKeywords = rawTags.filter((t) => !isInternalFrameTag(t));
  const preservedLabel = parseFrameLabelTag(rawTags);
  const out = [...cleanKeywords];

  const serializedLinks: string[] = [];
  for (const tier of FRAME_TIER_OPTIONS) {
    const targetSlug = nextMap.get(tier.id)?.trim().toLowerCase();
    if (targetSlug) serializedLinks.push(`${tier.id}=${targetSlug}`);
  }

  if (serializedLinks.length > 0) {
    out.push(`${FRAME_LINKS_PREFIX}${serializedLinks.join("|")}`);
    if (preservedLabel) out.push(`${FRAME_LABEL_PREFIX}${preservedLabel}`);
  } else {
    out.push(`${FRAME_TAG_PREFIX}off`);
  }

  return out.join(", ");
}
