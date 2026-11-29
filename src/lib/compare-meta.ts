import type { UsageLevel } from "@/types";

export const COMPARE_CURATION_KEY = "compare_curation";

export interface ProductCompareMeta {
  bestFor?: string | null;
  usageLevel?: UsageLevel | null;
  lockable?: boolean | null;
  /** Additional comparison rows keyed by attribute label (e.g. "Warranty": "2 Years"). */
  attributes?: Record<string, string> | null;
}

export type CompareCurationMap = Record<string, ProductCompareMeta>;

let liveCompareCurationMap: CompareCurationMap = {};

export function setLiveCompareCuration(next: CompareCurationMap | null | undefined): void {
  liveCompareCurationMap = next ?? {};
}

export function getLiveCompareCuration(): CompareCurationMap {
  return liveCompareCurationMap;
}

const VALID_USAGE_LEVELS = new Set<UsageLevel>(["light", "regular", "daily-intensive"]);

function cleanText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

function cleanAttributes(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    const cleanVal = typeof val === "string" ? val.trim() : val !== null && val !== undefined ? String(val).trim() : "";
    if (cleanKey && cleanVal) {
      out[cleanKey] = cleanVal;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function normalizeCompareCurationMap(raw: unknown): CompareCurationMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: CompareCurationMap = {};
  for (const [slug, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanSlug = slug.trim();
    if (!cleanSlug || !val || typeof val !== "object" || Array.isArray(val)) continue;
    const obj = val as Record<string, unknown>;
    const bestFor = cleanText(obj.bestFor);
    const usageRaw = typeof obj.usageLevel === "string" ? (obj.usageLevel.trim() as UsageLevel) : null;
    const usageLevel = usageRaw && VALID_USAGE_LEVELS.has(usageRaw) ? usageRaw : null;
    const lockable = typeof obj.lockable === "boolean" ? obj.lockable : null;
    const attributes = cleanAttributes(obj.attributes);

    if (bestFor || usageLevel || lockable !== null || attributes) {
      out[cleanSlug] = {
        ...(bestFor ? { bestFor } : {}),
        ...(usageLevel ? { usageLevel } : {}),
        ...(lockable !== null ? { lockable } : {}),
        ...(attributes ? { attributes } : {})
      };
    }
  }
  return out;
}
