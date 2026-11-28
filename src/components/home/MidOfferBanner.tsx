"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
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

const DESKTOP_ASPECT_CLASSES: Record<MidBannerDesktopAspect, string> = {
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
      .eq("key", "mid_banner_config")
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive || error || !data?.value) return;
        setConfig(normalizeMidBannerConfig(data.value));
      });
    return () => {
      alive = false;
    };
  }, []);

  const slides: HeroSlideConfig[] = config.slides.filter((s) => s.active);

  // Auto-advance when multiple artistic banners are active
  useEffect(() => {
    if (paused || slides.length <= 1 || config.autoPlaySeconds <= 0) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setIndex((cur) => (cur + 1) % slides.length);
    }, config.autoPlaySeconds * 1000);
    return () => window.clearInterval(timer);
  }, [paused, slides.length, config.autoPlaySeconds]);

  if (slides.length === 0) return null;

  const safeIndex = index % slides.length;
  const current = slides[safeIndex];

  const step = (delta: -1 | 1) => {
    setIndex((cur) => (cur + delta + slides.length) % slides.length);
  };

  const desktopUrl = imageUrl(current.images.desktop, { fit: "fill", gravity: "auto", width: 1920 });
  const tabletUrl = imageUrl(current.images.tablet || current.images.desktop, { fit: "fill", gravity: "auto", width: 1280 });
  const mobileUrl = imageUrl(current.images.mobile || current.images.desktop, { fit: "fill", gravity: "auto", width: 1080 });

  const mediaPicture = (
    <picture className="block size-full">
      <source media="(max-width: 639px)" srcSet={mobileUrl} />
      <source media="(max-width: 1023px)" srcSet={tabletUrl} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={desktopUrl}
        alt={current.alt}
        className="size-full object-cover object-center"
      />
    </picture>
  );

  const editorialOverlay =
    current.overlayMode === "editorial-bottom" && (current.headline || current.ctaLabel) ? (
      <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-tr from-black/60 via-black/15 to-transparent pb-8 pt-20 sm:pb-12 lg:pb-14">
        <div className="pm-shell w-full">
          <div className="max-w-lg text-white">
            {current.eyebrow && (
              <p className="mb-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-white/80">
                {current.eyebrow}
              </p>
            )}
            {current.headline && (
              <h2 className="font-serif text-[2rem] font-normal leading-[1.08] tracking-[-0.01em] text-white sm:text-[2.5rem] lg:text-[2.75rem]">
                {current.headline}
              </h2>
            )}
            {current.subtitle && (
              <p className="mt-1.5 font-serif text-[1rem] leading-snug text-white/95 sm:text-[1.125rem]">
                {current.subtitle}
              </p>
            )}
            {current.ctaLabel && (
              <span className="mt-5 inline-flex min-h-11 min-w-[10.5rem] items-center justify-center rounded-none bg-white px-7 py-2.5 text-caption font-semibold tracking-[0.01em] text-[#141413] transition-colors group-hover:bg-white/90">
                {current.ctaLabel}
              </span>
            )}
          </div>
        </div>
      </div>
    ) : null;

  return (
    <section
      aria-label={current.alt || "Artistic editorial banner"}
      className="relative w-full overflow-hidden bg-page py-4 sm:py-6 lg:py-8"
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
        if (startX === null || slides.length <= 1) return;
        const deltaX = (e.changedTouches[0]?.clientX ?? startX) - startX;
        if (Math.abs(deltaX) >= 40) step(deltaX < 0 ? 1 : -1);
      }}
    >
      <div
        className={classNames(
          "relative w-full overflow-hidden bg-subtle lg:max-h-[38rem]",
          MOBILE_ASPECT_CLASSES[config.aspectMobile],
          DESKTOP_ASPECT_CLASSES[config.aspectDesktop]
        )}
      >
        {current.href ? (
          <Link href={current.href} className="group relative block size-full" aria-label={current.headline || current.alt}>
            {mediaPicture}
            {editorialOverlay}
          </Link>
        ) : (
          <div className="relative block size-full" role="img" aria-label={current.headline || current.alt}>
            {mediaPicture}
            {editorialOverlay}
          </div>
        )}
      </div>

      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 border-b border-line/60 bg-page px-4 py-1.5">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous editorial banner"
            className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>

          <div className="flex items-center gap-0.5">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show editorial banner ${i + 1}`}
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
            aria-label="Next editorial banner"
            className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </section>
  );
}
