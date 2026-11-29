"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { APLUS_BRAND_PANEL, aPlusPanelsFor } from "@/lib/local-assets";
import { classNames } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import type { MediaAsset } from "@/types";

export interface StoryPanel {
  key: string;
  src: string;
  alt: string;
}

export function resolveStoryPanels(slug: string, name: string, media: MediaAsset[] = []): StoryPanel[] {
  const uploaded = media
    .filter((item) => Boolean(item.publicId?.trim()))
    .map((item, index) => ({
      key: `${item.publicId}-${index}`,
      src: imageUrl(item.publicId.trim(), { fit: "scale", width: 2000 }),
      alt: item.alt?.trim() || `${name} — feature banner ${index + 1}`
    }));

  if (uploaded.length > 0) return uploaded;

  return aPlusPanelsFor(slug).map((panel, index) => {
    const isBrand = panel === APLUS_BRAND_PANEL;
    return {
      key: panel,
      src: imageUrl(panel, { fit: "scale", width: isBrand ? 1464 : 2000 }),
      alt: isBrand ? "Plusmark" : `${name} — feature banner ${index + 1}`
    };
  });
}

/**
 * Product-specific A+ listing banners managed in Admin (or fallback assets).
 */
export function ProductStory({
  slug,
  name,
  media = [],
  embedded = false
}: {
  slug: string;
  name: string;
  media?: MediaAsset[];
  embedded?: boolean;
}) {
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState(embedded);
  const panelId = useId();

  useEffect(() => {
    if (embedded) return;
    const syncHash = () => {
      if (window.location.hash === "#product-story") setOpen(true);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [embedded]);

  const panels = useMemo<StoryPanel[]>(() => resolveStoryPanels(slug, name, media), [media, name, slug]);

  const visible = panels.filter((panel) => !failed[panel.key]);
  if (visible.length === 0) return null;

  const bannerStack = (
    <div className="flex flex-col overflow-hidden rounded-xl border border-line/70 bg-white">
      {visible.map((panel) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={panel.key}
          src={panel.src}
          alt={panel.alt}
          loading="lazy"
          onError={() => setFailed((prev) => ({ ...prev, [panel.key]: true }))}
          className="block h-auto w-full object-cover"
        />
      ))}
    </div>
  );

  if (embedded) {
    return (
      <div id="product-story" className="scroll-mt-24">
        {bannerStack}
      </div>
    );
  }

  return (
    <section
      id="product-story"
      className="pm-shell border-t border-line"
      aria-labelledby="product-story-heading"
    >
      <h2 id="product-story-heading">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((prev) => !prev)}
          className="group flex w-full items-center justify-between gap-4 py-5 text-left"
        >
          <span className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
            <span className="shrink-0 font-display text-body font-semibold text-ink sm:text-[1.125rem]">
              Product showcase
            </span>
            <span className="truncate text-caption text-muted">
              Finish & feature panels ({visible.length})
            </span>
          </span>
          <ChevronDown
            className={classNames(
              "size-4 shrink-0 text-muted transition-transform duration-200 group-hover:text-ink",
              open && "rotate-180"
            )}
            aria-hidden
          />
        </button>
      </h2>
      <div id={panelId} hidden={!open} className="pb-8 lg:pb-12">
        {bannerStack}
      </div>
    </section>
  );
}
