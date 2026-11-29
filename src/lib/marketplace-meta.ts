export const MARKETPLACE_PRICES_KEY = "marketplace_prices";

export interface ProductMarketplaceEntry {
  amazonUrl?: string | null;
  amazonPriceInr?: number | null;
  flipkartUrl?: string | null;
  flipkartPriceInr?: number | null;
  updatedAt?: string | null;
}

export type MarketplacePricesMap = Record<string, ProductMarketplaceEntry>;

function cleanUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function cleanPrice(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : null;
}

export function normalizeMarketplacePricesMap(raw: unknown): MarketplacePricesMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: MarketplacePricesMap = {};
  for (const [slug, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!slug.trim() || !val || typeof val !== "object") continue;
    const entry = val as Record<string, unknown>;
    const normalized: ProductMarketplaceEntry = {
      amazonUrl: cleanUrl(entry.amazonUrl),
      amazonPriceInr: cleanPrice(entry.amazonPriceInr),
      flipkartUrl: cleanUrl(entry.flipkartUrl),
      flipkartPriceInr: cleanPrice(entry.flipkartPriceInr),
      updatedAt: typeof entry.updatedAt === "string" && entry.updatedAt.trim() ? entry.updatedAt : null
    };
    if (
      normalized.amazonUrl ||
      normalized.amazonPriceInr !== null ||
      normalized.flipkartUrl ||
      normalized.flipkartPriceInr !== null
    ) {
      out[slug.trim()] = normalized;
    }
  }
  return out;
}
