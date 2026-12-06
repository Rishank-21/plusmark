"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Replace, Tag } from "lucide-react";
import { Pill, Section } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { classNames } from "@/lib/format";
import {
  PLUSMARK_POSTER_LIBRARY,
  type PosterAssetPreset,
  type PosterLibraryGroup
} from "@/lib/poster-library";

export function PosterLibraryPicker({
  targetSectionLabel,
  activeSlideDesktopImage,
  board10Active,
  enablingCoupon,
  onEnableBoard10,
  onApplyToSelected,
  onAddAsSlide
}: {
  targetSectionLabel: string;
  activeSlideDesktopImage: string | null;
  board10Active: boolean | null;
  enablingCoupon: boolean;
  onEnableBoard10: () => Promise<void>;
  onApplyToSelected: (poster: PosterAssetPreset) => void;
  onAddAsSlide: (poster: PosterAssetPreset) => void;
}) {
  const [group, setGroup] = useState<"all" | PosterLibraryGroup>("all");

  const items = useMemo(
    () => (group === "all" ? PLUSMARK_POSTER_LIBRARY : PLUSMARK_POSTER_LIBRARY.filter((p) => p.group === group)),
    [group]
  );

  const tabs: { key: "all" | PosterLibraryGroup; label: string; count: number }[] = [
    { key: "all", label: "All posters", count: PLUSMARK_POSTER_LIBRARY.length },
    { key: "hero", label: "Brand Hero", count: PLUSMARK_POSTER_LIBRARY.filter((p) => p.group === "hero").length },
    { key: "plates", label: "Clean Art Plates", count: PLUSMARK_POSTER_LIBRARY.filter((p) => p.group === "plates").length },
    { key: "offers", label: "10% Off Offers (BOARD10)", count: PLUSMARK_POSTER_LIBRARY.filter((p) => p.group === "offers").length }
  ];

  return (
    <Section
      title="Plusmark Poster Library · Switch in 1 Click"
      aside={
        <div className="flex flex-wrap gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setGroup(tab.key)}
              className={classNames(
                "rounded-full px-3 py-1 text-[0.6875rem] font-semibold transition-colors",
                group === tab.key ? "bg-ink text-page" : "bg-surface text-muted hover:text-ink"
              )}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-3.5 text-caption">
          <div className="flex flex-wrap items-center gap-2 text-ink-soft">
            <Tag className="size-4 text-primary" aria-hidden />
            <span>
              <strong>Offer coupon check:</strong> Offer posters show code <strong>BOARD10</strong> (10% off Whiteboards).
            </span>
            {board10Active === true ? (
              <Pill tone="green">BOARD10 active</Pill>
            ) : board10Active === false ? (
              <Pill tone="amber">BOARD10 not active yet</Pill>
            ) : null}
          </div>
          {board10Active === false && (
            <Button
              type="button"
              size="sm"
              loading={enablingCoupon}
              disabled={enablingCoupon}
              onClick={() => void onEnableBoard10()}
              className="rounded-full"
            >
              Activate BOARD10 (10% off Whiteboards)
            </Button>
          )}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((poster) => {
            const isSelectedAsset = activeSlideDesktopImage === poster.images.desktop;
            return (
              <article
                key={poster.id}
                className={classNames(
                  "flex flex-col overflow-hidden rounded-2xl bg-surface transition-shadow",
                  isSelectedAsset && "ring-2 ring-primary"
                )}
              >
                <div className="relative aspect-[3/1] w-full overflow-hidden bg-subtle">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={poster.images.desktop}
                    alt={poster.title}
                    className="size-full object-cover"
                    loading="lazy"
                  />
                  {poster.images.mobile && (
                    <div className="absolute bottom-1.5 right-1.5 size-11 overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/15">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={poster.images.mobile}
                        alt=""
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  )}
                  {isSelectedAsset && (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[0.625rem] font-semibold text-onprimary shadow-sm">
                      <Check className="size-3" aria-hidden />
                      Active on slide
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div>
                    <p className="text-caption font-semibold text-ink">{poster.title}</p>
                    <p className="text-[0.6875rem] text-muted">{poster.subtitleNote}</p>
                  </div>

                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => onApplyToSelected(poster)}
                      className="h-8 flex-1 rounded-full !border-0 !bg-subtle px-3 text-[0.75rem] !text-ink hover:!bg-hair"
                    >
                      <Replace className="size-3.5" aria-hidden />
                      Use on slide
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => onAddAsSlide(poster)}
                      title={`Add to ${targetSectionLabel}`}
                      className="h-8 rounded-full !border-0 !bg-primary-soft px-3 text-[0.75rem] font-semibold !text-primary hover:!bg-primary hover:!text-onprimary"
                    >
                      <Plus className="size-3.5" aria-hidden />
                      Add
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
