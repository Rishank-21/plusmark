"use client";

import { useMemo } from "react";
import { Check, Layers, LayoutGrid, X } from "lucide-react";
import { AdminProductThumb } from "@/components/admin/CatalogPickerDrawers";
import type { RelatedProductCandidate, SeriesRecord } from "@/components/admin/product-editor-types";
import {
  type FrameTierId
} from "@/lib/catalog";
import {
  type ResolvedFrameSlot,
  buildUpdatedFrameTags,
  resolveFourFrameSlots
} from "@/lib/frame-switcher";
import { classNames } from "@/lib/format";
import type { BoardType, SurfaceKind } from "@/types";

export { buildUpdatedFrameTags, resolveFourFrameSlots, type ResolvedFrameSlot };

export function FrameSwitcherEditor({
  id,
  slug,
  categoryId,
  seriesId,
  boardType,
  surfaceKind,
  doubleSided,
  frame,
  tagsText,
  onChangeTagsText,
  products,
  onOpenFrameSidebar,
  compact = false
}: {
  id: string | null;
  slug: string;
  name?: string;
  categoryId: string;
  seriesId: string;
  boardType: BoardType | string;
  surfaceKind: SurfaceKind | string;
  doubleSided: boolean;
  frame: string;
  tagsText: string;
  onChangeTagsText: (next: string) => void;
  products: RelatedProductCandidate[];
  seriesList?: SeriesRecord[];
  onOpenFrameSidebar?: (tierId: FrameTierId, tierLabel: string, currentLinkedSlug: string | null) => void;
  compact?: boolean;
}) {
  const resolved = useMemo(
    () =>
      resolveFourFrameSlots({
        id,
        slug,
        categoryId,
        seriesId,
        boardType,
        surfaceKind,
        doubleSided,
        frame,
        tagsText,
        products
      }),
    [boardType, categoryId, doubleSided, frame, id, products, seriesId, slug, surfaceKind, tagsText]
  );

  const currentMapFromSlots = () => {
    const map = new Map<FrameTierId, string>();
    for (const s of resolved.slots) {
      if (!s.isCurrent && s.linkedSlug) map.set(s.tierId, s.linkedSlug);
    }
    return map;
  };

  const removeSlot = (tierId: FrameTierId) => {
    const map = currentMapFromSlots();
    map.delete(tierId);
    onChangeTagsText(buildUpdatedFrameTags({ tagsText, nextMap: map }));
  };

  const turnOffAll = () => {
    onChangeTagsText(buildUpdatedFrameTags({ tagsText, nextMap: new Map() }));
  };

  const activeLinkedCount = resolved.slots.filter((s) => Boolean(s.linkedSlug)).length;
  const totalActivePills = activeLinkedCount > 0 ? activeLinkedCount + 1 : 0;

  return (
    <div className={classNames("rounded-2xl border border-line bg-surface p-3.5", compact ? "text-caption" : "")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="size-3.5 shrink-0 text-primary" aria-hidden />
            <span className="text-body-sm font-semibold text-ink">Frame Switcher</span>
            <span
              className={classNames(
                "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                totalActivePills > 1 ? "bg-emerald-50 text-emerald-800" : "bg-subtle text-muted"
              )}
            >
              {totalActivePills > 1 ? `${totalActivePills} frames linked` : "Off"}
            </span>
          </div>
          <p className="mt-0.5 text-[0.75rem] text-muted">
            Select frames to add below, then choose the product from the sidebar for each frame.
          </p>
        </div>

        {activeLinkedCount > 0 && (
          <button
            type="button"
            onClick={turnOffAll}
            className="text-[0.75rem] font-medium text-muted underline underline-offset-4 hover:text-danger"
          >
            Turn off
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {resolved.slots.map((slot) => {
          const checked = slot.isCurrent || Boolean(slot.linkedSlug);

          return (
            <div
              key={slot.tierId}
              className={classNames(
                "flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2 transition-colors",
                slot.isCurrent
                  ? "border-ink/25 bg-subtle/55"
                  : checked
                    ? "border-primary/35 bg-primary-soft/15"
                    : "border-line/70 bg-page/60 hover:border-line"
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={slot.isCurrent}
                  onClick={() => {
                    if (slot.isCurrent) return;
                    if (checked) {
                      removeSlot(slot.tierId);
                    } else {
                      onOpenFrameSidebar?.(slot.tierId, slot.label, slot.linkedSlug);
                    }
                  }}
                  aria-label={`${checked ? "Disable" : "Add"} ${slot.label}`}
                  className={classNames(
                    "inline-flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                    slot.isCurrent
                      ? "border-ink bg-ink text-surface opacity-85"
                      : checked
                        ? "border-primary bg-primary text-onprimary"
                        : "border-line-strong bg-surface text-transparent hover:border-ink"
                  )}
                >
                  <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                </button>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-caption font-semibold text-ink">{slot.label}</span>
                    {slot.isCurrent && (
                      <span className="rounded-full bg-surface px-2 py-0.5 text-[0.625rem] font-semibold text-ink-soft ring-1 ring-line/70">
                        This product
                      </span>
                    )}
                  </div>

                  {!slot.isCurrent && slot.linkedSlug && (
                    <div className="mt-1 flex items-center gap-1.5">
                      {slot.linkedProduct && (
                        <AdminProductThumb
                          slug={slot.linkedProduct.slug}
                          name={slot.linkedProduct.name}
                          coverImage={slot.linkedProduct.cover_image}
                          className="size-5 rounded-md"
                        />
                      )}
                      <span className="truncate text-[0.6875rem] font-medium text-ink-soft">
                        {slot.linkedProduct?.name ?? slot.linkedSlug}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {!slot.isCurrent && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenFrameSidebar?.(slot.tierId, slot.label, slot.linkedSlug)}
                    className={classNames(
                      "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.75rem] font-semibold transition-colors",
                      slot.linkedSlug
                        ? "bg-surface text-ink ring-1 ring-line/80 hover:bg-subtle"
                        : "bg-ink text-surface hover:bg-primary"
                    )}
                  >
                    <LayoutGrid className="size-3" aria-hidden />
                    {slot.linkedSlug ? "Change" : "Choose product"}
                  </button>

                  {slot.linkedSlug && (
                    <button
                      type="button"
                      onClick={() => removeSlot(slot.tierId)}
                      aria-label={`Remove ${slot.label}`}
                      className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-red-50 hover:text-danger"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
