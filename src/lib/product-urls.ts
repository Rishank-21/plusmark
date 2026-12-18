import type { Product } from "@/types";

/**
 * Canonical buyer-first product URL slugs (`Board Type -> Size Range -> Frame Series`).
 * Maps internal/legacy Supabase product slugs to search-first public URLs while keeping
 * DB keys, Cloudinary media folders, orders, cart items, and admin URLs stable.
 */
export const LEGACY_TO_CANONICAL_SLUG: Readonly<Record<string, string>> = {
  // Metallic Premium (2 x 3 ft to 8 x 4 ft)
  "metallic-premium-white-board": "white-board-2x3-to-8x4-ft-metallic-premium",
  "metallic-premium-magnetic-board": "magnetic-whiteboard-2x3-to-8x4-ft-metallic-premium",
  "metallic-premium-ceramic-board": "ceramic-whiteboard-2x3-to-8x4-ft-metallic-premium",
  "metallic-premium-chalk-board": "green-chalkboard-2x3-to-8x4-ft-metallic-premium",
  "metallic-premium-magnetic-chalk-board": "magnetic-chalkboard-2x3-to-8x4-ft-metallic-premium",
  "metallic-premium-ceramic-chalk-board": "ceramic-chalkboard-2x3-to-8x4-ft-metallic-premium",
  "metallic-premium-notice-board": "notice-pin-board-2x3-to-8x4-ft-metallic-premium",

  // Eco Premium (1 x 1 ft / 1.5 x 2 ft to 8 x 4 ft)
  "eco-premium-white-board": "white-board-1x1-to-8x4-ft-eco-premium",
  "eco-premium-magnetic-board": "magnetic-whiteboard-1x1-to-8x4-ft-eco-premium",
  "eco-premium-chalk-board": "green-chalkboard-1x1-to-8x4-ft-eco-premium",
  "eco-premium-magnetic-chalk-board": "magnetic-chalkboard-1x1-to-8x4-ft-eco-premium",
  "eco-premium-notice-board": "notice-pin-board-1-5x2-to-8x4-ft-eco-premium",
  "eco-premium-both-side-board": "double-sided-whiteboard-chalkboard-1x1-to-8x4-ft-eco-premium",

  // Eco Regular (1 x 1 ft to 8 x 4 ft)
  "eco-regular-white-board": "white-board-1x1-to-8x4-ft-eco-regular",
  "eco-regular-magnetic-board": "magnetic-whiteboard-1x1-to-8x4-ft-eco-regular",
  "eco-regular-chalk-board": "green-chalkboard-1x1-to-8x4-ft-eco-regular",
  "eco-regular-magnetic-chalk-board": "magnetic-chalkboard-1x1-to-8x4-ft-eco-regular",
  "eco-regular-notice-board": "notice-pin-board-1x1-to-8x4-ft-eco-regular",
  "eco-adc-notice-board-single-door": "lockable-acrylic-notice-board-single-door-1x1-to-8x4-ft-eco-regular",

  // Deluxe Standard & Deluxe 45 mm ADC (3 x 4 ft to 8 x 4 ft)
  "deluxe-standard-white-board": "white-board-3x4-to-8x4-ft-deluxe-standard",
  "deluxe-standard-magnetic-board": "magnetic-whiteboard-3x4-to-8x4-ft-deluxe-standard",
  "deluxe-standard-ceramic-board": "ceramic-whiteboard-3x4-to-8x4-ft-deluxe-standard",
  "deluxe-standard-chalk-board": "green-chalkboard-3x4-to-8x4-ft-deluxe-standard",
  "deluxe-standard-magnetic-chalk-board": "magnetic-chalkboard-3x4-to-8x4-ft-deluxe-standard",
  "deluxe-standard-ceramic-chalk-board": "ceramic-chalkboard-3x4-to-8x4-ft-deluxe-standard",
  "deluxe-standard-notice-board": "notice-pin-board-3x4-to-8x4-ft-deluxe-standard",
  "deluxe-45mm-adc-notice-board-single-door": "lockable-acrylic-notice-board-single-door-3x4-to-8x4-ft-deluxe-45mm",
  "deluxe-45mm-adc-notice-board-double-door": "lockable-acrylic-notice-board-double-door-3x4-to-8x4-ft-deluxe-45mm",

  // Key Hanger Boards, Study Table, Stand, & School Classroom Benches
  "deluxe-key-hanger-board": "key-hanger-board-15-to-100-keys-deluxe-standard",
  "key-hanger-board": "key-hanger-board-15-to-100-keys",
  "pds-500": "board-display-stand-pds-500",
  "student-study-table": "kids-homework-study-table",
  "pds-sb-801": "school-classroom-desk-bench-pds-sb-801",
  "pds-sb-802": "school-classroom-desk-bench-pds-sb-802",
  "pds-sb-803": "school-classroom-desk-bench-pds-sb-803",
  "pds-sb-804": "school-classroom-desk-bench-pds-sb-804",
  "pds-sb-805": "school-classroom-desk-bench-pds-sb-805",
  "pds-sb-806": "school-classroom-desk-bench-pds-sb-806",
  "pds-sb-807": "school-classroom-desk-bench-pds-sb-807",
  "pds-sb-808": "school-classroom-desk-bench-pds-sb-808",
  "pds-sb-809": "school-classroom-desk-bench-pds-sb-809",
  "pds-sb-810": "school-classroom-desk-bench-pds-sb-810",
  "pds-sb-811": "school-classroom-desk-bench-pds-sb-811",
  "pds-sb-812": "school-classroom-desk-bench-pds-sb-812",
  "pds-sb-813": "school-classroom-desk-bench-pds-sb-813",
  "pds-sb-814": "school-classroom-desk-bench-pds-sb-814",
  "pds-sb-815": "school-classroom-desk-bench-pds-sb-815"
};

export const CANONICAL_TO_LEGACY_SLUG: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(LEGACY_TO_CANONICAL_SLUG).map(([legacy, canonical]) => [canonical, legacy])
);

const FRAME_PREFIX_RE = /^(?:Metallic\s+Premium|Eco\s+Premium|Eco\s+Regular|Deluxe\s+Standard|Deluxe\s+45\s*mm|Eco)\s+/i;

const BUYER_BOARD_BY_SLUG: Readonly<Record<string, string>> = {
  "pds-500": "Board Display Stand (PDS-500)",
  "student-study-table": "Kids Homework Study Table",
  "combination-board": "Combination Whiteboard & Pin Notice Board",
  "acrylic-folder-display-board": "Acrylic Folder Display Board (SOP 5S)",
  "cork-notice-board": "Natural Cork Pin-Up Notice Board",
  "fabric-notice-board": "Velvet Fabric Pin-Up Notice Board",
  "eco-premium-both-side-board": "Double-Sided Whiteboard & Chalkboard",
  "deluxe-45mm-adc-notice-board-single-door": "Lockable Acrylic Notice Board (Single Door)",
  "deluxe-45mm-adc-notice-board-double-door": "Lockable Acrylic Notice Board (Double Door)",
  "eco-adc-notice-board-single-door": "Lockable Acrylic Notice Board (Single Door)"
};

/** Returns the search-first canonical URL slug for a product or legacy slug. */
export function canonicalProductSlug(slugOrProduct: string | Pick<Product, "slug">): string {
  const raw = typeof slugOrProduct === "string" ? slugOrProduct : slugOrProduct.slug;
  const clean = raw.trim();
  return LEGACY_TO_CANONICAL_SLUG[clean] ?? clean;
}

/** Resolves either a canonical buyer-first URL slug or legacy slug back to the internal DB slug. */
export function internalProductSlug(slug: string): string {
  const clean = slug.trim();
  return CANONICAL_TO_LEGACY_SLUG[clean] ?? clean;
}

/** Public storefront path for a product (`/product/<buyer-first-slug>`). */
export function productPath(slugOrProduct: string | Pick<Product, "slug">): string {
  return `/product/${canonicalProductSlug(slugOrProduct)}`;
}

function compactFtRange(sizes: string[]): string | null {
  const clean = sizes
    .map((s) => s.trim())
    .filter((s) => s && !/^standard\s+size$/i.test(s) && !/^made\s+to\s+order$/i.test(s) && !/^custom$/i.test(s));
  if (clean.length === 0) return null;
  const normalize = (val: string) => val.replace(/\s*x\s*/gi, "×").replace(/\s+ft$/i, " ft");
  if (clean.length === 1) return normalize(clean[0]);
  const firstShort = normalize(clean[0]).replace(/\s+ft$/i, "");
  const lastShort = normalize(clean[clean.length - 1]);
  return `${firstShort}–${lastShort}`;
}

/** Returns the buyer-facing board name with the board type first (strip internal frame prefix). */
export function buyerFirstBoardName(input: { slug?: string; name: string; seriesName?: string | null }): string {
  const slug = input.slug?.trim() ?? "";
  if (slug && BUYER_BOARD_BY_SLUG[slug]) return BUYER_BOARD_BY_SLUG[slug];

  const benchMatch = slug.match(/^pds-sb-(\d+)$/i);
  if (benchMatch) {
    return `School Classroom Desk & Bench (PDS-SB ${benchMatch[1]})`;
  }

  let base = input.name.replace(FRAME_PREFIX_RE, "").trim();
  if (/^Magnetic Board$/i.test(base)) base = "Magnetic White Board";
  else if (/^Magnetic Chalk Board$/i.test(base)) base = "Magnetic Green Chalk Board";
  else if (/^Ceramic Board$/i.test(base)) base = "Ceramic White Board";
  else if (/^Ceramic Chalk Board$/i.test(base)) base = "Ceramic Green Chalk Board";
  else if (/^Chalk Board$/i.test(base)) base = "Green Chalk Board";
  else if (/^Notice Board$/i.test(base)) base = "Velvet Pin-Up Notice Board";
  else if (/^ADC Notice Board/i.test(base)) base = base.replace(/^ADC Notice Board/i, "Lockable Acrylic Notice Board");

  return base || input.name.trim();
}

function inferFrameBadge(input: { slug?: string; name: string; seriesName?: string | null }): string | null {
  const hay = `${input.slug ?? ""} ${input.name}`;
  if (/deluxe[- ]45\s*mm/i.test(hay)) return "Deluxe 45 mm";
  if (input.seriesName?.trim()) return input.seriesName.trim();
  if (/metallic[- ]premium/i.test(hay)) return "Metallic Premium";
  if (/eco[- ]premium/i.test(hay)) return "Eco Premium";
  if (/eco[- ]regular|^eco-adc/i.test(hay)) return "Eco Regular";
  if (/deluxe[- ]standard|^deluxe-key/i.test(hay)) return "Deluxe Standard";
  return null;
}

/** True when an existing seoTitle still puts Plusmark's internal frame/code first or uses generic range boilerplate. */
export function isLegacyProductSeoTitle(seoTitle: string | null | undefined): boolean {
  if (!seoTitle?.trim()) return true;
  const t = seoTitle.trim();
  return (
    FRAME_PREFIX_RE.test(t) ||
    /^PDS-\d+/i.test(t) ||
    /^School Bench PDS-SB/i.test(t) ||
    /Standard size to Made to order/i.test(t)
  );
}

/**
 * Generates a high-CTR Google Search title (`<= 68 chars`) putting `Board Type -> Size Range -> Frame | Plusmark` first.
 */
export function buildBuyerFirstSeoTitle(input: {
  slug?: string;
  name: string;
  seriesName?: string | null;
  sizes?: string[];
  existingSeoTitle?: string | null;
}): string {
  if (input.existingSeoTitle?.trim() && !isLegacyProductSeoTitle(input.existingSeoTitle)) {
    const clean = input.existingSeoTitle.trim();
    return /\bplusmark\b/i.test(clean) ? clean : `${clean} | Plusmark`;
  }

  const boardName = buyerFirstBoardName(input);
  const frameBadge = inferFrameBadge(input);
  const sizeSpan = compactFtRange(input.sizes ?? []);

  const candidates = [
    sizeSpan && frameBadge ? `${boardName} (${sizeSpan}) — ${frameBadge} | Plusmark` : "",
    sizeSpan ? `${boardName} (${sizeSpan}) | Plusmark` : "",
    frameBadge ? `${boardName} — ${frameBadge} Frame | Plusmark` : "",
    `${boardName} — Factory Direct | Plusmark`,
    `${boardName} | Plusmark`
  ].filter(Boolean);

  return candidates.find((c) => c.length <= 68) ?? `${boardName} | Plusmark`;
}

/**
 * Generates a Google Shopping / Merchant Feed variant title with `Board Type - Size (Frame Grade)`.
 */
export function buildBuyerFirstMerchantTitle(input: {
  slug?: string;
  name: string;
  seriesName?: string | null;
  sizeLabel?: string | null;
}): string {
  const boardName = buyerFirstBoardName(input);
  const frameBadge = inferFrameBadge(input);
  const rawSize = input.sizeLabel?.trim() ?? "";
  const isGenericSize = /^standard\s+size$|^made\s+to\s+order$|^custom$/i.test(rawSize);
  const sizeClean = rawSize && !isGenericSize ? rawSize.replace(/\s*x\s*/gi, " x ") : "";
  const withSize = sizeClean ? `${boardName} - ${sizeClean}` : boardName;
  const full = frameBadge && !withSize.toLowerCase().includes(frameBadge.toLowerCase())
    ? `${withSize} (${frameBadge} Frame)`
    : withSize;
  return full.slice(0, 150);
}

export interface ProductExploreLink {
  label: string;
  href: string;
}

/** Renders Cloudflare Workers Static Assets `_redirects` 301 rules for all legacy `/product/` and collection slugs. */
export function buildLegacyProductRedirectsText(): string {
  const lines = [
    "# Legacy category/collection aliases -> 301 canonical category URLs",
    "/collections/ceramic-boards /shop/white-boards/white-boards-ceramic 301",
    "/collections/ceramic-boards/ /shop/white-boards/white-boards-ceramic 301",
    "",
    "# Legacy frame-first and model-code product URLs -> 301 canonical buyer-first URLs"
  ];
  for (const [legacy, canonical] of Object.entries(LEGACY_TO_CANONICAL_SLUG)) {
    lines.push(`/product/${legacy} /product/${canonical} 301`);
    lines.push(`/product/${legacy}/ /product/${canonical} 301`);
  }
  return `${lines.join("\n")}\n`;
}
