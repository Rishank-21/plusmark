import { PRODUCT_OFFER_POSTERS } from "@/lib/product-offer-posters";
import { PRODUCT_USAGE_POSTERS } from "@/lib/product-usage-posters";
import type { HeroOverlayMode, HeroSlideConfig } from "@/lib/hero-content";

export type PosterLibraryGroup = "hero" | "offers" | "plates" | "usage";

export interface PosterAssetPreset {
  id: string;
  title: string;
  subtitleNote: string;
  group: PosterLibraryGroup;
  overlayMode: HeroOverlayMode;
  href: string;
  alt: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  ctaLabel: string;
  requiresCoupon?: string;
  images: HeroSlideConfig["images"];
}

export const PLUSMARK_POSTER_LIBRARY: PosterAssetPreset[] = [
  // 1. 6 Primary Brand Hero Posters (Desktop 2880x848, Tablet 1920x800, Mobile 1080x1080)
  {
    id: "hero-whiteboards",
    title: "Whiteboards — Let ideas fly.",
    subtitleNote: "2880×848 · Tablet 1920×800 · Phone 1080×1080",
    group: "hero",
    overlayMode: "image-only",
    href: "/shop/white-boards",
    alt: "A red paper kite above the rooftops of Ahmedabad drawn on a Plusmark whiteboard.",
    eyebrow: "Plusmark Whiteboards",
    headline: "Let ideas fly.",
    subtitle: "High-gloss writing surfaces across all 4 frame grades",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/hero/desktop/whiteboards.webp",
      tablet: "/images/plusmark/posters/hero/tablet/whiteboards.webp",
      mobile: "/images/plusmark/posters/hero/mobile/whiteboards.webp"
    }
  },
  {
    id: "hero-chalkboards",
    title: "Chalkboards — Draw the impossible.",
    subtitleNote: "2880×848 · Tablet 1920×800 · Phone 1080×1080",
    group: "hero",
    overlayMode: "image-only",
    href: "/shop/chalk-boards",
    alt: "A whale swims through a chalk drawing of the solar system on a green chalkboard.",
    eyebrow: "Plusmark Chalkboards",
    headline: "Draw the impossible.",
    subtitle: "Glare-free matte green and black classroom chalkboards",
    ctaLabel: "Shop chalkboards",
    images: {
      desktop: "/images/plusmark/posters/hero/desktop/chalkboards.webp",
      tablet: "/images/plusmark/posters/hero/tablet/chalkboards.webp",
      mobile: "/images/plusmark/posters/hero/mobile/chalkboards.webp"
    }
  },
  {
    id: "hero-notice-boards",
    title: "Notice Boards — Your world, pinned.",
    subtitleNote: "2880×848 · Tablet 1920×800 · Phone 1080×1080",
    group: "hero",
    overlayMode: "image-only",
    href: "/shop/notice-boards",
    alt: "A Jaipur travel collage pinned to a green notice board with a silver frame and red corners.",
    eyebrow: "Plusmark Notice Boards",
    headline: "Your world, pinned.",
    subtitle: "Soft velvet cloth pin-up boards in 6 felt colours",
    ctaLabel: "Shop notice boards",
    images: {
      desktop: "/images/plusmark/posters/hero/desktop/notice-boards.webp",
      tablet: "/images/plusmark/posters/hero/tablet/notice-boards.webp",
      mobile: "/images/plusmark/posters/hero/mobile/notice-boards.webp"
    }
  },
  {
    id: "hero-clipboards",
    title: "Clipboards — Pick your print.",
    subtitleNote: "2880×848 · Tablet 1920×800 · Phone 1080×1080",
    group: "hero",
    overlayMode: "image-only",
    href: "/shop/clipboards",
    alt: "Three printed clipboards featuring a red tree, a cyclist and a child wearing headphones.",
    eyebrow: "Plusmark Clipboards",
    headline: "Pick your print.",
    subtitle: "Laminated MDF clipboards for schools & exam halls",
    ctaLabel: "Shop clipboards",
    images: {
      desktop: "/images/plusmark/posters/hero/desktop/clipboards.webp",
      tablet: "/images/plusmark/posters/hero/tablet/clipboards.webp",
      mobile: "/images/plusmark/posters/hero/mobile/clipboards.webp"
    }
  },
  {
    id: "hero-key-boards",
    title: "Key Boards — A home for every key.",
    subtitleNote: "2880×848 · Tablet 1920×800 · Phone 1080×1080",
    group: "hero",
    overlayMode: "image-only",
    href: "/product/key-hanger-board-15-to-100-keys",
    alt: "A silver 20-hook key cabinet on a red hotel wall, beside a brass reception bell.",
    eyebrow: "Plusmark Key Cabinets",
    headline: "A home for every key.",
    subtitle: "Lockable aluminium key hanger cabinets",
    ctaLabel: "Shop key boards",
    images: {
      desktop: "/images/plusmark/posters/hero/desktop/key-boards.webp",
      tablet: "/images/plusmark/posters/hero/tablet/key-boards.webp",
      mobile: "/images/plusmark/posters/hero/mobile/key-boards.webp"
    }
  },
  {
    id: "hero-homework-tables",
    title: "Homework Tables — Small table. Big ideas.",
    subtitleNote: "2880×848 · Tablet 1920×800 · Phone 1080×1080",
    group: "hero",
    overlayMode: "image-only",
    href: "/product/kids-homework-study-table",
    alt: "A folded paper giraffe and two trees on a tilted homework table with crayons.",
    eyebrow: "Study Essentials",
    headline: "Small table. Big ideas.",
    subtitle: "Portable inclined study desks for children",
    ctaLabel: "Shop homework tables",
    images: {
      desktop: "/images/plusmark/posters/hero/desktop/homework-tables.webp",
      tablet: "/images/plusmark/posters/hero/tablet/homework-tables.webp",
      mobile: "/images/plusmark/posters/hero/mobile/homework-tables.webp"
    }
  },

  // 2. Clean Text-Free Art Plates (for editorial overlays & Mid-Page brand storytelling)
  {
    id: "plate-tiger-clean",
    title: "Clean Art — Sunlit Tiger Whiteboard",
    subtitleNote: "Text-free plate · customizable overlay",
    group: "plates",
    overlayMode: "editorial-bottom",
    href: "/shop/white-boards",
    alt: "Sunlit Plusmark whiteboard illustrated with a leaping Bengal tiger next to tropical leaves",
    eyebrow: "Plusmark Whiteboards",
    headline: "Built for daily clarity.",
    subtitle: "Non-ghosting writing boards across 4 aluminium frame grades",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/plates/tiger-clean-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/plates/tiger-clean-mobile.webp"
    }
  },
  {
    id: "plate-emerald-clean",
    title: "Clean Art — Emerald Fold Sculpture",
    subtitleNote: "Text-free plate · customizable overlay",
    group: "plates",
    overlayMode: "editorial-bottom",
    href: "/collections/metallic-premium",
    alt: "Deep emerald pleated paper sculpture backdrop for Plusmark architectural series",
    eyebrow: "Metallic Premium",
    headline: "Heavy-gauge precision.",
    subtitle: "Architectural aluminium frames manufactured in Ahmedabad",
    ctaLabel: "Explore Metallic Series",
    images: {
      desktop: "/images/plusmark/posters/plates/emerald-clean-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/plates/emerald-clean-mobile.webp"
    }
  },
  {
    id: "plate-garnet-clean",
    title: "Clean Art — Garnet Ribbon Gift Board",
    subtitleNote: "Text-free plate · customizable overlay",
    group: "plates",
    overlayMode: "editorial-bottom",
    href: "/shop/chalk-boards",
    alt: "Plusmark board wrapped in a satin garnet red ribbon against a deep crimson backdrop",
    eyebrow: "Schools & Institutions",
    headline: "Delivered ready to mount.",
    subtitle: "Reinforced corner protection and GST invoice on every order",
    ctaLabel: "Browse all boards",
    images: {
      desktop: "/images/plusmark/posters/plates/garnet-clean-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/plates/garnet-clean-mobile.webp"
    }
  },
  {
    id: "plate-peacock-clean",
    title: "Clean Art — Heritage Ivory Peacocks",
    subtitleNote: "Text-free plate · customizable overlay",
    group: "plates",
    overlayMode: "editorial-bottom",
    href: "/collections/eco-premium",
    alt: "Hand-printed indigo and gold peacocks on textured ivory handmade paper",
    eyebrow: "Made in India",
    headline: "Crafted for spaces.",
    subtitle: "Writing, chalk & notice systems from Eco Regular to Metallic",
    ctaLabel: "Explore Eco Premium",
    images: {
      desktop: "/images/plusmark/posters/plates/peacock-clean-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/plates/peacock-clean-mobile.webp"
    }
  },

  // 3. Responsive 10% Off Offer Banners (Code BOARD10)
  {
    id: "offer-paper-plane",
    title: "10% Off — Paper Plane (Clean)",
    subtitleNote: "BOARD10 · 2880×848 + Tablet + 1080×1080",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "Get 10% off all whiteboards with code BOARD10. Shop whiteboards.",
    eyebrow: "Limited Offer",
    headline: "Whiteboard sale — 10% OFF",
    subtitle: "Use code BOARD10 on eligible whiteboards",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/offers/desktop/paper-plane.webp",
      tablet: "/images/plusmark/posters/offers/tablet/paper-plane.webp",
      mobile: "/images/plusmark/posters/offers/mobile/paper-plane.webp"
    }
  },
  {
    id: "offer-bengal-tiger",
    title: "10% Off — Bengal Tiger (Clean)",
    subtitleNote: "BOARD10 · 2880×848 + Tablet + 1080×1080",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% off all whiteboards — sunlit Bengal tiger artwork with code BOARD10.",
    eyebrow: "Limited Offer",
    headline: "Whiteboard sale — 10% OFF",
    subtitle: "Use code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/offers/desktop/bengal-tiger.webp",
      tablet: "/images/plusmark/posters/offers/tablet/bengal-tiger.webp",
      mobile: "/images/plusmark/posters/offers/mobile/bengal-tiger.webp"
    }
  },
  {
    id: "offer-peacock",
    title: "10% Off — Heritage Peacock (Clean)",
    subtitleNote: "BOARD10 · 2880×848 + Tablet + 1080×1080",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% off all whiteboards — Ahmedabad peacock edition with code BOARD10.",
    eyebrow: "Limited Offer",
    headline: "Whiteboard sale — 10% OFF",
    subtitle: "Use code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/offers/desktop/peacock.webp",
      tablet: "/images/plusmark/posters/offers/tablet/peacock.webp",
      mobile: "/images/plusmark/posters/offers/mobile/peacock.webp"
    }
  },
  {
    id: "offer-emerald",
    title: "10% Off — Emerald & Gold (Clean)",
    subtitleNote: "BOARD10 · 2880×848 + Tablet + 1080×1080",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% off all whiteboards — emerald paper sculpture with code BOARD10.",
    eyebrow: "Limited Offer",
    headline: "Whiteboard sale — 10% OFF",
    subtitle: "Use code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/offers/desktop/emerald.webp",
      tablet: "/images/plusmark/posters/offers/tablet/emerald.webp",
      mobile: "/images/plusmark/posters/offers/mobile/emerald.webp"
    }
  },
  {
    id: "offer-red-ribbon",
    title: "10% Off — Red Ribbon Gift (Clean)",
    subtitleNote: "BOARD10 · 2880×848 + Tablet + 1080×1080",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% off all whiteboards — garnet red gift edition with code BOARD10.",
    eyebrow: "Limited Offer",
    headline: "Whiteboard sale — 10% OFF",
    subtitle: "Use code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/offers/desktop/red-ribbon.webp",
      tablet: "/images/plusmark/posters/offers/tablet/red-ribbon.webp",
      mobile: "/images/plusmark/posters/offers/mobile/red-ribbon.webp"
    }
  },

  // 4. Bold Display Sale Variants (from root PNG originals)
  {
    id: "bold-paper-plane",
    title: "10% Off — Paper Plane (Bold)",
    subtitleNote: "BOARD10 · Bold high-impact discount style",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% OFF on all whiteboards — Discount code BOARD10",
    eyebrow: "Flash Offer",
    headline: "10% OFF Whiteboards",
    subtitle: "Discount code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/bold/paper-plane-bold-desktop.webp",
      tablet: "/images/plusmark/posters/bold/paper-plane-banner-desktop.webp",
      mobile: "/images/plusmark/posters/bold/paper-plane-bold-mobile.webp"
    }
  },
  {
    id: "bold-tiger",
    title: "10% Off — Bengal Tiger (Bold)",
    subtitleNote: "BOARD10 · Bold high-impact discount style",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% OFF on all whiteboards — Playful Tiger banner with code BOARD10",
    eyebrow: "Flash Offer",
    headline: "10% OFF Whiteboards",
    subtitle: "Discount code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/bold/tiger-bold-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/bold/tiger-bold-mobile.webp"
    }
  },
  {
    id: "bold-emerald",
    title: "10% Off — Emerald Gold (Bold)",
    subtitleNote: "BOARD10 · Bold high-impact discount style",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% OFF on all whiteboards — Emerald fan-fold banner with code BOARD10",
    eyebrow: "Flash Offer",
    headline: "10% OFF Whiteboards",
    subtitle: "Discount code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/bold/emerald-bold-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/bold/emerald-bold-mobile.webp"
    }
  },
  {
    id: "bold-red-ribbon",
    title: "10% Off — Crimson Ribbon (Bold)",
    subtitleNote: "BOARD10 · Bold high-impact discount style",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% OFF on all whiteboards — Crimson ribbon banner with code BOARD10",
    eyebrow: "Flash Offer",
    headline: "10% OFF Whiteboards",
    subtitle: "Discount code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/bold/red-ribbon-bold-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/bold/red-ribbon-bold-mobile.webp"
    }
  },
  {
    id: "bold-peacock",
    title: "10% Off — Indigo Peacock (Bold)",
    subtitleNote: "BOARD10 · Bold high-impact discount style",
    group: "offers",
    overlayMode: "image-only",
    requiresCoupon: "BOARD10",
    href: "/shop/white-boards",
    alt: "10% OFF on all whiteboards — Indigo Peacock heritage banner with code BOARD10",
    eyebrow: "Flash Offer",
    headline: "10% OFF Whiteboards",
    subtitle: "Discount code BOARD10",
    ctaLabel: "Shop whiteboards",
    images: {
      desktop: "/images/plusmark/posters/bold/peacock-bold-desktop.webp",
      tablet: null,
      mobile: "/images/plusmark/posters/bold/peacock-bold-mobile.webp"
    }
  },
  ...PRODUCT_OFFER_POSTERS,
  ...PRODUCT_USAGE_POSTERS
];

const BY_ID = new Map(PLUSMARK_POSTER_LIBRARY.map((p) => [p.id, p]));

const CATEGORY_POSTER_MAP: Record<string, string> = {
  "white-boards": "offer-paper-plane",
  "chalk-boards": "hero-chalkboards",
  "notice-boards": "hero-notice-boards",
  clipboards: "hero-clipboards",
  "board-study-essentials": "hero-key-boards",
  "double-sided-boards": "plate-tiger-clean",
  "ceramic-boards": "plate-emerald-clean",
  "acrylic-door-cover-notice-boards": "plate-garnet-clean",
  "specialty-display-boards": "plate-peacock-clean",
  "board-stands": "hero-homework-tables"
};

const COLLECTION_POSTER_MAP: Record<string, string> = {
  "metallic-premium": "plate-emerald-clean",
  "eco-premium": "plate-peacock-clean",
  "deluxe-standard": "plate-garnet-clean",
  "eco-regular": "plate-tiger-clean",
  "magnetic-boards": "offer-bengal-tiger"
};

/** Returns a curated poster banner for `/shop` and `/shop/[category]`. */
export function posterForCategorySlug(slug?: string | null): PosterAssetPreset {
  const id = slug ? CATEGORY_POSTER_MAP[slug] : "offer-peacock";
  return BY_ID.get(id ?? "") ?? PLUSMARK_POSTER_LIBRARY[0];
}

/** Returns a curated editorial poster banner for `/collections/[slug]`. */
export function posterForCollectionSlug(slug: string): PosterAssetPreset | null {
  const id = COLLECTION_POSTER_MAP[slug];
  return id ? BY_ID.get(id) ?? null : null;
}

