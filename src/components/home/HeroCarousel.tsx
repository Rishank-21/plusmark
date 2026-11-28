"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { classNames } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  buildDefaultHeroConfig,
  normalizeHeroConfig,
  type HeroSectionConfig,
  type HeroSlideConfig
} from "@/lib/hero-content";
import { imageUrl } from "@/lib/media";

const DESKTOP_ASPECT_CLASSES: Record<HeroSectionConfig["aspectDesktop"], string> = {
  "21/8": "lg:aspect-[21/8]",
  "16/7": "lg:aspect-[16/7]",
  "16/9": "lg:aspect-[16/9]"
};

const TABLET_DESKTOP_ASPECT_CLASSES: Record<HeroSectionConfig["aspectDesktop"], string> = {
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
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (initialConfig) setConfig(initialConfig);
  }, [initialConfig]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let alive = true;
    void supabase
      .from("site_content")
      .select("value")
      .eq("key", "hero_config")
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive || error || !data?.value) return;
        setConfig(normalizeHeroConfig(data.value));
      });
    return () => {
      alive = false;
    };
  }, []);

  const slides: HeroSlideConfig[] = config.slides.filter((s) => s.active);
  const activeSlides = slides.length > 0 ? slides : buildDefaultHeroConfig().slides;
  const safeIndex = index % activeSlides.length;
  const current = activeSlides[safeIndex];

  useEffect(() => {
    if (paused || activeSlides.length <= 1 || config.autoPlaySeconds <= 0) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setIndex((cur) => (cur + 1) % activeSlides.length);
    }, config.autoPlaySeconds * 1000);
    return () => window.clearInterval(timer);
  }, [paused, activeSlides.length, config.autoPlaySeconds]);

  const step = (delta: -1 | 1) => {
    setIndex((cur) => (cur + delta + activeSlides.length) % activeSlides.length);
  };

  const desktopUrl = slideSrc(current.images.desktop, 1920);
  const tabletUrl = slideSrc(current.images.tablet || current.images.desktop, 1280);
  const mobileUrl = slideSrc(current.images.mobile || current.images.desktop, 1080);

  // Preserve full edge-to-edge typography when a designed banner has no separate tablet crop.
  const preserveTabletRatio = !current.images.tablet && current.overlayMode === "image-only";

  const pictureNode = (
    <picture className="block size-full">
      <source media="(max-width: 639px)" srcSet={mobileUrl} />
      <source media="(max-width: 1023px)" srcSet={tabletUrl} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={desktopUrl}
        alt={current.alt}
        className="size-full object-cover object-center"
        fetchPriority="high"
      />
    </picture>
  );

  return (
    <section
      aria-label="Featured storefront banner"
      className="relative w-full overflow-hidden border-b border-line bg-subtle"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartX.current;
        touchStartX.current = null;
        if (startX === null || activeSlides.length <= 1) return;
        const deltaX = (e.changedTouches[0]?.clientX ?? startX) - startX;
        if (Math.abs(deltaX) >= 40) step(deltaX < 0 ? 1 : -1);
      }}
    >
      <div
        className={classNames(
          "relative w-full lg:max-h-[42rem]",
          MOBILE_ASPECT_CLASSES[config.aspectMobile],
          preserveTabletRatio ? TABLET_DESKTOP_ASPECT_CLASSES[config.aspectDesktop] : "sm:aspect-[16/10]",
          DESKTOP_ASPECT_CLASSES[config.aspectDesktop]
        )}
      >
        {current.href ? (
          <Link href={current.href} className="block size-full" aria-label={current.headline || current.alt}>
            {pictureNode}
          </Link>
        ) : (
          <div className="block size-full" role="img" aria-label={current.headline || current.alt}>
            {pictureNode}
          </div>
        )}

        {current.overlayMode === "image-only" && (
          <h1 className="sr-only">{current.headline || current.alt || "Plusmark Writing & Display Boards"}</h1>
        )}

        {current.overlayMode === "editorial-bottom" && (current.headline || current.ctaLabel) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent pb-8 pt-20 sm:pb-10 sm:pt-28">
            <div className="pm-shell flex flex-col items-start gap-2.5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
              <div className="max-w-xl text-white">
                {current.eyebrow && (
                  <p className="text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-white/80">
                    {current.eyebrow}
                  </p>
                )}
                {current.headline && (
                  <h1 className="mt-1 font-display text-[1.75rem] font-extrabold leading-[1.1] tracking-[-0.02em] text-white sm:text-[2.375rem] lg:text-[2.75rem]">
                    {current.headline}
                  </h1>
                )}
                {current.subtitle && (
                  <p className="mt-1.5 text-caption leading-relaxed text-white/85 sm:text-body-sm">
                    {current.subtitle}
                  </p>
                )}
              </div>

              {current.ctaLabel && current.href && (
                <Link
                  href={current.href}
                  className="pointer-events-auto inline-flex h-11 shrink-0 items-center gap-2 rounded-md bg-white px-5 text-body-sm font-semibold text-[#141413] transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {current.ctaLabel}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {activeSlides.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 border-t border-line/60 bg-page px-4 py-1.5">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous slide"
            className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>

          <div className="flex items-center gap-0.5">
            {activeSlides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === safeIndex ? "true" : undefined}
                className="flex h-8 min-w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span
                  className={classNames(
                    "block h-1.5 rounded-full transition-all",
                    i === safeIndex ? "w-5 bg-ink" : "w-1.5 bg-ink/25 hover:bg-ink/55"
                  )}
                  aria-hidden
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next slide"
            className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </section>
  );
}
