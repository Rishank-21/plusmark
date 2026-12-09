import type { UsageLevel } from "@/types";

export const COMPARE_CURATION_KEY = "compare_curation";

export interface ProductCompareMeta {
  bestFor?: string | null;
  usageLevel?: UsageLevel | null;
  lockable?: boolean | null;
  /** Additional comparison rows keyed by attribute label (e.g. "Warranty": "2 Years"). */
  attributes?: Record<string, string> | null;
  /** Built-in comparison row keys removed/hidden for this product (e.g. "series", "corners", "custom-size"). */
  hiddenRows?: string[] | null;
  /** Custom renamed labels keyed by comparison row key (e.g. { "series": "Grade" }). */
  rowLabels?: Record<string, string> | null;
  /** Overridden cell values for this product keyed by comparison row key (e.g. { "frame": "Heavy Anodized" }). */
  rowValues?: Record<string, string> | null;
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

function cleanStringRecord(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    const cleanVal =
      typeof val === "string"
        ? val.trim()
        : val !== null && val !== undefined
          ? String(val).trim()
          : "";
    if (cleanKey && cleanVal) {
      out[cleanKey] = cleanVal;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function cleanStringArray(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out.length > 0 ? out : null;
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
    const attributes = cleanStringRecord(obj.attributes);
    const hiddenRows = cleanStringArray(obj.hiddenRows);
    const rowLabels = cleanStringRecord(obj.rowLabels);
    const rowValues = cleanStringRecord(obj.rowValues);

    if (
      bestFor ||
      usageLevel ||
      lockable !== null ||
      attributes ||
      hiddenRows ||
      rowLabels ||
      rowValues
    ) {
      out[cleanSlug] = {
        ...(bestFor ? { bestFor } : {}),
        ...(usageLevel ? { usageLevel } : {}),
        ...(lockable !== null ? { lockable } : {}),
        ...(attributes ? { attributes } : {}),
        ...(hiddenRows ? { hiddenRows } : {}),
        ...(rowLabels ? { rowLabels } : {}),
        ...(rowValues ? { rowValues } : {})
      };
    }
  }
  return out;
}
