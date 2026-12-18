import { makeNavId, sanitizeNavHref } from "@/lib/header-nav";

export type HeroRatioKey = "desktop" | "tablet" | "mobile";
export type HeroOverlayMode = "image-only" | "editorial-bottom";

export interface HeroSlideConfig {
  id: string;
  active: boolean;
  /** Target path or URL when clicking the banner or CTA. */
  href: string;
  alt: string;
  overlayMode: HeroOverlayMode;
  eyebrow: string;
  headline: string;
  subtitle: string;
  ctaLabel: string;
  /** Multi-ratio image assets (Cloudinary publicId, `/images/...` path, or URL). */
  images: {
    desktop: string;
    tablet: string | null;
    mobile: string | null;
  };
}

export interface HeroSectionConfig {
  version: 1;
  autoPlaySeconds: number;
  aspectDesktop: "2880/848" | "21/8" | "16/7" | "16/9";
  aspectMobile: "1/1" | "4/5" | "16/9";
  slides: HeroSlideConfig[];
}

export interface HeroResolutionPreset {
  id: string;
  ratioSlot: HeroRatioKey;
  label: string;
  width: number;
  height: number;
  openAiSize: "1536x1024" | "1024x1024" | "1024x1536";
  geminiAspect: "16:9" | "4:3" | "3:4" | "1:1";
}

export const HERO_RESOLUTION_PRESETS: HeroResolutionPreset[] = [
  {
    id: "desktop-wide",
    ratioSlot: "desktop",
    label: "Desktop Wide Banner (1600×700 · 16:7)",
    width: 1600,
    height: 700,
    openAiSize: "1536x1024",
    geminiAspect: "16:9"
  },
  {
    id: "desktop-16x9",
    ratioSlot: "desktop",
    label: "Desktop 16:9 Full HD (1920×1080)",
    width: 1920,
    height: 1080,
    openAiSize: "1536x1024",
    geminiAspect: "16:9"
  },
  {
    id: "tablet-4x3",
    ratioSlot: "tablet",
    label: "Tablet Landscape (1200×900 · 4:3)",
    width: 1200,
    height: 900,
    openAiSize: "1536x1024",
    geminiAspect: "4:3"
  },
  {
    id: "mobile-4x5",
    ratioSlot: "mobile",
    label: "Mobile Portrait (1080×1350 · 4:5)",
    width: 1080,
    height: 1350,
    openAiSize: "1024x1536",
    geminiAspect: "3:4"
  },
  {
    id: "mobile-square",
    ratioSlot: "mobile",
    label: "Mobile Square (1080×1080 · 1:1)",
    width: 1080,
    height: 1080,
    openAiSize: "1024x1024",
    geminiAspect: "1:1"
  }
];

export const HERO_PROMPT_TEMPLATES = [
  {
    label: "Architectural Conference Room Whiteboard",
    prompt:
      "Minimalist modern sunlit architectural boardroom with a large brushed anodized aluminium magnetic porcelain white board mounted cleanly on a warm off-white plaster wall, solid oak table foreground, soft crisp daylight shadows, editorial architectural interior photography, no text, no logos."
  },
  {
    label: "Modern Studio Green Chalkboard",
    prompt:
      "Serene architectural classroom and design studio in warm morning light, featuring a wide glare-free dark matte green ceramic chalkboard in a heavy anodized aluminium frame on a clean textured off-white wall, oak furniture, realistic studio photography, no text."
  },
  {
    label: "Office Corridor Lockable Notice Board",
    prompt:
      "Modern school and university hallway with a clean glass-front anodized aluminium pin-up cork and fabric notice board cabinet mounted neatly on an architectural concrete and timber wall, natural daylight, commercial interior photography, no text."
  }
] as const;

export function buildDefaultHeroConfig(): HeroSectionConfig {
  return {
    version: 1,
    autoPlaySeconds: 4,
    aspectDesktop: "2880/848",
    aspectMobile: "1/1",
    slides: [
      {
        id: "whiteboards-let-ideas-fly",
        active: true,
        href: "/shop/white-boards",
        alt: "A red paper kite above the rooftops of Ahmedabad drawn on a Plusmark whiteboard.",
        overlayMode: "image-only",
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
        id: "chalkboards-draw-impossible",
        active: true,
        href: "/shop/chalk-boards",
        alt: "A whale swims through a chalk drawing of the solar system on a green chalkboard.",
        overlayMode: "image-only",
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
        id: "notice-boards-your-world-pinned",
        active: true,
        href: "/shop/notice-boards",
        alt: "A Jaipur travel collage pinned to a green notice board with a silver frame and red corners.",
        overlayMode: "image-only",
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
        id: "clipboards-pick-your-print",
        active: true,
        href: "/shop/clipboards",
        alt: "Three printed clipboards featuring a red tree, a cyclist and a child wearing headphones.",
        overlayMode: "image-only",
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
        id: "key-boards-home-for-every-key",
        active: true,
        href: "/product/key-hanger-board-15-to-100-keys",
        alt: "A silver 20-hook key cabinet on a red hotel wall, beside a brass reception bell.",
        overlayMode: "image-only",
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
        id: "homework-tables-small-table-big-ideas",
        active: true,
        href: "/product/kids-homework-study-table",
        alt: "A folded paper giraffe and two trees on a tilted homework table with crayons.",
        overlayMode: "image-only",
        eyebrow: "Study Essentials",
        headline: "Small table. Big ideas.",
        subtitle: "Portable inclined study desks for children",
        ctaLabel: "Shop homework tables",
        images: {
          desktop: "/images/plusmark/posters/hero/desktop/homework-tables.webp",
          tablet: "/images/plusmark/posters/hero/tablet/homework-tables.webp",
          mobile: "/images/plusmark/posters/hero/mobile/homework-tables.webp"
        }
      }
    ]
  };
}

function normalizeSlide(raw: unknown, index: number): HeroSlideConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const imgs = (r.images && typeof r.images === "object" ? r.images : {}) as Record<string, unknown>;
  const desktop = typeof imgs.desktop === "string" ? imgs.desktop.trim() : "";
  if (!desktop) return null;

  const tablet = typeof imgs.tablet === "string" && imgs.tablet.trim() ? imgs.tablet.trim() : null;
  const mobile = typeof imgs.mobile === "string" && imgs.mobile.trim() ? imgs.mobile.trim() : null;
  const headline = typeof r.headline === "string" ? r.headline.trim() : "";
  const idSeed = typeof r.id === "string" && r.id.trim() ? r.id.trim() : headline || `slide-${index + 1}`;
  const rawHref = typeof r.href === "string" ? r.href.trim() : "";

  return {
    id: makeNavId(idSeed),
    active: r.active !== false,
    href: rawHref ? sanitizeNavHref(rawHref, "") : "",
    alt: typeof r.alt === "string" && r.alt.trim() ? r.alt.trim() : headline || "Plusmark writing boards",
    overlayMode: r.overlayMode === "image-only" ? "image-only" : "editorial-bottom",
    eyebrow: typeof r.eyebrow === "string" ? r.eyebrow.trim() : "",
    headline,
    subtitle: typeof r.subtitle === "string" ? r.subtitle.trim() : "",
    ctaLabel: typeof r.ctaLabel === "string" ? r.ctaLabel.trim() : "",
    images: { desktop, tablet, mobile }
  };
}

export function normalizeHeroConfig(raw: unknown): HeroSectionConfig {
  const def = buildDefaultHeroConfig();
  if (!raw || typeof raw !== "object") return def;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.slides)) return def;

  const slides = r.slides
    .map((entry, idx) => normalizeSlide(entry, idx))
    .filter((x): x is HeroSlideConfig => Boolean(x));

  const aspectDesktop =
    r.aspectDesktop === "2880/848" ||
      r.aspectDesktop === "21/8" ||
      r.aspectDesktop === "16/9" ||
      r.aspectDesktop === "16/7"
      ? r.aspectDesktop
      : def.aspectDesktop;

  const aspectMobile =
    r.aspectMobile === "1/1" || r.aspectMobile === "16/9" || r.aspectMobile === "4/5"
      ? r.aspectMobile
      : def.aspectMobile;

  const secs = Number(r.autoPlaySeconds);
  const autoPlaySeconds = Number.isFinite(secs) && secs >= 0 && secs <= 30 ? Math.round(secs) : def.autoPlaySeconds;

  return {
    version: 1,
    autoPlaySeconds,
    aspectDesktop,
    aspectMobile,
    slides: slides.length > 0 ? slides : def.slides
  };
}

export type MidBannerDesktopAspect = "2880/848" | "3/1" | "21/9" | "21/8" | "16/7" | "16/6";
export type MidBannerMobileAspect = "1/1" | "3/4" | "4/5" | "4/3";

export interface MidBannerConfig {
  version: 1;
  autoPlaySeconds: number;
  aspectDesktop: MidBannerDesktopAspect;
  aspectMobile: MidBannerMobileAspect;
  slides: HeroSlideConfig[];
}

export const MID_BANNER_PRESETS: HeroResolutionPreset[] = [
  {
    id: "mid-desktop-wide",
    ratioSlot: "desktop",
    label: "Editorial Wide Web (1920×820 · 21:9)",
    width: 1920,
    height: 820,
    openAiSize: "1536x1024",
    geminiAspect: "16:9"
  },
  {
    id: "mid-tablet-wide",
    ratioSlot: "tablet",
    label: "Editorial Tablet (1200×640 · 16:9)",
    width: 1200,
    height: 640,
    openAiSize: "1536x1024",
    geminiAspect: "16:9"
  },
  {
    id: "mid-mobile-portrait",
    ratioSlot: "mobile",
    label: "Editorial Mobile Portrait (1080×1440 · 3:4)",
    width: 1080,
    height: 1440,
    openAiSize: "1024x1536",
    geminiAspect: "3:4"
  }
];

export function buildDefaultMidBannerConfig(): MidBannerConfig {
  return {
    version: 1,
    autoPlaySeconds: 5,
    aspectDesktop: "3/1",
    aspectMobile: "1/1",
    slides: [
      {
        id: "tiger-clean-editorial",
        active: true,
        href: "/shop/white-boards",
        alt: "Sunlit Plusmark whiteboard illustrated with a leaping Bengal tiger next to tropical leaves",
        overlayMode: "editorial-bottom",
        eyebrow: "Plusmark Whiteboards",
        headline: "Built for daily clarity.",
        subtitle: "Non-ghosting writing boards across 4 frame grades",
        ctaLabel: "Shop whiteboards",
        images: {
          desktop: "/images/plusmark/posters/plates/tiger-clean-desktop.webp",
          tablet: null,
          mobile: "/images/plusmark/posters/plates/tiger-clean-mobile.webp"
        }
      },
      {
        id: "offer-paper-plane",
        active: true,
        href: "/shop/white-boards",
        alt: "Get 10% off all whiteboards with code BOARD10. Shop whiteboards.",
        overlayMode: "image-only",
        eyebrow: "Limited Offer",
        headline: "Whiteboard sale — 10% OFF",
        subtitle: "Use code BOARD10",
        ctaLabel: "Shop whiteboards",
        images: {
          desktop: "/images/plusmark/posters/offers/desktop/paper-plane.webp",
          tablet: "/images/plusmark/posters/offers/tablet/paper-plane.webp",
          mobile: "/images/plusmark/posters/offers/mobile/paper-plane.webp"
        }
      },
      {
        id: "peacock-clean-editorial",
        active: true,
        href: "/collections/eco-premium",
        alt: "Hand-printed indigo and gold peacocks on textured ivory handmade paper",
        overlayMode: "editorial-bottom",
        eyebrow: "Made in Ahmedabad",
        headline: "Crafted for spaces.",
        subtitle: "Writing, chalk & notice boards across 4 frame series",
        ctaLabel: "Explore Eco Premium",
        images: {
          desktop: "/images/plusmark/posters/plates/peacock-clean-desktop.webp",
          tablet: null,
          mobile: "/images/plusmark/posters/plates/peacock-clean-mobile.webp"
        }
      },
      {
        id: "offer-emerald",
        active: true,
        href: "/shop/white-boards",
        alt: "10% off all whiteboards — Emerald paper sculpture edition with code BOARD10.",
        overlayMode: "image-only",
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
        id: "garnet-clean-editorial",
        active: true,
        href: "/shop/chalk-boards",
        alt: "Plusmark board wrapped in a satin garnet red ribbon against a deep crimson backdrop",
        overlayMode: "editorial-bottom",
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
        id: "emerald-clean-editorial",
        active: false,
        href: "/collections/metallic-premium",
        alt: "Deep emerald pleated paper sculpture backdrop for Plusmark architectural series",
        overlayMode: "editorial-bottom",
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
        id: "offer-bengal-tiger",
        active: false,
        href: "/shop/white-boards",
        alt: "10% off all whiteboards — Bengal Tiger artwork with code BOARD10.",
        overlayMode: "image-only",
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
        active: false,
        href: "/shop/white-boards",
        alt: "10% off all whiteboards — Ahmedabad Peacock heritage edition with code BOARD10.",
        overlayMode: "image-only",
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
        id: "offer-red-ribbon",
        active: false,
        href: "/shop/white-boards",
        alt: "10% off all whiteboards — Garnet Red gift edition with code BOARD10.",
        overlayMode: "image-only",
        eyebrow: "Limited Offer",
        headline: "Whiteboard sale — 10% OFF",
        subtitle: "Use code BOARD10",
        ctaLabel: "Shop whiteboards",
        images: {
          desktop: "/images/plusmark/posters/offers/desktop/red-ribbon.webp",
          tablet: "/images/plusmark/posters/offers/tablet/red-ribbon.webp",
          mobile: "/images/plusmark/posters/offers/mobile/red-ribbon.webp"
        }
      }
    ]
  };
}

export function normalizeMidBannerConfig(raw: unknown): MidBannerConfig {
  const def = buildDefaultMidBannerConfig();
  if (!raw || typeof raw !== "object") return def;
  const r = raw as Record<string, unknown>;

  const rawSlides = Array.isArray(r.slides)
    ? r.slides
    : r.images && typeof r.images === "object"
      ? [r]
      : [];

  const slides = rawSlides
    .map((entry, idx) => normalizeSlide(entry, idx))
    .filter((x): x is HeroSlideConfig => Boolean(x));

  const aspectDesktop: MidBannerDesktopAspect =
    r.aspectDesktop === "2880/848" ||
      r.aspectDesktop === "3/1" ||
      r.aspectDesktop === "21/8" ||
      r.aspectDesktop === "16/7" ||
      r.aspectDesktop === "16/6" ||
      r.aspectDesktop === "21/9"
      ? r.aspectDesktop
      : def.aspectDesktop;

  const aspectMobile: MidBannerMobileAspect =
    r.aspectMobile === "4/5" || r.aspectMobile === "4/3" || r.aspectMobile === "1/1" || r.aspectMobile === "3/4"
      ? r.aspectMobile
      : def.aspectMobile;

  const secs = Number(r.autoPlaySeconds);
  const autoPlaySeconds = Number.isFinite(secs) && secs >= 0 && secs <= 30 ? Math.round(secs) : def.autoPlaySeconds;

  return {
    version: 1,
    autoPlaySeconds,
    aspectDesktop,
    aspectMobile,
    slides: slides.length > 0 ? slides : def.slides
  };
}
