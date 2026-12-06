/**
 * Plusmark-supplied photography mapped to Cloudinary public ids that are verified live.
 */

const PRODUCT_IMAGE_MAP: Record<string, string[]> = {
  "metallic-premium-white-board": ["metallic-premium-white-board"],
  "metallic-premium-chalk-board": ["metallic-premium-chalk-board"],
  "metallic-premium-magnetic-board": ["metallic-premium-magnetic-board"],
  "metallic-premium-magnetic-chalk-board": ["metallic-premium-magnetic-chalk-board"],
  "metallic-premium-ceramic-board": ["metallic-premium-ceramic-board"],
  "deluxe-standard-white-board": ["deluxe-standard-white-board"],
  "deluxe-standard-chalk-board": ["deluxe-standard-chalk-board"],
  "eco-premium-white-board": ["eco-premium-white-board"],
  "eco-regular-white-board": ["eco-regular-white-board"],
  "eco-premium-chalk-board": ["eco-premium-chalk-board"],
  "eco-regular-chalk-board": ["eco-regular-chalk-board"],
  "eco-regular-magnetic-board": ["eco-regular-magnetic-board"],
  "eco-regular-magnetic-chalk-board": ["eco-regular-magnetic-chalk-board"],
  "metallic-premium-notice-board": ["metallic-premium-notice-board"],
  "eco-premium-notice-board": ["eco-premium-notice-board"],
  "deluxe-standard-notice-board": ["deluxe-standard-notice-board"],
  "eco-regular-notice-board": ["eco-regular-notice-board"],
  "eco-premium-both-side-board": ["eco-premium-both-side-board"],
  "perforated-board": ["perforated-board"],
  "cork-notice-board": ["cork-notice-board"],
  "dry-wipe-schedule-board": ["dry-wipe-schedule-board"],
  "combination-board": ["combination-board"],
  "eco-adc-notice-board-single-door": ["eco-adc-notice-board-single-door"],
  "deluxe-45mm-adc-notice-board-double-door": ["deluxe-45mm-adc-notice-board-double-door"],
  "four-line-square-line-practice-board": ["four-line-square-line-practice-board"],
  "grooved-boards": ["grooved-boards"],
  "student-study-table": ["student-study-table"],
  "three-leg-stand": ["three-leg-stand"],
  "four-leg-stand": ["four-leg-stand"],
  "telescopic-stand": ["telescopic-stand"],
  "magazine-stand": ["magazine-stand"],
  "newspaper-stand": ["newspaper-stand"],
  "first-aid-box": ["first-aid-box"],
  "letter-box": ["letter-box"],
  "file-rack": ["file-rack"],
  "acrylic-folder-display-board": ["acrylic-folder-display-board"],
  "laminate-mdf-base-clipboard": ["laminate-mdf-base-clipboard"],
  "pre-lam-mdf-base-clipboard": ["pre-lam-mdf-base-clipboard"],
  "crystal-clear-base-clipboard": ["crystal-clear-base-clipboard"],
  "crystal-colour-base-clipboard": ["crystal-colour-base-clipboard"],
  "pds-sb-807": ["pds-sb-807"],
  "pds-sb-810": ["pds-sb-810"],
  "pds-sb-804": ["pds-sb-804"],
  "pds-sb-812": ["pds-sb-812"],
  "pds-sb-801": ["pds-sb-801"],
  "pds-sb-802": ["pds-sb-802"],
  "pds-sb-803": ["pds-sb-803"],
  "pds-sb-805": ["pds-sb-805"],
  "pds-sb-806": ["pds-sb-806"],
  "pds-sb-808": ["pds-sb-808"],
  "pds-sb-809": ["pds-sb-809"],
  "pds-sb-811": ["pds-sb-811"],
  "pds-sb-813": ["pds-sb-813"],
  "pds-sb-814": ["pds-sb-814"],
  "pds-sb-815": ["pds-sb-815"]
};

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  "white-boards": "metallic-premium-white-board",
  "chalk-boards": "metallic-premium-chalk-board",
  "notice-boards": "metallic-premium-notice-board",
  "acrylic-door-cover-notice-boards": "deluxe-45mm-adc-notice-board-double-door",
  "double-sided-boards": "eco-premium-both-side-board",
  "schedule-boards": "dry-wipe-schedule-board",
  "specialty-boards": "acrylic-folder-display-board",
  "display-boards": "grooved-boards",
  "board-study-essentials": "four-line-square-line-practice-board",
  "clipboards": "laminate-mdf-base-clipboard",
  "board-stands": "four-leg-stand",
  "school-benches": "pds-sb-807"
};

/** Optimized WebP photos migrated to Cloudflare Workers Static Assets & mirrored in Supabase Storage. */
const PRODUCT_IMAGE_PREFIX = "/images/plusmark/media/cloud/products/";

function productFile(base: string): string {
  return `${PRODUCT_IMAGE_PREFIX}${base}.webp`;
}

export function localProductImages(slug: string): string[] | null {
  const bases = PRODUCT_IMAGE_MAP[slug];
  return bases ? bases.map(productFile) : null;
}

export function localCategoryImage(categoryId: string): string | null {
  const base = CATEGORY_IMAGE_MAP[categoryId];
  return base ? productFile(base) : null;
}

export const APLUS_BRAND_PANEL = "";

const DEAD_SEED_MEDIA_IDS = new Set([
  "plusmark/products/steel-water-bottle",
  "plusmark/products/non-stick-tawa",
  "plusmark/products/spiral-notebook",
  "plusmark/products/gel-pen-pack",
  "plusmark/products/airtight-container-set"
]);

/** Filters legacy placeholder seed IDs that do not exist on Cloudinary. */
export function isDeadSeedMediaId(publicId: string | null | undefined): boolean {
  return Boolean(publicId && DEAD_SEED_MEDIA_IDS.has(publicId));
}

/** A+ detail panels are omitted cleanly until uploaded to Cloudinary. */
export function aPlusPanelsFor(_slug: string): string[] {
  void _slug;
  return [];
}
