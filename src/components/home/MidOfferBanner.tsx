"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { selectBannerSlides, shuffleSlides } from "@/lib/banner-algorithm";
import { classNames } from "@/lib/format";
import {
  buildDefaultMidBannerConfig,
  normalizeMidBannerConfig,
  type HeroSlideConfig,
  type MidBannerConfig,
  type MidBannerDesktopAspect,
  type MidBannerMobileAspect
} from "@/lib/hero-content";
import { imageUrl } from "@/lib/media";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { usePagedCarousel } from "@/lib/usePagedCarousel";
import { useTabResync } from "@/lib/useTabResync";
import { useRecentlyViewed } from "@/state/recently-viewed";

const DESKTOP_ASPECT_CLASSES: Record<MidBannerDesktopAspect, string> = {
  "2880/848": "lg:aspect-[2880/848]",
  "3/1": "sm:aspect-[3/1]",
  "21/9": "sm:aspect-[21/9]",
  "21/8": "sm:aspect-[21/8]",
  "16/7": "sm:aspect-[16/7]",
  "16/6": "sm:aspect-[16/6]"
};

const MOBILE_ASPECT_CLASSES: Record<MidBannerMobileAspect, string> = {
  "3/4": "aspect-[3/4]",
  "4/5": "aspect-[4/5]",
  "4/3": "aspect-[4/3]",
  "1/1": "aspect-square"
};

export function MidOfferBanner({ initialConfig = null }: { initialConfig?: MidBannerConfig | null }) {
  const [config, setConfig] = useState<MidBannerConfig>(() => initialConfig ?? buildDefaultMidBannerConfig());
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
      .eq("key", "mid_banner_config")
      .maybeSingle()
      .then(({ data, error }) => {
        if (!isAlive() || error || !data?.value) return;
        setConfig(normalizeMidBannerConfig(data.value));
      });
  });

  const baseSlides: HeroSlideConfig[] = useMemo(
    () => config.slides.filter((s) => s.active),
    [config]
  );

  // Shuffle default editorial banners once per visit on the client (zero SSR hydration mismatch).
  useEffect(() => {
    if (!mounted) return;
    setBaseOrderIds((prev) => {
      if (prev && prev.length === baseSlides.length && baseSlides.every((s) => prev.includes(s.id))) {
        return prev;
      }
      return shuffleSlides(baseSlides).map((s) => s.id);
    });
  }, [mounted, baseSlides]);

  const slides: HeroSlideConfig[] = useMemo(() => {
    if (!mounted || !baseOrderIds) return baseSlides;
    return selectBannerSlides({
      baseSlides,
      viewedProducts: recentlyViewed.hydrated ? recentlyViewed.recentlyViewedProducts : [],
      recommendedProducts: recentlyViewed.hydrated ? recentlyViewed.recommendedProducts : [],
      slot: "mid",
      maxPersonalized: 4,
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
    pageCount: slides.length,
    autoPlayMs: config.autoPlaySeconds > 0 ? config.autoPlaySeconds * 1000 : 4000,
    transitionMs: 1150,
    easing: "cubic-bezier(0.45, 0.05, 0.25, 1)",
    pauseOnHover: false
  });

  useEffect(() => {
    if (!mounted || !recentlyViewed.hydrated) return;
    const algIds = slides.filter((s) => s.id.startsWith("alg-")).map((s) => s.id).join("|");
    if (algIds && algIds !== lastPersonalizedKeyRef.current) {
      lastPersonalizedKeyRef.current = algIds;
      goTo(0);
    }
  }, [mounted, recentlyViewed.hydrated, slides, goTo]);

  if (slides.length === 0) return null;

  const loopSlides = hasMultiple ? [...slides, slides[0]] : slides;
  const current = slides[activeLogicalIndex] ?? slides[0];
  const hasTabletMedia = slides.some((s) => Boolean(s.images.tablet));
  const usesProductPosterArt = (config.aspectDesktop === "2880/848" || config.aspectDesktop === "3/1") &&
    slides.some((s) => (s.images.desktop.includes("/posters/product-usage/") || s.images.desktop.includes("/posters/product-offers/")));

  return (
    <section
      aria-label={current.alt || "Artistic editorial banner"}
      aria-roledescription="carousel"
      className="relative w-full select-none touch-pan-y overflow-hidden bg-page py-4 sm:py-6 lg:py-8"
      {...containerInteractionProps}
    >
      <div
        className={classNames(
          usesProductPosterArt
            ? "relative w-full overflow-hidden bg-subtle"
            : "relative w-full overflow-hidden bg-subtle lg:max-h-[38rem]",
          MOBILE_ASPECT_CLASSES[config.aspectMobile],
          hasTabletMedia ? "sm:aspect-[12/5]" : undefined,
          DESKTOP_ASPECT_CLASSES[config.aspectDesktop]
        )}
      >
        <div
          ref={trackRef}
          onTransitionEnd={handleTrackTransitionEnd}
          className="pm-carousel-track flex size-full"
          style={trackStyle}
        >
          {loopSlides.map((slide, idx) => {
            const isClone = hasMultiple && idx === slides.length;
            const isActive = idx === trackIndex;
            const desktopUrl = imageUrl(slide.images.desktop, { fit: "fill", gravity: "auto", width: 1920 });
            const tabletUrl = imageUrl(slide.images.tablet || slide.images.desktop, { fit: "fill", gravity: "auto", width: 1280 });
            const mobileUrl = imageUrl(slide.images.mobile || slide.images.desktop, { fit: "fill", gravity: "auto", width: 1080 });

            const mediaPicture = (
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
                  className="size-full object-cover object-center"
                />
              </picture>
            );

            const editorialOverlay =
              slide.overlayMode === "editorial-bottom" && (slide.headline || slide.ctaLabel) ? (
                <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/40 to-transparent pb-8 pt-20 sm:bg-gradient-to-tr sm:from-black/70 sm:via-black/25 sm:pb-12 lg:pb-14">
                  <div className="pm-shell w-full">
                    <div className="max-w-lg text-white">
                      {slide.eyebrow && (
                        <p className="mb-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-white/80">
                          {slide.eyebrow}
                        </p>
                      )}
                      {slide.headline && (
                        <h2 className="font-serif text-[2rem] font-normal leading-[1.08] tracking-[-0.01em] text-white sm:text-[2.5rem] lg:text-[2.75rem]">
                          {slide.headline}
                        </h2>
                      )}
                      {slide.subtitle && (
                        <p className="mt-1.5 font-serif text-[1rem] leading-snug text-white/95 sm:text-[1.125rem]">
                          {slide.subtitle}
                        </p>
                      )}
                      {slide.ctaLabel && (
                        <span className="mt-5 inline-flex min-h-11 min-w-[10.5rem] items-center justify-center rounded-none bg-white px-7 py-2.5 text-caption font-semibold tracking-[0.01em] text-[#141413] transition-colors group-hover:bg-white/90">
                          {slide.ctaLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : null;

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
                    className="group relative block size-full"
                    aria-label={slide.headline || slide.alt}
                  >
                    {mediaPicture}
                    {editorialOverlay}
                  </Link>
                ) : (
                  <div className="relative block size-full" role="img" aria-label={slide.headline || slide.alt}>
                    {mediaPicture}
                    {editorialOverlay}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {slides.length > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex justify-center sm:bottom-3">
            <div className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-black/25 px-1.5 py-0.5 backdrop-blur-[2px]">
              {slides.map((slide, i) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Show editorial banner ${i + 1}`}
                  aria-current={i === activeLogicalIndex ? "true" : undefined}
                  className="flex h-4 items-center justify-center rounded-full px-0.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
                >
                  <span
                    className={classNames(
                      "block h-1 rounded-full transition-all",
                      i === activeLogicalIndex ? "w-3.5 bg-white" : "w-1 bg-white/55 hover:bg-white/85"
                    )}
                    aria-hidden
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
