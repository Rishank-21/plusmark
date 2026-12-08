"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Layers, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import type { RelatedProductCandidate, SeriesRecord } from "@/components/admin/product-editor-types";
import {
  FRAME_GROUP_OPTIONS,
  FRAME_LABEL_PREFIX,
  FRAME_LINKS_PREFIX,
  FRAME_TAG_PREFIX,
  canonicalFrameSeries,
  deriveFrameGroupKey,
  isInternalFrameTag,
  parseFrameLabelTag,
  parseFrameLinksTag,
  parseFrameTag
} from "@/lib/catalog";
import { classNames } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import type { BoardType, SurfaceKind } from "@/types";

export interface LinkedFramePreviewItem {
  slug: string;
  name: string;
  seriesId: string | null;
  seriesLabel: string;
  isCurrent: boolean;
}

export function resolveLinkedFramePreviews({
  id,
  slug,
  name,
  categoryId,
  seriesId,
  boardType,
  surfaceKind,
  doubleSided,
  frame,
  tags,
  products,
  seriesList
}: {
  id: string | null;
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string;
  boardType: BoardType | string;
  surfaceKind: SurfaceKind | string;
  doubleSided: boolean;
  frame: string;
  tags: string[];
  products: RelatedProductCandidate[];
  seriesList: SeriesRecord[];
}): {
  mode: "off" | "custom" | "group";
  explicitFrameOverride: string | null | undefined;
  explicitLinks: string[];
  explicitLabel: string | null;
  resolvedFrameGroup: string | null;
  items: LinkedFramePreviewItem[];
} {
  const explicitFrameOverride = parseFrameTag(tags);
  const explicitLinks = parseFrameLinksTag(tags);
  const explicitLabel = parseFrameLabelTag(tags);

  const bySlug = new Map(products.map((p) => [p.slug.toLowerCase(), p]));
  const currentSid = canonicalFrameSeries(seriesId, slug, frame);
  const currentSerObj = seriesList.find((s) => s.id === currentSid);
  const currentLabel =
    explicitLabel ||
    currentSerObj?.name ||
    frame.trim() ||
    name.trim() ||
    slug ||
    "Current Frame";

  if (explicitLinks.length > 0) {
    const out: LinkedFramePreviewItem[] = [
      {
        slug: slug || "current-product",
        name: name || slug || "Current Product",
        seriesId: currentSid,
        seriesLabel: currentLabel,
        isCurrent: true
      }
    ];
    const seen = new Set<string>([(slug || "").toLowerCase()]);
    for (const s of explicitLinks) {
      if (seen.has(s)) continue;
      seen.add(s);
      const match = bySlug.get(s);
      if (!match) continue;
      const mLabel = parseFrameLabelTag(match.tags);
      const mSid = canonicalFrameSeries(match.series_id, match.slug, match.frame);
      const mSer = seriesList.find((x) => x.id === mSid);
      out.push({
        slug: match.slug,
        name: match.name,
        seriesId: mSid,
        seriesLabel: mLabel || mSer?.name || match.frame?.trim() || match.name,
        isCurrent: false
      });
    }
    return {
      mode: "custom",
      explicitFrameOverride,
      explicitLinks,
      explicitLabel,
      resolvedFrameGroup: null,
      items: out
    };
  }

  const resolvedFrameGroup = deriveFrameGroupKey({
    slug,
    name,
    categoryId,
    seriesId,
    boardType,
    surfaceKind,
    doubleSided,
    tags
  });

  if (!resolvedFrameGroup) {
    return {
      mode: "off",
      explicitFrameOverride,
      explicitLinks,
      explicitLabel,
      resolvedFrameGroup: null,
      items: []
    };
  }

  const items: LinkedFramePreviewItem[] = products
    .filter((p) => {
      if ((id && p.id === id) || (slug && p.slug === slug)) return true;
      const group = deriveFrameGroupKey({
        slug: p.slug,
        name: p.name,
        categoryId: p.category_id,
        seriesId: p.series_id,
        boardType: p.board_type,
        surfaceKind: p.surface_kind,
        doubleSided: p.double_sided,
        tags: p.tags
      });
      return group === resolvedFrameGroup;
    })
    .map((p) => {
      const isCurrent = (Boolean(id) && p.id === id) || (Boolean(slug) && p.slug === slug);
      const sid = isCurrent
        ? currentSid
        : canonicalFrameSeries(p.series_id, p.slug, p.frame);
      const serObj = seriesList.find((s) => s.id === sid);
      const customLbl = isCurrent ? explicitLabel : parseFrameLabelTag(p.tags);
      return {
        slug: p.slug,
        name: isCurrent ? name || p.name : p.name,
        seriesId: sid,
        seriesLabel: customLbl || serObj?.name || p.frame?.trim() || p.name,
        isCurrent
      };
    })
    .sort((a, b) => {
      const order = ["metallic-premium", "eco-premium", "deluxe-standard", "eco-regular"];
      const ra = a.seriesId ? order.indexOf(a.seriesId) : 99;
      const rb = b.seriesId ? order.indexOf(b.seriesId) : 99;
      return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb) || a.name.localeCompare(b.name);
    });

  return {
    mode: "group",
    explicitFrameOverride,
    explicitLinks,
    explicitLabel,
    resolvedFrameGroup,
    items
  };
}

function rebuildTagsWithFrame({
  rawTags,
  mode,
  groupKey,
  links,
  label
}: {
  rawTags: string[];
  mode: "off" | "custom" | "group";
  groupKey?: string | null;
  links?: string[];
  label?: string | null;
}): string {
  const cleanKeywords = rawTags.filter((t) => !isInternalFrameTag(t));
  const out = [...cleanKeywords];

  if (mode === "off") {
    out.push(`${FRAME_TAG_PREFIX}off`);
  } else if (mode === "group") {
    const cleanGroup = (groupKey ?? "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (cleanGroup) out.push(`${FRAME_TAG_PREFIX}${cleanGroup}`);
  } else if (mode === "custom") {
    const cleanLinks = Array.from(new Set((links ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)));
    if (cleanLinks.length > 0) {
      out.push(`${FRAME_LINKS_PREFIX}${cleanLinks.join("|")}`);
    } else {
      out.push(`${FRAME_TAG_PREFIX}off`);
    }
  }

  const cleanLabel = (label ?? "").trim().replace(/,/g, " ");
  if (cleanLabel && mode !== "off") {
    out.push(`${FRAME_LABEL_PREFIX}${cleanLabel}`);
  }
  return out.join(", ");
}

const QUICK_FRAME_LABELS = [
  "Metallic Frame",
  "Eco Premium",
  "Deluxe Standard",
  "Eco Regular",
  "Wooden Frame",
  "Frameless"
];

export function FrameSwitcherEditor({
  id,
  slug,
  name,
  categoryId,
  seriesId,
  boardType,
  surfaceKind,
  doubleSided,
  frame,
  tagsText,
  onChangeTagsText,
  products,
  seriesList,
  compact = false
}: {
  id: string | null;
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string;
  boardType: BoardType | string;
  surfaceKind: SurfaceKind | string;
  doubleSided: boolean;
  frame: string;
  tagsText: string;
  onChangeTagsText: (next: string) => void;
  products: RelatedProductCandidate[];
  seriesList: SeriesRecord[];
  compact?: boolean;
}) {
  const rawTags = useMemo(
    () =>
      tagsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [tagsText]
  );

  const info = useMemo(
    () =>
      resolveLinkedFramePreviews({
        id,
        slug,
        name,
        categoryId,
        seriesId,
        boardType,
        surfaceKind,
        doubleSided,
        frame,
        tags: rawTags,
        products,
        seriesList
      }),
    [boardType, categoryId, doubleSided, frame, id, name, products, rawTags, seriesId, seriesList, slug, surfaceKind]
  );

  const [openConfig, setOpenConfig] = useState(false);
  const [customDraftMode, setCustomDraftMode] = useState(false);
  const [search, setSearch] = useState("");

  const activeTab: "off" | "custom" | "group" = customDraftMode && info.mode !== "group" ? "custom" : info.mode;

  const setMode = (next: "off" | "custom" | "group") => {
    if (next === "off") {
      setCustomDraftMode(false);
      onChangeTagsText(rebuildTagsWithFrame({ rawTags, mode: "off" }));
      return;
    }
    if (next === "custom") {
      setCustomDraftMode(true);
      onChangeTagsText(
        rebuildTagsWithFrame({
          rawTags,
          mode: "custom",
          links: info.explicitLinks,
          label: info.explicitLabel
        })
      );
      return;
    }
    setCustomDraftMode(false);
    const fallbackGroup = info.resolvedFrameGroup || FRAME_GROUP_OPTIONS[0].value;
    onChangeTagsText(
      rebuildTagsWithFrame({
        rawTags,
        mode: "group",
        groupKey: fallbackGroup,
        label: info.explicitLabel
      })
    );
  };

  const addCustomLink = (targetSlug: string) => {
    const clean = targetSlug.trim().toLowerCase();
    if (!clean || clean === slug.trim().toLowerCase()) return;
    if (info.explicitLinks.includes(clean)) return;
    setCustomDraftMode(true);
    onChangeTagsText(
      rebuildTagsWithFrame({
        rawTags,
        mode: "custom",
        links: [...info.explicitLinks, clean],
        label: info.explicitLabel
      })
    );
  };

  const removeCustomLink = (targetSlug: string) => {
    const next = info.explicitLinks.filter((s) => s !== targetSlug.toLowerCase());
    setCustomDraftMode(next.length > 0);
    onChangeTagsText(
      rebuildTagsWithFrame({
        rawTags,
        mode: next.length > 0 ? "custom" : "off",
        links: next,
        label: info.explicitLabel
      })
    );
  };

  const moveCustomLink = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= info.explicitLinks.length) return;
    const next = [...info.explicitLinks];
    const [picked] = next.splice(idx, 1);
    next.splice(target, 0, picked);
    onChangeTagsText(
      rebuildTagsWithFrame({
        rawTags,
        mode: "custom",
        links: next,
        label: info.explicitLabel
      })
    );
  };

  const updateLabel = (nextLabel: string) => {
    onChangeTagsText(
      rebuildTagsWithFrame({
        rawTags,
        mode: activeTab,
        groupKey: info.resolvedFrameGroup,
        links: info.explicitLinks,
        label: nextLabel
      })
    );
  };

  const updateGroupKey = (nextGroup: string) => {
    onChangeTagsText(
      rebuildTagsWithFrame({
        rawTags,
        mode: "group",
        groupKey: nextGroup,
        label: info.explicitLabel
      })
    );
  };

  const candidates = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const chosen = new Set(info.explicitLinks);
    return products
      .filter((p) => {
        if ((id && p.id === id) || (slug && p.slug === slug)) return false;
        if (chosen.has(p.slug.toLowerCase())) return false;
        if (!needle) return true;
        return (
          p.name.toLowerCase().includes(needle) ||
          p.slug.toLowerCase().includes(needle) ||
          (p.frame ?? "").toLowerCase().includes(needle) ||
          (p.series_id ?? "").toLowerCase().includes(needle)
        );
      })
      .slice(0, 18);
  }, [id, info.explicitLinks, products, search, slug]);

  return (
    <div className={classNames("rounded-2xl border border-line bg-surface p-3.5", compact ? "text-caption" : "")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Layers className="size-3.5 shrink-0 text-primary" aria-hidden />
            <span className="text-body-sm font-semibold text-ink">Frame Switcher (Storefront)</span>
            <span
              className={classNames(
                "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                info.items.length > 1 ? "bg-emerald-50 text-emerald-800" : "bg-subtle text-muted"
              )}
            >
              {info.mode === "off"
                ? "Standalone (Off)"
                : info.mode === "custom"
                  ? `${info.items.length} Custom Frames`
                  : `${info.items.length} Group Frames`}
            </span>
          </div>
          <p className="mt-0.5 text-[0.75rem] text-muted">
            {info.mode === "off"
              ? "Ab koi frame auto-link nahi hoga (no unwanted Eco Premium). Chahe to custom frames ya 4-frame group add karein."
              : info.mode === "custom"
                ? "Customer is product par sirf aapke select kiye hue exact frames switch kar payenge."
                : `Auto-linked via group "${info.resolvedFrameGroup}". Switch to Custom ya Off anytime.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOpenConfig((v) => !v)}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-subtle px-3 text-[0.75rem] font-semibold text-ink transition-colors hover:bg-[var(--pm-paper-tint)]"
        >
          <SlidersHorizontal className="size-3.5" aria-hidden />
          {openConfig ? "Done" : "Choose frames"}
        </button>
      </div>

      {/* Live Preview of Frame Switcher Pills */}
      {info.items.length > 1 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {info.items.map((sib) => (
            <span
              key={sib.slug}
              className={classNames(
                "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.75rem] font-medium",
                sib.isCurrent ? "bg-ink text-page" : "bg-subtle/70 text-ink-soft"
              )}
            >
              <span>{sib.seriesLabel}</span>
              {sib.isCurrent && <Check className="size-3" strokeWidth={2.5} aria-hidden />}
            </span>
          ))}
        </div>
      )}

      {openConfig && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          {/* Mode selector */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Frame switcher mode">
            {(
              [
                ["off", "No Switcher (Standalone)"],
                ["custom", "Custom Pick Frames"],
                ["group", "4-Frame Family Group"]
              ] as const
            ).map(([modeKey, modeLabel]) => (
              <button
                key={modeKey}
                type="button"
                onClick={() => setMode(modeKey)}
                className={classNames(
                  "rounded-full border px-3 py-1.5 text-[0.75rem] font-semibold transition-colors",
                  activeTab === modeKey
                    ? "border-ink bg-ink text-page"
                    : "border-line bg-page text-ink-soft hover:border-ink/40 hover:text-ink"
                )}
              >
                {modeLabel}
              </button>
            ))}
          </div>

          {activeTab !== "off" && (
            <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-page/65 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                  This Product&apos;s Frame Chip Label (Storefront par kya likha aaye)
                </span>
                <div className="flex flex-wrap gap-1">
                  {QUICK_FRAME_LABELS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateLabel(preset)}
                      className={classNames(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-medium transition-colors",
                        info.explicitLabel === preset
                          ? "bg-primary text-onprimary"
                          : "bg-subtle text-ink-soft hover:bg-hair"
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <input
                value={info.explicitLabel ?? ""}
                onChange={(e) => updateLabel(e.target.value)}
                placeholder={frame.trim() || "e.g. Heavy Aluminium Frame, Walnut Wood, Eco Premium"}
                className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-caption text-ink focus:border-primary focus:outline-none"
              />
            </div>
          )}

          {activeTab === "group" && (
            <div className="flex flex-col gap-2 rounded-xl border border-line bg-page/65 p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                    Select Board Family Group
                  </span>
                  <select
                    value={
                      FRAME_GROUP_OPTIONS.some((o) => o.value === info.resolvedFrameGroup)
                        ? info.resolvedFrameGroup ?? ""
                        : "__custom__"
                    }
                    onChange={(e) => {
                      if (e.target.value && e.target.value !== "__custom__") {
                        updateGroupKey(e.target.value);
                      }
                    }}
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none"
                  >
                    {FRAME_GROUP_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    <option value="__custom__">Custom group key...</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                    Or Custom Group Key
                  </span>
                  <input
                    value={info.resolvedFrameGroup ?? ""}
                    onChange={(e) => updateGroupKey(e.target.value)}
                    placeholder="e.g. white-board--non-magnetic"
                    className="h-9 rounded-xl border border-line-strong bg-surface px-3 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                </label>
              </div>
              <p className="text-[0.6875rem] text-muted">
                Every published product in the same family group shows up together inside the Frame Switcher.
              </p>
            </div>
          )}

          {activeTab === "custom" && (
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-page/65 p-3">
              <div>
                <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                  Linked Frame Products ({info.explicitLinks.length} added)
                </span>
                {info.explicitLinks.length === 0 ? (
                  <p className="mt-1 text-caption text-muted">
                    Niche search karke choose karein ki is product ke Frame Switcher me kaun-kaun se products/frames add karne hain.
                  </p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {info.explicitLinks.map((targetSlug, idx) => {
                      const matched = products.find((p) => p.slug.toLowerCase() === targetSlug);
                      const matchedCustomLabel = matched ? parseFrameLabelTag(matched.tags) : null;
                      const thumb = matched?.cover_image
                        ? imageUrl(matched.cover_image, { fit: "limit", width: 120 })
                        : null;
                      return (
                        <li
                          key={targetSlug}
                          className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-2.5 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {thumb && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={thumb}
                                alt={matched?.name ?? targetSlug}
                                className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-line/50"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-caption font-semibold text-ink">
                                {matched?.name ?? targetSlug}
                              </p>
                              <p className="truncate text-[0.6875rem] text-muted">
                                Pill: {matchedCustomLabel || matched?.series_id || matched?.frame || matched?.name || targetSlug}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveCustomLink(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move frame up"
                              className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                            >
                              <ArrowUp className="size-3.5" aria-hidden />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveCustomLink(idx, 1)}
                              disabled={idx === info.explicitLinks.length - 1}
                              aria-label="Move frame down"
                              className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                            >
                              <ArrowDown className="size-3.5" aria-hidden />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCustomLink(targetSlug)}
                              aria-label={`Remove ${targetSlug}`}
                              className="rounded-lg p-1 text-muted hover:bg-danger/10 hover:text-danger"
                            >
                              <X className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="flex flex-col gap-2 border-t border-line pt-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search products to add as frame options (e.g. Metallic, Chalk, Wooden)..."
                    className="h-9 w-full rounded-xl border border-line-strong bg-surface pl-8 pr-3 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="max-h-52 overflow-y-auto rounded-xl border border-line bg-surface p-1.5">
                  {candidates.length === 0 ? (
                    <p className="px-2 py-3 text-center text-caption text-muted">No matching products available.</p>
                  ) : (
                    <div className="grid gap-1 sm:grid-cols-2">
                      {candidates.map((cand) => {
                        const thumb = cand.cover_image
                          ? imageUrl(cand.cover_image, { fit: "limit", width: 120 })
                          : null;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => addCustomLink(cand.slug)}
                            className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-subtle"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              {thumb && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={thumb}
                                  alt={cand.name}
                                  className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-line/50"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-caption font-medium text-ink">{cand.name}</p>
                                <p className="truncate text-[0.6875rem] text-muted">
                                  {cand.series_id || cand.frame || cand.category_id}
                                </p>
                              </div>
                            </div>
                            <Plus className="size-4 shrink-0 text-primary" aria-hidden />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

