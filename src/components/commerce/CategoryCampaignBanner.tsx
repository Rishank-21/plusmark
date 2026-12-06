"use client";

import Link from "next/link";
import { classNames } from "@/lib/format";
import type { PosterAssetPreset } from "@/lib/poster-library";

/**
 * Compact responsive campaign banner using the exact supplied Desktop/Tablet/Mobile poster
 * ratios so Shop, Category, and Collection pages showcase matching brand artwork cleanly.
 */
export function CategoryCampaignBanner({
  poster,
  hrefOverride,
  className
}: {
  poster: PosterAssetPreset;
  hrefOverride?: string | null;
  className?: string;
}) {
  const targetHref = hrefOverride === undefined ? poster.href : hrefOverride;
  const desktopUrl = poster.images.desktop;
  const tabletUrl = poster.images.tablet || desktopUrl;
  const mobileUrl = poster.images.mobile || desktopUrl;

  const isWideOffer = desktopUrl.includes("/hero/") || desktopUrl.includes("/offers/");

  const content = (
    <div
      className={classNames(
        "relative w-full overflow-hidden rounded-xl bg-subtle sm:rounded-2xl",
        "aspect-square max-h-[24rem]",
        poster.images.tablet ? "sm:aspect-[12/5] sm:max-h-[20rem]" : "sm:aspect-[3/1] sm:max-h-[22rem]",
        isWideOffer ? "lg:aspect-[2880/848] lg:max-h-[26rem]" : "lg:aspect-[3/1] lg:max-h-[25rem]"
      )}
    >
      <picture className="block size-full">
        <source media="(max-width: 639px)" srcSet={mobileUrl} />
        <source media="(max-width: 1023px)" srcSet={tabletUrl} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={desktopUrl}
          alt={poster.alt}
          className="size-full object-cover object-center"
          loading="eager"
          decoding="async"
        />
      </picture>

      {poster.overlayMode === "editorial-bottom" && (poster.headline || poster.ctaLabel) && (
        <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 sm:bg-gradient-to-tr sm:from-black/70 sm:via-black/25 sm:p-8 lg:p-10">
          <div className="max-w-lg text-white">
            {poster.eyebrow && (
              <p className="mb-1 text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-white/85">
                {poster.eyebrow}
              </p>
            )}
            {poster.headline && (
              <h2 className="font-serif text-[1.5rem] font-normal leading-tight text-white sm:text-[2rem] lg:text-[2.25rem]">
                {poster.headline}
              </h2>
            )}
            {poster.subtitle && (
              <p className="mt-1 font-serif text-[0.875rem] leading-snug text-white/95 sm:text-[1rem]">
                {poster.subtitle}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className={className} aria-label={poster.alt}>
      {targetHref ? (
        <Link href={targetHref} className="block" aria-label={poster.headline || poster.alt}>
          {content}
        </Link>
      ) : (
        content
      )}
    </div>
  );
}
