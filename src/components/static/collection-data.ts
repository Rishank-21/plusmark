import { categories, getSeries, isStorefrontListed, priceRangeFor, products, seriesList } from "@/lib/catalog";
import { kindDisplayLabel } from "@/lib/collection-meta";
import type { MediaAsset, Product } from "@/types";

export type CollectionKind = "Collection" | "Series";

export interface EditorialCollection {
  slug: string;
  name: string;
  kind: CollectionKind;
  blurb: string;
  basis: string;
  image?: MediaAsset | null;
  select: () => Product[];
}

const DEFAULT_META_COPY: Record<string, string> = {
  "metallic-premium":
    "Heavy-duty range with high-gloss writing face, heavy-duty anodized aluminium frame and Dual-Tone corners.",
  "eco-premium": "Marker & chalk grade HPL face on a ribbed anodized aluminium frame for everyday use.",
  "deluxe-standard": "Dependable everyday range with deluxe anodized aluminium frame and chrome corners.",
  "eco-regular": "Lightweight ribbed frame with the widest size ladder — starting from 1 × 1 ft."
};

function seriesToCollection(s: (typeof seriesList)[number]): EditorialCollection {
  const kind = kindDisplayLabel(s.kind);
  const customImage: MediaAsset | null = s.image
    ? { publicId: s.image, alt: s.name, width: 1200, height: 900, source: "product" }
    : null;
  return {
    slug: s.id,
    name: s.name,
    kind,
    blurb:
      (s.blurb && s.blurb.trim()) ||
      DEFAULT_META_COPY[s.id] ||
      [s.surface, s.frame].filter(Boolean).join(" · ") ||
      `${kind} of Plusmark products.`,
    basis: `Products grouped under ${s.name}.`,
    image: customImage,
    select: () =>
      products
        .filter((p) => isStorefrontListed(p) && p.seriesId === s.id)
        .sort((a, b) => Number(priceRangeFor(b).min !== null) - Number(priceRangeFor(a).min !== null))
  };
}

/**
 * Returns all active live Collections & Series from the catalog engine.
 * Since Collection and Series share one unified model in DB/admin, every
 * item renders dynamically with its chosen kind ("Collection" or "Series").
 */
export function getLiveCollections(): EditorialCollection[] {
  return [...seriesList]
    .filter((s) => s.active !== false)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.name.localeCompare(b.name))
    .map(seriesToCollection);
}

/** Built-in compatibility exports for static callers (use getLiveCollections() when live catalog has hydrated). */
export const collections: EditorialCollection[] = getLiveCollections();

/** Optional virtual/legacy collection aliases kept so older links remain reachable. */
function legacyVirtualCollection(slug: string): EditorialCollection | undefined {
  if (slug === "ceramic-boards") {
    return {
      slug: "ceramic-boards",
      name: "Ceramic steel boards",
      kind: "Collection",
      blurb: "Hard, non-porous porcelain enamel / ceramic steel boards for continuous writing.",
      basis: "Ceramic steel products across categories.",
      select: () => products.filter((p) => isStorefrontListed(p) && (p.boardType === "ceramic" || p.slug.includes("ceramic")))
    };
  }
  if (slug === "magnetic-boards") {
    return {
      slug: "magnetic-boards",
      name: "Magnetic boards",
      kind: "Collection",
      blurb: "Resin coated steel and ceramic faces that hold magnets and charts.",
      basis: "Magnetic boards across categories.",
      select: () => products.filter((p) => isStorefrontListed(p) && p.magnetic)
    };
  }
  const cat = categories.find((c) => c.id === slug || c.slug === slug);
  if (cat) {
    return {
      slug: cat.slug,
      name: cat.name,
      kind: "Collection",
      blurb: cat.description || cat.name,
      basis: `Products in ${cat.name}.`,
      select: () => products.filter((p) => isStorefrontListed(p) && p.categoryId === cat.id)
    };
  }
  return undefined;
}

export function getCollection(slug: string): EditorialCollection | undefined {
  return getLiveCollections().find((c) => c.slug === slug) ?? legacyVirtualCollection(slug);
}

export function collectionsByKind(): { kind: CollectionKind; items: EditorialCollection[] }[] {
  const live = getLiveCollections();
  const kinds: CollectionKind[] = ["Collection", "Series"];
  return kinds
    .map((kind) => ({ kind, items: live.filter((c) => c.kind === kind) }))
    .filter((group) => group.items.length > 0);
}

export function relatedCollections(collection: EditorialCollection, limit = 3): EditorialCollection[] {
  const live = getLiveCollections();
  const sameKind = live.filter((c) => c.kind === collection.kind && c.slug !== collection.slug);
  const others = live.filter((c) => c.kind !== collection.kind && c.slug !== collection.slug);
  return [...sameKind, ...others].slice(0, limit);
}

/** Optional technical construction details when defined on a Collection/Series. */
export function seriesFacts(id: string | null) {
  const s = id ? getSeries(id) ?? null : null;
  if (!s) return null;
  if (!s.surface && !s.frame && !s.corners && (!s.sizes || s.sizes.length === 0)) return null;
  return s;
}
