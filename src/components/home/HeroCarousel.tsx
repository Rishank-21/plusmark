"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { selectBannerSlides, shuffleSlides } from "@/lib/banner-algorithm";
import { classNames } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  buildDefaultHeroConfig,
  normalizeHeroConfig,
  type HeroSectionConfig
} from "@/lib/hero-content";
import { imageUrl } from "@/lib/media";
import { usePagedCarousel } from "@/lib/usePagedCarousel";
import { useTabResync } from "@/lib/useTabResync";
import { useRecentlyViewed } from "@/state/recently-viewed";

const DESKTOP_ASPECT_CLASSES: Record<HeroSectionConfig["aspectDesktop"], string> = {
  "2880/848": "lg:aspect-[2880/848]",
  "21/8": "lg:aspect-[21/8]",
  "16/7": "lg:aspect-[16/7]",
  "16/9": "lg:aspect-[16/9]"
};

const TABLET_DESKTOP_ASPECT_CLASSES: Record<HeroSectionConfig["aspectDesktop"], string> = {
  "2880/848": "sm:aspect-[2880/848]",
  "21/8": "sm:aspect-[21/8]",
  "16/7": "sm:aspect-[16/7]",
  "16/9": "sm:aspect-[16/9]"
};

const MOBILE_ASPECT_CLASSES: Record<HeroSectionConfig["aspectMobile"], string> = {
  "4/5": "aspect-[4/5]",
  "1/1": "aspect-square",
  "16/9": "aspect-video"
};

function slideSrc(asset: string, width: number, height?: number): string {
  return imageUrl(asset, {
    fit: "fill",
    gravity: "auto",
    width,
    ...(height ? { height } : {})
  });
}

export function HeroCarousel({ initialConfig = null }: { initialConfig?: HeroSectionConfig | null }) {
  const [config, setConfig] = useState<HeroSectionConfig>(() => initialConfig ?? buildDefaultHeroConfig());
  const [mounted, setMounted] = useState(false);
  const [baseOrderIds, setBaseOrderIds] = useState<string[] | null>(null);
  const lastPersonalizedKeyRef = useRef("");
  const recentlyViewed = useRecentlyViewed();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (initialConfig) setConfig(initialConfig);
  }, [initialConfig]);

  useTabResync((isAlive) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    void supabase
      .from("site_content")
      .select("value")
      .eq("key", "hero_config")
      .maybeSingle()
      .then(({ data, error }) => {
        if (!isAlive() || error || !data?.value) return;
        setConfig(normalizeHeroConfig(data.value));
      });
  });

  const baseSlides = useMemo(() => {
    const filtered = config.slides.filter((s) => s.active);
    return filtered.length > 0 ? filtered : buildDefaultHeroConfig().slides;
  }, [config]);

  // Shuffle default banners once per visit on the client (keeps SSR markup deterministic with zero hydration mismatch).
  useEffect(() => {
    if (!mounted) return;
    setBaseOrderIds((prev) => {
      if (prev && prev.length === baseSlides.length && baseSlides.every((s) => prev.includes(s.id))) {
        return prev;
      }
      return shuffleSlides(baseSlides).map((s) => s.id);
    });
  }, [mounted, baseSlides]);

  const activeSlides = useMemo(() => {
    if (!mounted || !baseOrderIds) return baseSlides;
    return selectBannerSlides({
      baseSlides,
      viewedProducts: recentlyViewed.hydrated ? recentlyViewed.recentlyViewedProducts : [],
      recommendedProducts: recentlyViewed.hydrated ? recentlyViewed.recommendedProducts : [],
      slot: "hero",
      maxPersonalized: 3,
      baseOrderIds
    });
  }, [
    mounted,
    baseOrderIds,
    baseSlides,
    recentlyViewed.hydrated,
    recentlyViewed.recentlyViewedProducts,
    recentlyViewed.recommendedProducts
  ]);

  const usesProductPosterArt = config.aspectDesktop === "2880/848" &&
    activeSlides.some((s) => (s.images.desktop.includes("/posters/product-usage/") || s.images.desktop.includes("/posters/product-offers/")));

  // Pre-decode active banner URLs after mount so offscreen incoming slides never stutter when entering.
  useEffect(() => {
    if (typeof window === "undefined" || activeSlides.length <= 1) return;
    const width = window.innerWidth < 640 ? 1080 : window.innerWidth < 1024 ? 1280 : 1920;
    for (const slide of activeSlides) {
      const asset =
        window.innerWidth < 640
          ? slide.images.mobile || slide.images.desktop
          : window.innerWidth < 1024
            ? slide.images.tablet || slide.images.desktop
            : slide.images.desktop;
      const img = new window.Image();
      img.decoding = "sync";
      img.src = slideSrc(asset, width);
      if (typeof img.decode === "function") {
        void img.decode().catch(() => { });
      }
    }
  }, [activeSlides]);

  const {
    trackRef,
    trackIndex,
    activeLogicalIndex,
    hasMultiple,
    goTo,
    trackStyle,
    handleTrackTransitionEnd,
    containerInteractionProps
  } = usePagedCarousel({
    pageCount: activeSlides.length,
    autoPlayMs: config.autoPlaySeconds > 0 ? config.autoPlaySeconds * 1000 : 4000,
    transitionMs: 1150,
    easing: "cubic-bezier(0.45, 0.05, 0.25, 1)",
    pauseOnHover: false
  });

  // When personalized slides first become available, jump smoothly to index 0 so the shopper sees their top match first.
  useEffect(() => {
    if (!mounted || !recentlyViewed.hydrated) return;
    const algIds = activeSlides.filter((s) => s.id.startsWith("alg-")).map((s) => s.id).join("|");
    if (algIds && algIds !== lastPersonalizedKeyRef.current) {
      lastPersonalizedKeyRef.current = algIds;
      goTo(0);
    }
  }, [mounted, recentlyViewed.hydrated, activeSlides, goTo]);

  // Append cloned first slide so wrapping from last -> first continues gliding left seamlessly.
  const loopSlides = hasMultiple ? [...activeSlides, activeSlides[0]] : activeSlides;
  const current = activeSlides[activeLogicalIndex];
  const preserveTabletRatio = activeSlides.every((s) => !s.images.tablet && s.overlayMode === "image-only");

  return (
    <section
      aria-label="Featured storefront banner"
      aria-roledescription="carousel"
      className="relative w-full select-none touch-pan-y overflow-hidden bg-subtle"
      {...containerInteractionProps}
    >
      <div
        className={classNames(
          usesProductPosterArt
            ? "relative w-full overflow-hidden sm:max-h-[24rem]"
            : "relative w-full overflow-hidden sm:max-h-[24rem] lg:max-h-[32rem]",
          config.aspectMobile === "1/1" ? "max-h-[28rem]" : "max-h-[24.5rem]",
          MOBILE_ASPECT_CLASSES[config.aspectMobile],
          preserveTabletRatio ? TABLET_DESKTOP_ASPECT_CLASSES[config.aspectDesktop] : "sm:aspect-[12/5]",
          DESKTOP_ASPECT_CLASSES[config.aspectDesktop]
        )}
      >
        {current.overlayMode === "image-only" && (
          <h1 className="sr-only">{current.headline || current.alt || "Plusmark Writing & Display Boards"}</h1>
        )}

        <div
          ref={trackRef}
          onTransitionEnd={handleTrackTransitionEnd}
          className="pm-carousel-track flex size-full"
          style={trackStyle}
        >
          {loopSlides.map((slide, idx) => {
            const isClone = hasMultiple && idx === activeSlides.length;
            const isActive = idx === trackIndex;
            const desktopUrl = slideSrc(slide.images.desktop, 1920);
            const tabletUrl = slideSrc(slide.images.tablet || slide.images.desktop, 1280);
            const mobileUrl = slideSrc(slide.images.mobile || slide.images.desktop, 1080);

            const pictureNode = (
              <picture className="block size-full">
                <source media="(max-width: 639px)" srcSet={mobileUrl} />
                <source media="(max-width: 1023px)" srcSet={tabletUrl} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={desktopUrl}
                  alt={isClone ? "" : slide.alt}
                  loading="eager"
                  decoding="sync"
                  draggable={false}
                  className={classNames(
                    "size-full object-cover",
                    slide.overlayMode === "image-only" ? "object-center" : "object-[50%_85%] sm:object-center"
                  )}
                  fetchPriority={idx <= 1 ? "high" : "auto"}
                />
              </picture>
            );

            return (
              <div
                key={`${slide.id}-${idx}`}
                aria-hidden={!isActive || isClone}
                className="relative size-full w-full shrink-0"
              >
                {slide.href ? (
                  <Link
                    href={slide.href}
                    prefetch={false}
                    draggable={false}
                    tabIndex={isActive && !isClone ? undefined : -1}
                    className="block size-full"
                    aria-label={slide.headline || slide.alt}
                  >
                    {pictureNode}
                  </Link>
                ) : (
                  <div className="block size-full" role="img" aria-label={slide.headline || slide.alt}>
                    {pictureNode}
                  </div>
                )}

                {slide.overlayMode === "editorial-bottom" && (slide.headline || slide.ctaLabel) && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent pb-8 pt-20 sm:pb-10 sm:pt-28">
                    <div className="pm-shell flex flex-col items-start gap-2.5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
                      <div className="max-w-xl text-white">
                        {slide.eyebrow && (
                          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-white/80">
                            {slide.eyebrow}
                          </p>
                        )}
                        {slide.headline && (
                          <h2 className="mt-1 font-display text-[1.75rem] font-extrabold leading-[1.1] tracking-[-0.02em] text-white sm:text-[2.375rem] lg:text-[2.75rem]">
                            {slide.headline}
                          </h2>
                        )}
                        {slide.subtitle && (
                          <p className="mt-1.5 text-caption leading-relaxed text-white/85 sm:text-body-sm">
                            {slide.subtitle}
                          </p>
                        )}
                      </div>

                      {slide.ctaLabel && slide.href && (
                        <Link
                          href={slide.href}
                          prefetch={false}
                          tabIndex={isActive && !isClone ? undefined : -1}
                          className="pointer-events-auto inline-flex h-11 shrink-0 items-center gap-2 rounded-md bg-white px-5 text-body-sm font-semibold text-[#141413] transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                          {slide.ctaLabel}
                          <ArrowRight className="size-4" aria-hidden />
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
