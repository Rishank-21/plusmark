import type { CollectionGroupKind } from "@/types";

export const COLLECTION_META_KEY = "collection_series_meta";

export interface CollectionSeriesMetaItem {
  kind?: CollectionGroupKind;
  blurb?: string | null;
  image?: string | null;
  active?: boolean;
}

export type CollectionSeriesMetaMap = Record<string, CollectionSeriesMetaItem>;

export function normalizeCollectionGroupKind(raw: unknown, fallback: CollectionGroupKind = "series"): CollectionGroupKind {
  return raw === "collection" || raw === "series" ? raw : fallback;
}

export function kindDisplayLabel(kind?: CollectionGroupKind | null): "Collection" | "Series" {
  return kind === "collection" ? "Collection" : "Series";
}

export function normalizeCollectionSeriesMeta(raw: unknown): CollectionSeriesMetaMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: CollectionSeriesMetaMap = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!id.trim() || !entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    out[id.trim()] = {
      kind: normalizeCollectionGroupKind(obj.kind, "series"),
      blurb: typeof obj.blurb === "string" ? obj.blurb : null,
      image: typeof obj.image === "string" ? obj.image : null,
      active: typeof obj.active === "boolean" ? obj.active : true
    };
  }
  return out;
}
