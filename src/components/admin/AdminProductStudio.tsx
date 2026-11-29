"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Expand,
  Heart,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Link2,
  MapPin,
  MessageCircle,
  Percent,
  Plus,
  Ruler,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  UploadCloud
} from "lucide-react";
import { SpecBuilder } from "@/components/admin/SpecBuilder";
import type {
  CategoryRecord,
  MediaItem,
  Option,
  ProductFormState,
  SeriesRecord,
  SpecRow,
  Variant
} from "@/components/admin/product-editor-types";
import { Button } from "@/components/ui/Button";
import { STANDARD_BOARD_SIZES, type AdminProductPresetsConfig, type ReusableSpecTemplate } from "@/lib/admin-presets";
import { computeDiscountPercent } from "@/lib/discount";
import { classNames, formatInr } from "@/lib/format";
import { localProductImages } from "@/lib/local-assets";
import { imageUrl } from "@/lib/media";
import type { BoardType, SurfaceKind } from "@/types";

function resolveEditorMediaSrc(slug: string, publicId: string, index: number): string | null {
  const id = publicId.trim();
  if (!id) return null;
  if (id.startsWith("http://") || id.startsWith("https://") || id.startsWith("/")) return id;
  if (id.startsWith("plusmark/products/")) {
    return imageUrl(id, { fit: "limit", width: 1000 });
  }
  const local = localProductImages(slug)?.[index];
  return imageUrl(local || id, { fit: "limit", width: 1000 });
}

function formatSizeBadge(label: string): string {
  return label.replace(/\s*x\s*/gi, "×").trim();
}

export function AdminProductStudio({
  id,
  slugParam,
  form,
  setField,
  specs,
  setSpecs,
  media,
  setMedia,
  aPlusMedia,
  setAPlusMedia,
  options,
  setOptions,
  variants,
  setVariants,
  categories,
  seriesList,
  products,
  compare,
  setCompare,
  alsoBought,
  setAlsoBought,
  basePrice,
  setBasePrice,
  baseStock,
  setBaseStock,
  bulkDiscount,
  setBulkDiscount,
  uploading,
  uploadingAPlus,
  presets,
  onSavePresets,
  onUploadImages,
  onApplySeriesDefaults,
  onToggleStandardSize,
  onAddOption,
  onPatchOption,
  onAddValue,
  onPatchValue,
  onBuildCombinations,
  onAddSingleVariant,
  onPatchVariant,
  onApplyBulkDiscount,
  onDiscountVariantRow,
  onApplyTemplateAttributes,
  slugify,
  num
}: {
  id: string | null;
  slugParam?: string;
  form: ProductFormState;
  setField: <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) => void;
  specs: SpecRow[];
  setSpecs: (next: SpecRow[]) => void;
  media: MediaItem[];
  setMedia: (next: MediaItem[]) => void;
  aPlusMedia: MediaItem[];
  setAPlusMedia: (next: MediaItem[]) => void;
  options: Option[];
  setOptions: (next: Option[]) => void;
  variants: Variant[];
  setVariants: (next: Variant[]) => void;
  categories: CategoryRecord[];
  seriesList: SeriesRecord[];
  products: { id: string; name: string; slug: string }[];
  compare: string[];
  setCompare: (ids: string[]) => void;
  alsoBought: string[];
  setAlsoBought: (ids: string[]) => void;
  basePrice: string;
  setBasePrice: (v: string) => void;
  baseStock: string;
  setBaseStock: (v: string) => void;
  bulkDiscount: string;
  setBulkDiscount: (v: string) => void;
  uploading: boolean;
  uploadingAPlus: boolean;
  presets: AdminProductPresetsConfig;
  onSavePresets: (next: AdminProductPresetsConfig) => Promise<void>;
  onUploadImages: (files: FileList | null, target: "product" | "a_plus") => Promise<void>;
  onApplySeriesDefaults: (series: SeriesRecord, includeSizes: boolean) => void;
  onToggleStandardSize: (size: { label: string; width_cm: number; height_cm: number }) => void;
  onAddOption: (kind: Option["kind"]) => void;
  onPatchOption: (i: number, patch: Partial<Option>) => void;
  onAddValue: (i: number, text: string) => void;
  onPatchValue: (i: number, k: number, patch: Partial<Option["values"][number]>) => void;
  onBuildCombinations: () => void;
  onAddSingleVariant: () => void;
  onPatchVariant: (i: number, patch: Partial<Variant>) => void;
  onApplyBulkDiscount: (pct: number) => void;
  onDiscountVariantRow: (v: Variant, pct: number) => Variant;
  onApplyTemplateAttributes: (tpl: ReusableSpecTemplate) => void;
  slugify: (s: string) => string;
  num: (s: string) => number | null;
}) {
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [failedPhotoKeys, setFailedPhotoKeys] = useState<Record<string, boolean>>({});
  const [activeVariantIdx, setActiveVariantIdx] = useState(0);
  const [photoLinkInput, setPhotoLinkInput] = useState("");
  const [aPlusLinkInput, setAPlusLinkInput] = useState("");
  const [showAllVariantsTable, setShowAllVariantsTable] = useState(false);
  const [activeMenuTab, setActiveMenuTab] = useState<"details" | "delivery" | "care" | "reviews" | "showcase" | "compare" | null>("details");
  const [showCommercialDrawer, setShowCommercialDrawer] = useState(false);

  const topCategories = categories.filter((c) => !c.parent_id);
  const childCategories = categories.filter((c) => c.parent_id === form.category_id);
  const selectedCategory = topCategories.find((c) => c.id === form.category_id);
  const selectedSeries = seriesList.find((s) => s.id === form.series_id) ?? null;

  const safePhotoIdx = activePhotoIdx < media.length ? activePhotoIdx : 0;
  const activePhoto = media[safePhotoIdx] ?? null;
  const activePhotoSrc = activePhoto ? resolveEditorMediaSrc(form.slug || "product", activePhoto.public_id, safePhotoIdx) : null;

  const safeVariantIdx = activeVariantIdx < variants.length ? activeVariantIdx : 0;
  const previewVariant = variants[safeVariantIdx] ?? null;
  const previewPrice = previewVariant ? num(String(previewVariant.price_inr)) : null;
  const previewMrp = previewVariant ? num(String(previewVariant.compare_at_inr)) : null;
  const previewDiscPct = computeDiscountPercent(previewPrice, previewMrp);

  const sizeOption = options.find((o) => o.kind === "size");
  const addedSizeLabels = new Set((sizeOption?.values ?? []).map((v) => v.value.trim().toLowerCase()));

  const sizeDimPreview = (() => {
    if (!previewVariant || !sizeOption) return null;
    const sizeVal = previewVariant.options[sizeOption.name] ?? previewVariant.title;
    const found = sizeOption.values.find((v) => v.value === sizeVal);
    if (found?.width_cm && found?.height_cm) return `${found.width_cm} × ${found.height_cm} cm`;
    return null;
  })();

  const otherProducts = products.filter((p) => p.id !== id);

  const readiness = [
    { label: "Title & Category", ok: Boolean(form.name.trim() && form.slug.trim() && form.category_id) },
    { label: `Photos (${media.length})`, ok: media.some((m) => m.public_id.trim()) },
    { label: `Sizes & Price (${variants.length})`, ok: variants.length > 0 },
    { label: `A+ Banners (${aPlusMedia.length})`, ok: aPlusMedia.length > 0 },
    { label: `Overview & Specs`, ok: Boolean(form.description.trim() && (form.surface.trim() || specs.length > 0)) }
  ];

  const toggleSubcategory = (subId: string) => {
    const exists = form.subcategory_ids.includes(subId);
    setField(
      "subcategory_ids",
      exists ? form.subcategory_ids.filter((s) => s !== subId) : [...form.subcategory_ids, subId]
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Studio Guide Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
        <div className="flex items-center gap-2">
          <LayoutTemplate className="size-4 text-primary" aria-hidden />
          <div>
            <p className="text-caption font-semibold text-ink">Storefront PDP Studio</p>
            <p className="text-[0.6875rem] text-muted">
              Edit directly inside your real storefront layout. Empty guides show what buyers will see in each place.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {readiness.map((item) => (
            <span
              key={item.label}
              className={classNames(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-medium",
                item.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-line bg-page text-muted"
              )}
            >
              {item.ok ? <Check className="size-3" aria-hidden /> : <span className="size-1.5 rounded-full bg-amber-400" />}
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* Storefront PDP Visual Skeleton Canvas */}
      <div className="overflow-hidden rounded-2xl border border-line bg-page p-4 sm:p-6 lg:p-8">
        {/* Live Breadcrumb Preview */}
        <nav aria-label="Breadcrumb preview" className="mb-4 flex flex-wrap items-center gap-1.5 text-caption text-muted">
          <span>Home</span>
          <span>/</span>
          <span className="text-ink-soft">{selectedCategory?.name || "Choose category"}</span>
          <span>/</span>
          <span className="font-medium text-ink">{form.name.trim() || "Untitled product"}</span>
        </nav>

        {/* Top PDP Mirror (Clean 2-col Nike-minimal storefront hero) */}
        <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1.22fr)_minmax(21rem,28rem)] lg:items-start xl:gap-12">
          {/* COL 1: Gallery Slot */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.07em] text-muted">
                1. Gallery Photos (Hover / click thumbs to switch)
              </span>
              <span className="text-[0.6875rem] text-muted">1st photo = Shop card cover</span>
            </div>

            {media.length === 0 ? (
              <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border-2 border-dashed border-line-strong bg-surface p-6 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <ImagePlus className="size-6" aria-hidden />
                </div>
                <p className="mt-3 text-body-sm font-bold text-ink">Product Gallery Photos</p>
                <p className="mt-1 max-w-[26ch] text-caption leading-relaxed text-muted">
                  Add clean product photos here. All photos show in the left side strip on your storefront PDP.
                </p>
                <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-4 py-2 text-caption font-semibold text-onprimary hover:bg-primary-strong">
                  <UploadCloud className="size-4" aria-hidden />
                  {uploading ? "Uploading…" : "Upload product photos"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    multiple
                    className="sr-only"
                    onChange={(e) => void onUploadImages(e.target.files, "product")}
                  />
                </label>
              </div>
            ) : (
              <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
                {/* Side thumbnail strip (matches borderless storefront Gallery.tsx) */}
                <div className="order-2 flex gap-2 overflow-x-auto pb-1 no-scrollbar lg:order-1 lg:max-h-[30rem] lg:w-[4.25rem] lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:pb-0">
                  {media.map((m, i) => {
                    const thumbSrc = resolveEditorMediaSrc(form.slug || "product", m.public_id, i);
                    const thumbFailed = thumbSrc ? Boolean(failedPhotoKeys[`${i}-${thumbSrc}`]) : true;
                    const isSelected = safePhotoIdx === i;
                    return (
                      <button
                        key={i}
                        type="button"
                        onMouseEnter={() => setActivePhotoIdx(i)}
                        onClick={() => setActivePhotoIdx(i)}
                        className={classNames(
                          "relative aspect-square w-16 shrink-0 overflow-hidden rounded-md bg-white transition-all lg:w-[4.25rem]",
                          isSelected
                            ? "opacity-100 after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:ring-1 after:ring-inset after:ring-ink/75"
                            : "opacity-70 hover:opacity-100"
                        )}
                      >
                        {thumbSrc && !thumbFailed ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={thumbSrc}
                            alt={m.alt || `Photo ${i + 1}`}
                            onError={() => setFailedPhotoKeys((prev) => ({ ...prev, [`${i}-${thumbSrc}`]: true }))}
                            className="size-full object-contain"
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center text-[0.625rem] font-medium text-muted">
                            {thumbFailed && thumbSrc ? "404" : `#${i + 1}`}
                          </span>
                        )}
                        {i === 0 && (
                          <span className="absolute bottom-0.5 left-0.5 rounded bg-ink/80 px-1 text-[0.5625rem] font-semibold text-white">
                            Cover
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {form.video_id.trim() && (
                    <span className="relative flex aspect-square w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-subtle text-[0.5625rem] font-semibold uppercase tracking-[0.08em] text-ink lg:w-[4.25rem]">
                      Video
                    </span>
                  )}
                </div>

                {/* Main borderless gallery frame */}
                <div className="order-1 flex min-w-0 flex-1 flex-col gap-2 lg:order-2">
                  <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-white p-2">
                    {activePhotoSrc && !failedPhotoKeys[`main-${safePhotoIdx}-${activePhotoSrc}`] ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={activePhotoSrc}
                        alt={activePhoto?.alt || form.name}
                        onError={() => setFailedPhotoKeys((prev) => ({ ...prev, [`main-${safePhotoIdx}-${activePhotoSrc}`]: true }))}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-center text-caption text-muted">
                        Image #{safePhotoIdx + 1} unavailable on CDN — replace URL or remove
                      </span>
                    )}
                    <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-2 opacity-75">
                      <span className="flex size-8 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm">
                        <Share2 className="size-3.5" aria-hidden />
                      </span>
                      <span className="flex size-8 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm">
                        <Expand className="size-3.5" aria-hidden />
                      </span>
                    </div>
                    {activePhoto && (
                      <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-surface/95 p-1 shadow-sm backdrop-blur">
                        <button
                          type="button"
                          disabled={safePhotoIdx === 0}
                          onClick={() => {
                            if (safePhotoIdx <= 0) return;
                            const next = [...media];
                            [next[safePhotoIdx - 1], next[safePhotoIdx]] = [next[safePhotoIdx], next[safePhotoIdx - 1]];
                            setMedia(next);
                            setActivePhotoIdx(safePhotoIdx - 1);
                          }}
                          title="Move earlier"
                          className="rounded-full p-1 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                        >
                          <ArrowLeft className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={safePhotoIdx >= media.length - 1}
                          onClick={() => {
                            if (safePhotoIdx >= media.length - 1) return;
                            const next = [...media];
                            [next[safePhotoIdx + 1], next[safePhotoIdx]] = [next[safePhotoIdx], next[safePhotoIdx + 1]];
                            setMedia(next);
                            setActivePhotoIdx(safePhotoIdx + 1);
                          }}
                          title="Move later"
                          className="rounded-full p-1 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                        >
                          <ArrowRight className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMedia(media.filter((_, idx) => idx !== safePhotoIdx));
                            setActivePhotoIdx(0);
                          }}
                          title="Remove photo"
                          className="rounded-full p-1 text-muted hover:bg-red-50 hover:text-danger"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    )}
                  </div>
                  {activePhoto && (
                    <input
                      value={activePhoto.public_id}
                      onChange={(e) =>
                        setMedia(media.map((m, i) => (i === safePhotoIdx ? { ...m, public_id: e.target.value } : m)))
                      }
                      aria-label="Selected photo URL or Cloudinary ID"
                      className="h-8 rounded-lg border border-line bg-surface px-2.5 text-[0.6875rem] text-muted focus:border-primary focus:text-ink focus:outline-none"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Add / Upload Controls under gallery */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2.5">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-page px-3 text-caption font-semibold text-ink hover:bg-subtle">
                <UploadCloud className="size-3.5" aria-hidden />
                {uploading ? "Uploading…" : "+ Upload"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  className="sr-only"
                  onChange={(e) => void onUploadImages(e.target.files, "product")}
                />
              </label>
              <div className="flex min-w-[10rem] flex-1 items-center gap-1">
                <input
                  value={photoLinkInput}
                  onChange={(e) => setPhotoLinkInput(e.target.value)}
                  placeholder="Paste URL or Cloudinary ID"
                  className="h-8 w-full rounded-full border border-line bg-page px-3 text-[0.6875rem] focus:border-primary focus:outline-none"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!photoLinkInput.trim()}
                  onClick={() => {
                    setMedia([...media, { public_id: photoLinkInput.trim(), alt: form.name, source: "product" }]);
                    setActivePhotoIdx(media.length);
                    setPhotoLinkInput("");
                  }}
                  className="h-8 rounded-full px-3 text-caption"
                >
                  Add
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                value={form.video_id}
                onChange={(e) => setField("video_id", e.target.value)}
                placeholder="Optional video Cloudinary ID (for video tab in gallery)"
                aria-label="Video id"
                className="h-8 w-full rounded-lg border border-line bg-surface px-2.5 text-caption text-ink placeholder:text-muted/70"
              />
            </div>
          </div>

          {/* COL 2: Unified Right Column matching live Storefront PDP */}
          <div className="flex min-w-0 flex-col gap-5">
            {/* Eyebrow Series + Title + Live Construct Subtitle + Quick Classification */}
            <div className="flex flex-col gap-2">
              {selectedSeries && (
                <p className="text-caption font-semibold text-primary-strong">{selectedSeries.name}</p>
              )}
              <input
                value={form.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setField("name", val);
                  if (!slugParam && (!form.slug || form.slug === slugify(form.name))) {
                    setField("slug", slugify(val));
                  }
                }}
                placeholder="Enter product name (e.g. Eco Premium Notice Board)"
                className={classNames(
                  "w-full rounded-lg border px-1.5 py-0.5 font-display text-[1.5rem] font-bold leading-[1.2] tracking-[-0.015em] text-ink placeholder:text-muted/50 focus:bg-surface focus:outline-none sm:text-[1.75rem]",
                  form.name.trim()
                    ? "border-transparent bg-transparent focus:border-line-strong"
                    : "border-dashed border-amber-400 bg-amber-50/30"
                )}
              />
              <p className="text-body-sm leading-snug text-muted">
                {[form.surface, form.frame].map((item) => item?.trim()).filter(Boolean).join(" · ") ||
                  selectedCategory?.name ||
                  "Live construct subtitle preview (fill Surface & Frame below)"}
              </p>

              {/* Category, Series, Slug, Subcategories */}
              <div className="mt-1 rounded-xl border border-line bg-surface p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">Category *</span>
                    <select
                      value={form.category_id}
                      onChange={(e) => {
                        const nextCatId = e.target.value;
                        setField("category_id", nextCatId);
                        const cat = topCategories.find((c) => c.id === nextCatId);
                        if (!id && cat?.default_gst_rate) {
                          setField("gst_rate", String(cat.default_gst_rate));
                        }
                      }}
                      className="h-8 rounded-lg border border-line-strong bg-page px-2 text-caption font-medium text-ink"
                    >
                      <option value="">Choose category…</option>
                      {topCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">Series</span>
                    <select
                      value={form.series_id}
                      onChange={(e) => setField("series_id", e.target.value)}
                      className="h-8 rounded-lg border border-line-strong bg-page px-2 text-caption font-medium text-ink"
                    >
                      <option value="">No series</option>
                      {seriesList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 text-caption text-muted">
                    <Link2 className="size-3.5 shrink-0" aria-hidden />
                    <input
                      value={form.slug}
                      onChange={(e) => setField("slug", e.target.value)}
                      placeholder="product-url-slug"
                      aria-label="URL slug"
                      className="h-8 w-full rounded-lg border border-line bg-page px-2 text-caption text-ink focus:border-primary focus:outline-none"
                    />
                  </label>
                  <input
                    value={form.brand}
                    onChange={(e) => setField("brand", e.target.value)}
                    placeholder="Brand (Plusmark)"
                    aria-label="Brand"
                    className="h-8 w-full rounded-lg border border-line bg-page px-2 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                {selectedSeries && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary-soft/45 px-2.5 py-1.5">
                    <span className="text-[0.6875rem] text-ink-soft">
                      Auto-fill <strong>{selectedSeries.name}</strong>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => onApplySeriesDefaults(selectedSeries, false)}
                        className="h-7 rounded-full px-2.5 text-[0.6875rem]"
                      >
                        <Sparkles className="size-3 text-primary" aria-hidden />
                        Fill specs
                      </Button>
                      {Boolean(selectedSeries.sizes?.length) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => onApplySeriesDefaults(selectedSeries, true)}
                          className="h-7 rounded-full px-2.5 text-[0.6875rem]"
                        >
                          Fill specs + sizes
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {childCategories.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {childCategories.map((sub) => {
                      const active = form.subcategory_ids.includes(sub.id);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => toggleSubcategory(sub.id)}
                          className={classNames(
                            "rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-medium transition-colors",
                            active
                              ? "border-ink bg-ink text-surface"
                              : "border-line bg-page text-ink-soft hover:border-ink/40"
                          )}
                        >
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Unified Price Display + Status / Tax Controls */}
            <div className="flex flex-col gap-2">
              {form.enquiry_only || form.price_mode === "on_request" || previewPrice === null ? (
                <div>
                  <p className="font-display text-[1.375rem] font-bold text-ink">
                    {form.enquiry_only ? "Price on request" : "Price on request"}
                  </p>
                  <p className="text-caption text-muted">
                    Quoted for your size & quantity · Custom sizes available
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    <span className="tabular font-display text-[1.625rem] font-bold leading-none text-ink sm:text-[1.75rem]">
                      {formatInr(previewPrice)}
                    </span>
                    <span className="text-caption font-medium text-muted sm:text-body-sm">+ GST</span>
                    {previewMrp && previewDiscPct >= 1 && (
                      <span className="inline-flex items-center rounded-full bg-danger px-2.5 py-0.5 text-[0.75rem] font-bold tracking-wide text-onprimary tabular-nums">
                        {previewDiscPct}% OFF
                      </span>
                    )}
                  </div>
                  {previewMrp && previewDiscPct >= 1 && (
                    <p className="flex flex-wrap items-center gap-x-1.5 text-caption sm:text-body-sm">
                      <span className="text-muted">
                        M.R.P. <span className="tabular line-through">{formatInr(previewMrp)}</span>
                      </span>
                      <span className="tabular font-semibold text-success">
                        · Save {formatInr(previewMrp - previewPrice)}
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setField("published", !form.published)}
                  className={classNames(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors",
                    form.published
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-amber-300 bg-amber-50 text-amber-900"
                  )}
                >
                  {form.published ? "● Live on shop" : "○ Draft (hidden)"}
                </button>
                <button
                  type="button"
                  onClick={() => setField("featured", !form.featured)}
                  className={classNames(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors",
                    form.featured
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-line bg-surface text-muted hover:text-ink"
                  )}
                >
                  <Star className={classNames("size-3", form.featured && "fill-current")} aria-hidden />
                  Featured
                </button>
                <button
                  type="button"
                  onClick={() => setShowCommercialDrawer((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[0.6875rem] font-semibold text-ink hover:border-ink/40"
                >
                  GST {form.gst_rate || "12"}% · Tax & Rules
                  <ChevronDown className={classNames("size-3 transition-transform", showCommercialDrawer && "rotate-180")} aria-hidden />
                </button>
              </div>

              {showCommercialDrawer && (
                <div className="grid gap-2.5 rounded-xl border border-line bg-surface p-3 text-caption sm:grid-cols-2">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-[0.6875rem] font-medium text-muted">Selling mode</span>
                    <select
                      value={form.price_mode}
                      onChange={(e) => setField("price_mode", e.target.value)}
                      className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                    >
                      <option value="fixed">Online at listed prices</option>
                      <option value="on_request">Price on request</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.6875rem] font-medium text-muted">GST %</span>
                    <input
                      type="number"
                      step="0.01"
                      value={form.gst_rate}
                      onChange={(e) => setField("gst_rate", e.target.value)}
                      className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.6875rem] font-medium text-muted">HSN code</span>
                    <input
                      value={form.hsn_code}
                      onChange={(e) => setField("hsn_code", e.target.value)}
                      placeholder="e.g. 96100000"
                      className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.6875rem] font-medium text-muted">Min qty</span>
                    <input
                      type="number"
                      min={1}
                      value={form.minimum_order_quantity}
                      onChange={(e) => setField("minimum_order_quantity", e.target.value)}
                      className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.6875rem] font-medium text-muted">Bulk quote at</span>
                    <input
                      type="number"
                      min={1}
                      value={form.bulk_suggestion_quantity}
                      onChange={(e) => setField("bulk_suggestion_quantity", e.target.value)}
                      className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-caption text-ink-soft">
                    <input
                      type="checkbox"
                      checked={form.enquiry_only}
                      onChange={(e) => setField("enquiry_only", e.target.checked)}
                      className="accent-[var(--color-primary,#4f46e5)]"
                    />
                    Enquiry only (hide Buy/Cart)
                  </label>
                  <label className="flex items-center gap-2 text-caption text-ink-soft">
                    <input
                      type="checkbox"
                      checked={form.needs_data}
                      onChange={(e) => setField("needs_data", e.target.checked)}
                      className="accent-[var(--color-primary,#4f46e5)]"
                    />
                    Flag as needs data
                  </label>
                </div>
              )}
            </div>

            {/* Storefront Capsule SizeSelector Visual Mirror */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-body-sm">
                  <span className="font-medium text-ink">Select Size</span>
                  {previewVariant && <span className="text-muted"> · {formatSizeBadge(previewVariant.title)}</span>}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-caption">
                  <span className="inline-flex items-center gap-1 text-muted">
                    <Ruler className="size-3.5" aria-hidden />
                    Size Guide
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllVariantsTable((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 text-[0.6875rem] font-semibold text-primary hover:bg-primary-soft"
                  >
                    <SlidersHorizontal className="size-3" aria-hidden />
                    {showAllVariantsTable ? "Hide table" : `Edit all (${variants.length})`}
                  </button>
                </div>
              </div>

              {variants.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong bg-surface p-3.5 text-center">
                  <p className="text-caption font-semibold text-ink">No sellable sizes / variants yet</p>
                  <p className="mt-0.5 text-[0.6875rem] text-muted">
                    Click standard sizes below to pre-fill dimensions, set a base price, and click Build variants.
                  </p>
                </div>
              ) : (
                <div className={variants.length <= 1 ? "flex flex-wrap gap-2" : variants.length === 2 ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-3"}>
                  {variants.map((v, idx) => {
                    const selected = safeVariantIdx === idx;
                    const price = num(String(v.price_inr));
                    return (
                      <button
                        key={v.id ?? idx}
                        type="button"
                        onClick={() => setActiveVariantIdx(idx)}
                        className={classNames(
                          "flex min-h-[3rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full border px-4 py-2 text-center transition-colors",
                          variants.length <= 1 && "min-w-[8rem]",
                          selected
                            ? "border-ink bg-subtle/40 text-ink ring-1 ring-ink"
                            : "border-line-strong/80 bg-surface text-ink hover:border-ink/50",
                          !v.available && "opacity-50 line-through"
                        )}
                      >
                        <span className="flex max-w-full items-center justify-center gap-1 text-[0.8125rem] font-medium leading-tight">
                          <span className="truncate">{formatSizeBadge(v.title)}</span>
                          {selected && <Check className="size-3.5 shrink-0 text-ink" strokeWidth={2.5} aria-hidden />}
                        </span>
                        <span className={classNames("tabular text-[0.6875rem] leading-tight", selected ? "text-ink" : "text-muted")}>
                          {form.price_mode === "on_request" || price === null ? "On request" : formatInr(price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Edit Selected Capsule Variant + 1-click size tools */}
              <div className="rounded-xl border border-line bg-surface p-3">
                {previewVariant && (
                  <div className="grid grid-cols-2 gap-2 pb-3">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[0.625rem] font-medium text-muted">Selected Size / Label</span>
                      <input
                        value={previewVariant.title}
                        onChange={(e) => onPatchVariant(safeVariantIdx, { title: e.target.value })}
                        className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[0.625rem] font-medium text-muted">Selling Price ₹</span>
                      <input
                        type="number"
                        step="0.01"
                        value={previewVariant.price_inr}
                        onChange={(e) => onPatchVariant(safeVariantIdx, { price_inr: e.target.value })}
                        className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[0.625rem] font-medium text-muted">Original MRP ₹</span>
                      <input
                        type="number"
                        step="0.01"
                        value={previewVariant.compare_at_inr}
                        onChange={(e) => onPatchVariant(safeVariantIdx, { compare_at_inr: e.target.value })}
                        placeholder="Optional"
                        className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[0.625rem] font-medium text-muted">Stock</span>
                      <input
                        type="number"
                        value={previewVariant.stock}
                        onChange={(e) => onPatchVariant(safeVariantIdx, { stock: e.target.value })}
                        className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                      />
                    </label>
                  </div>
                )}

                <div className={classNames(previewVariant && "border-t border-line pt-2.5")}>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[0.6875rem] font-medium text-muted">Quick size builder</span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => onAddOption("size")}
                        className="rounded-full border border-line px-2 py-0.5 text-[0.625rem] font-medium hover:bg-subtle"
                      >
                        + Axis
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddOption("color")}
                        className="rounded-full border border-line px-2 py-0.5 text-[0.625rem] font-medium hover:bg-subtle"
                      >
                        + Colour
                      </button>
                      <Button type="button" size="sm" variant="secondary" onClick={onBuildCombinations} className="h-6 rounded-full px-2 text-[0.625rem]">
                        Build
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={onAddSingleVariant} className="h-6 rounded-full px-2 text-[0.625rem]">
                        + Variant
                      </Button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {STANDARD_BOARD_SIZES.map((sz) => {
                      const active = addedSizeLabels.has(sz.label.toLowerCase());
                      return (
                        <button
                          key={sz.label}
                          type="button"
                          onClick={() => onToggleStandardSize(sz)}
                          className={classNames(
                            "rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-medium transition-colors",
                            active
                              ? "border-ink bg-ink text-surface"
                              : "border-line bg-page text-ink-soft hover:border-ink/40"
                          )}
                        >
                          {active ? "✓ " : "+ "}
                          {sz.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                    <input
                      type="number"
                      value={basePrice}
                      onChange={(e) => setBasePrice(e.target.value)}
                      placeholder="Base ₹ for new"
                      aria-label="Base price for new variants"
                      className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                    />
                    <input
                      type="number"
                      value={baseStock}
                      onChange={(e) => setBaseStock(e.target.value)}
                      placeholder="Stock (0)"
                      aria-label="Starting stock"
                      className="h-8 rounded-lg border border-line bg-page px-2 text-caption"
                    />
                    <div className="flex items-center gap-1">
                      <Percent className="size-3 shrink-0 text-muted" aria-hidden />
                      <input
                        type="number"
                        min={0}
                        max={95}
                        value={bulkDiscount}
                        onChange={(e) => setBulkDiscount(e.target.value)}
                        placeholder="Disc %"
                        className="h-8 w-full rounded-lg border border-line bg-page px-2 text-caption"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const pct = Number(bulkDiscount);
                          if (Number.isFinite(pct) && pct > 0 && pct <= 95) onApplyBulkDiscount(pct);
                          else onApplyBulkDiscount(0);
                        }}
                        className="h-8 rounded-full px-2.5 text-[0.6875rem]"
                      >
                        Apply
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Simulated Storefront Pill Buy Actions */}
            <div className="flex flex-col gap-2.5">
              {form.enquiry_only ? (
                <>
                  <div className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-body-sm font-semibold text-onprimary opacity-90">
                    <MessageCircle className="size-4" aria-hidden />
                    Ask on WhatsApp
                  </div>
                  <div className="flex h-12 w-full items-center justify-center rounded-full border border-line-strong bg-surface text-body-sm font-semibold text-ink opacity-90">
                    Send an enquiry
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-body-sm font-semibold text-onprimary opacity-90">
                    Buy Now
                  </div>
                  <div className="flex h-12 w-full items-center justify-center rounded-full border border-line-strong bg-surface text-body-sm font-semibold text-ink opacity-90">
                    Add to cart
                  </div>
                </>
              )}
              <div className="flex items-center justify-between text-caption text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="size-3.5" aria-hidden />
                  Favourite
                </span>
                <span className="underline decoration-line-strong underline-offset-4">
                  {form.enquiry_only ? "Custom quote" : "Bulk or custom quote"}
                </span>
              </div>
            </div>

            {/* Short Description Preview & SEO/Tag Inputs (matches right-column bottom) */}
            <div className="flex flex-col gap-2 pt-1">
              <p className="line-clamp-3 text-body-sm leading-relaxed text-ink/90">
                {form.description.split(/\n{2,}/).find((p) => p.trim())?.trim() ||
                  form.blurb.trim() ||
                  "Short lead description preview appears here once you write Overview below."}
              </p>
              <div className="flex items-center justify-between gap-2 text-caption text-muted">
                <span>
                  {previewVariant ? `SKU: ${previewVariant.sku}` : ""}
                  {form.hsn_code ? `${previewVariant ? " · " : ""}HSN ${form.hsn_code}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMenuTab("details");
                    document.getElementById("studio-details-menu")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="font-medium text-ink underline decoration-line-strong underline-offset-4"
                >
                  View product details
                </button>
              </div>
              <div className="mt-1 grid gap-2 rounded-xl border border-line bg-surface p-2.5">
                <input
                  value={form.blurb}
                  onChange={(e) => setField("blurb", e.target.value)}
                  placeholder="Short one-line SEO & QuickView summary"
                  aria-label="Short summary"
                  className="h-8 rounded-lg border border-line bg-page px-2.5 text-caption text-ink"
                />
                <input
                  value={form.tags}
                  onChange={(e) => setField("tags", e.target.value)}
                  placeholder="Search keywords (comma separated)"
                  aria-label="Search tags"
                  className="h-8 rounded-lg border border-line bg-page px-2.5 text-caption text-ink"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Optional Expanded Options & Full Variants Drawer when requested */}
        {showAllVariantsTable && (
          <div className="mt-6 rounded-2xl border border-line bg-surface p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-h4 font-bold text-ink">Options & All Variant Rows</h3>
              <button type="button" onClick={() => setShowAllVariantsTable(false)} className="text-caption font-medium text-primary hover:underline">
                Collapse
              </button>
            </div>

            {options.length > 0 && (
              <div className="mb-4 flex flex-col gap-3">
                {options.map((o, i) => (
                  <div key={i} className="rounded-xl border border-line bg-page p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto]">
                      <input
                        value={o.name}
                        onChange={(e) => onPatchOption(i, { name: e.target.value })}
                        placeholder="Option name (Size, Colour...)"
                        className="h-9 rounded-lg border border-line bg-surface px-2.5 text-caption font-semibold"
                      />
                      <select
                        value={o.kind}
                        onChange={(e) => onPatchOption(i, { kind: e.target.value as Option["kind"] })}
                        className="h-9 rounded-lg border border-line bg-surface px-2 text-caption"
                      >
                        <option value="size">Size</option>
                        <option value="color">Colour</option>
                        <option value="custom">Custom</option>
                      </select>
                      <Button size="sm" variant="quiet" onClick={() => setOptions(options.filter((_, j) => j !== i))}>
                        Remove
                      </Button>
                    </div>
                    <div className="mt-2 flex flex-col gap-1.5">
                      {o.values.map((v, k) => (
                        <div key={k} className="grid items-center gap-1.5 sm:grid-cols-[1fr_5rem_5rem_7rem_auto]">
                          <input value={v.value} onChange={(e) => onPatchValue(i, k, { value: e.target.value })} className="h-8 rounded-lg border border-line bg-surface px-2 text-caption" />
                          {o.kind === "size" ? (
                            <input type="number" placeholder="W cm" value={String(v.width_cm)} onChange={(e) => onPatchValue(i, k, { width_cm: e.target.value })} className="h-8 rounded-lg border border-line bg-surface px-2 text-caption" />
                          ) : <span />}
                          {o.kind === "size" ? (
                            <input type="number" placeholder="H cm" value={String(v.height_cm)} onChange={(e) => onPatchValue(i, k, { height_cm: e.target.value })} className="h-8 rounded-lg border border-line bg-surface px-2 text-caption" />
                          ) : <span />}
                          <input type="number" placeholder="Price ₹" value={o.priceBy[v.value] ?? ""} onChange={(e) => onPatchOption(i, { priceBy: { ...o.priceBy, [v.value]: e.target.value } })} className="h-8 rounded-lg border border-line bg-surface px-2 text-caption" />
                          <button type="button" onClick={() => onPatchOption(i, { values: o.values.filter((_, m) => m !== k) })} className="px-2 text-muted hover:text-danger">×</button>
                        </div>
                      ))}
                      <form
                        className="mt-1 flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const inp = e.currentTarget.elements.namedItem("v") as HTMLInputElement;
                          onAddValue(i, inp.value);
                          inp.value = "";
                        }}
                      >
                        <input name="v" className="h-8 flex-1 rounded-lg border border-line bg-surface px-2.5 text-caption" placeholder="Add values separated by commas..." />
                        <Button type="submit" size="sm" variant="secondary" className="h-8 rounded-full px-3 text-caption">Add</Button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {variants.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[54rem] border-collapse text-caption">
                  <thead>
                    <tr className="border-b border-line text-left text-[0.6875rem] uppercase text-muted">
                      {["Title", "SKU", "Price ₹", "MRP ₹", "Disc %", "Stock", "Sell", ""].map((h) => (
                        <th key={h} className="px-1.5 py-1.5 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v, i) => {
                      const d = computeDiscountPercent(num(String(v.price_inr)), num(String(v.compare_at_inr)));
                      return (
                        <tr key={v.id ?? i} className="border-b border-line/60">
                          <td className="px-1.5 py-1"><input className="h-8 w-36 rounded border border-line px-1.5" value={v.title} onChange={(e) => onPatchVariant(i, { title: e.target.value })} /></td>
                          <td className="px-1.5 py-1"><input className="h-8 w-40 rounded border border-line px-1.5" value={v.sku} onChange={(e) => onPatchVariant(i, { sku: e.target.value })} /></td>
                          <td className="px-1.5 py-1"><input type="number" className="h-8 w-24 rounded border border-line px-1.5" value={v.price_inr} onChange={(e) => onPatchVariant(i, { price_inr: e.target.value })} /></td>
                          <td className="px-1.5 py-1"><input type="number" className="h-8 w-24 rounded border border-line px-1.5" value={v.compare_at_inr} onChange={(e) => onPatchVariant(i, { compare_at_inr: e.target.value })} /></td>
                          <td className="px-1.5 py-1">
                            <input
                              type="number"
                              min={0}
                              max={95}
                              value={d > 0 ? String(d) : ""}
                              placeholder="0"
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                const pct = raw === "" ? 0 : Number(raw);
                                if (Number.isFinite(pct) && pct >= 0) onPatchVariant(i, onDiscountVariantRow(v, Math.min(95, pct)));
                              }}
                              className="h-8 w-16 rounded border border-line px-1 text-center"
                            />
                          </td>
                          <td className="px-1.5 py-1"><input type="number" className="h-8 w-20 rounded border border-line px-1.5" value={v.stock} onChange={(e) => onPatchVariant(i, { stock: e.target.value })} /></td>
                          <td className="px-1.5 py-1 text-center"><input type="checkbox" checked={v.available} onChange={(e) => onPatchVariant(i, { available: e.target.checked })} /></td>
                          <td className="px-1.5 py-1"><button type="button" onClick={() => setVariants(variants.filter((_, j) => j !== i))} className="text-muted hover:text-danger">Remove</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Storefront Section 3: Unified Horizontal Expandable Menu Bar Mirror (NO lower border) */}
        <section id="studio-details-menu" className="mt-8 border-t border-line">
          <div className="flex items-center gap-1.5 overflow-x-auto py-3 no-scrollbar lg:flex-wrap lg:justify-between lg:gap-x-2 lg:gap-y-1.5 lg:overflow-visible lg:py-4">
            {(
              [
                { id: "details", label: "Product Details & Specifications" },
                { id: "delivery", label: "Delivery, Pickup & GST" },
                { id: "care", label: "Installation & Care" },
                { id: "reviews", label: "Reviews" },
                { id: "showcase", label: `Product Showcase (${aPlusMedia.length})` },
                { id: "compare", label: "Compare & Similar" }
              ] as const
            ).map((tab) => {
              const isOpen = activeMenuTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setActiveMenuTab((prev) => (prev === tab.id ? null : tab.id))}
                  className={classNames(
                    "group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[0.875rem] font-semibold transition-colors",
                    isOpen ? "bg-subtle text-ink" : "text-muted hover:bg-subtle/50 hover:text-ink"
                  )}
                >
                  <span>{tab.label}</span>
                  <ChevronDown
                    className={classNames("size-4 transition-transform duration-200", isOpen ? "rotate-180 text-ink" : "text-muted")}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>

          {activeMenuTab === "details" && (
            <div className="grid gap-8 pb-6 pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
              {/* Left: Overview editor */}
              <div>
                <h3 className="font-display text-lg font-bold text-ink">Overview</h3>
                <p className="mt-0.5 text-caption text-muted">
                  First paragraph appears directly beneath Add to cart; remaining paragraphs & specs appear inside this tab.
                </p>
                <textarea
                  rows={7}
                  value={form.description}
                  onChange={(e) => setField("description", e.target.value)}
                  placeholder="Write a clear overview customers can scan cleanly..."
                  className={classNames(
                    "mt-3 w-full rounded-xl border p-3.5 text-body-sm leading-relaxed text-ink focus:border-primary focus:bg-surface focus:outline-none",
                    form.description.trim() ? "border-line bg-surface" : "border-dashed border-amber-400 bg-amber-50/20"
                  )}
                />
              </div>

              {/* Right: Hairline Specifications + SpecBuilder */}
              <div className="flex flex-col gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-ink">Specifications</h3>
                  <p className="mt-0.5 text-caption text-muted">
                    Core construction fields feed both the product subtitle and the specification table.
                  </p>
                </div>

                <div className="divide-y divide-line border-y border-line text-body-sm">
                  <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-2">
                    <span className="font-medium text-muted">Surface</span>
                    <input
                      value={form.surface}
                      onChange={(e) => setField("surface", e.target.value)}
                      placeholder="e.g. High Gloss Marker HPL / 2 mm Blazer Cloth"
                      className="h-8 rounded-lg border border-transparent bg-transparent px-2 text-caption text-ink focus:border-line-strong focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-2">
                    <span className="font-medium text-muted">Frame</span>
                    <input
                      value={form.frame}
                      onChange={(e) => setField("frame", e.target.value)}
                      placeholder="e.g. Heavy-duty anodized aluminium frame"
                      className="h-8 rounded-lg border border-transparent bg-transparent px-2 text-caption text-ink focus:border-line-strong focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-2">
                    <span className="font-medium text-muted">Corners</span>
                    <input
                      value={form.corners}
                      onChange={(e) => setField("corners", e.target.value)}
                      placeholder="e.g. ABS Dual-Tone corners"
                      className="h-8 rounded-lg border border-transparent bg-transparent px-2 text-caption text-ink focus:border-line-strong focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-2">
                    <span className="font-medium text-muted">Board & Face</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={form.board_type}
                        onChange={(e) => setField("board_type", e.target.value as BoardType)}
                        aria-label="Board type"
                        className="h-8 rounded-lg border border-line bg-surface px-2 text-caption"
                      >
                        <option value="n/a">Not applicable</option>
                        <option value="non-magnetic">Non-magnetic</option>
                        <option value="magnetic">Magnetic</option>
                        <option value="ceramic">Ceramic steel</option>
                      </select>
                      <select
                        value={form.surface_kind}
                        onChange={(e) => setField("surface_kind", e.target.value as SurfaceKind)}
                        aria-label="Surface kind"
                        className="h-8 rounded-lg border border-line bg-surface px-2 text-caption"
                      >
                        <option value="other">Other</option>
                        <option value="marker">Marker (white)</option>
                        <option value="chalk">Chalk</option>
                        <option value="pin-up">Pin-up</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-caption">
                        <input type="checkbox" checked={form.magnetic} onChange={(e) => setField("magnetic", e.target.checked)} />
                        Magnetic
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-caption">
                        <input type="checkbox" checked={form.double_sided} onChange={(e) => setField("double_sided", e.target.checked)} />
                        2-sided
                      </label>
                    </div>
                  </div>
                  {previewVariant && (
                    <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-2 text-caption">
                      <span className="font-medium text-muted">Selected SKU</span>
                      <span className="font-medium text-ink">
                        {formatSizeBadge(previewVariant.title)}
                        {sizeDimPreview ? ` (${sizeDimPreview})` : ""} · {previewVariant.sku}
                      </span>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-line bg-surface p-3.5">
                  <SpecBuilder
                    specs={specs}
                    onChange={setSpecs}
                    presets={presets}
                    onSavePresets={onSavePresets}
                    onApplyTemplateAttributes={onApplyTemplateAttributes}
                    compact
                  />
                </div>
              </div>
            </div>
          )}

          {activeMenuTab === "delivery" && (
            <div className="grid gap-6 pb-6 pt-3 text-body-sm lg:grid-cols-2 lg:gap-10">
              <div className="flex flex-col gap-2.5 text-muted">
                <p className="inline-flex items-center gap-2 text-caption font-medium text-ink">
                  <MapPin className="size-3.5" aria-hidden />
                  Storefront buyers can check their PIN code & Ahmedabad works pickup right here.
                </p>
                <p>
                  <strong className="font-semibold text-ink">GST invoice with HSN:</strong> Buyers see{" "}
                  {form.gst_rate || "12"}% GST{form.hsn_code ? ` · HSN ${form.hsn_code}` : ""} and bulk request link (bulk suggestion at {form.bulk_suggestion_quantity || "5"} units).
                </p>
              </div>
              <div className="grid gap-2.5 rounded-xl border border-line bg-surface p-3.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">GST %</span>
                  <input type="number" step="0.01" value={form.gst_rate} onChange={(e) => setField("gst_rate", e.target.value)} className="h-8 rounded-lg border border-line bg-page px-2 text-caption" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">HSN code</span>
                  <input value={form.hsn_code} onChange={(e) => setField("hsn_code", e.target.value)} className="h-8 rounded-lg border border-line bg-page px-2 text-caption" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Min order qty</span>
                  <input type="number" min={1} value={form.minimum_order_quantity} onChange={(e) => setField("minimum_order_quantity", e.target.value)} className="h-8 rounded-lg border border-line bg-page px-2 text-caption" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Bulk suggestion qty</span>
                  <input type="number" min={1} value={form.bulk_suggestion_quantity} onChange={(e) => setField("bulk_suggestion_quantity", e.target.value)} className="h-8 rounded-lg border border-line bg-page px-2 text-caption" />
                </label>
              </div>
            </div>
          )}

          {activeMenuTab === "care" && (
            <div className="grid gap-6 pb-6 pt-3 text-body-sm text-muted lg:grid-cols-3 lg:gap-8">
              <div>
                <h3 className="pb-1 text-body-sm font-semibold text-ink">Wall mounting</h3>
                <p>Boards up to 4 × 3 ft wall-mount cleanly with anchors; larger spans fix into studs via the frame channel.</p>
              </div>
              <div>
                <h3 className="pb-1 text-body-sm font-semibold text-ink">Surface care</h3>
                <p>Dry eraser first for whiteboards; damp cloth for chalk surfaces. Avoid solvent cleaners.</p>
              </div>
              <div>
                <h3 className="pb-1 text-body-sm font-semibold text-ink">Custom layouts</h3>
                <p>Non-standard dimensions, grids, and split panels are custom-built on confirmation.</p>
              </div>
            </div>
          )}

          {activeMenuTab === "reviews" && (
            <div className="pb-6 pt-3 text-body-sm text-muted">
              <p>
                Verified buyer reviews, rating breakdown, and the borderless Google rating summary appear cleanly in this horizontal tab on the storefront PDP.
              </p>
            </div>
          )}

          {activeMenuTab === "showcase" && (
            <div className="pb-6 pt-3">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-caption text-muted">
                  Wide feature/callout banners visible when buyers open Product Showcase in this horizontal menu.
                </p>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3.5 text-caption font-semibold text-onprimary hover:bg-primary-strong">
                  <UploadCloud className="size-3.5" aria-hidden />
                  {uploadingAPlus ? "Uploading…" : "Upload A+ banners"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    multiple
                    className="sr-only"
                    onChange={(e) => void onUploadImages(e.target.files, "a_plus")}
                  />
                </label>
              </div>
              {aPlusMedia.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong bg-surface p-6 text-center">
                  <Layers className="mx-auto size-6 text-primary/70" aria-hidden />
                  <p className="mt-1.5 text-body-sm font-bold text-ink">Empty A+ Showcase Slot</p>
                  <p className="mx-auto mt-1 max-w-md text-caption text-muted">
                    When banners are added, buyers can expand Product Showcase right from this menu bar.
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-line bg-white">
                  {aPlusMedia.map((m, i) => (
                    <div key={i} className="group relative border-b border-line/60 last:border-b-0">
                      {m.public_id.trim() ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={imageUrl(m.public_id.trim(), { fit: "scale", width: 1600 })}
                          alt={m.alt || `A+ banner ${i + 1}`}
                          className="block h-auto w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-36 items-center justify-center bg-subtle text-caption text-muted">
                          Enter image URL or Cloudinary ID below
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 bg-surface/95 px-3 py-2 text-caption backdrop-blur">
                        <span className="font-semibold text-muted">#{i + 1}</span>
                        <input
                          value={m.public_id}
                          onChange={(e) => setAPlusMedia(aPlusMedia.map((x, j) => (j === i ? { ...x, public_id: e.target.value } : x)))}
                          placeholder="Image link or ID"
                          className="h-7 min-w-[12rem] flex-1 rounded border border-line bg-page px-2 text-caption"
                        />
                        <input
                          value={m.alt}
                          onChange={(e) => setAPlusMedia(aPlusMedia.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                          placeholder="Alt text (optional)"
                          className="h-7 min-w-[10rem] flex-1 rounded border border-line bg-page px-2 text-caption"
                        />
                        <button
                          type="button"
                          disabled={i === 0}
                          onClick={() => i > 0 && setAPlusMedia(aPlusMedia.map((x, j) => (j === i - 1 ? aPlusMedia[i] : j === i ? aPlusMedia[i - 1] : x)))}
                          className="text-muted hover:text-ink disabled:opacity-30"
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          disabled={i === aPlusMedia.length - 1}
                          onClick={() => i < aPlusMedia.length - 1 && setAPlusMedia(aPlusMedia.map((x, j) => (j === i + 1 ? aPlusMedia[i] : j === i ? aPlusMedia[i + 1] : x)))}
                          className="text-muted hover:text-ink disabled:opacity-30"
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          onClick={() => setAPlusMedia(aPlusMedia.filter((_, j) => j !== i))}
                          className="text-danger hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <input
                  value={aPlusLinkInput}
                  onChange={(e) => setAPlusLinkInput(e.target.value)}
                  placeholder="Or paste A+ banner URL / Cloudinary ID"
                  className="h-9 min-w-[14rem] flex-1 rounded-full border border-line bg-surface px-3.5 text-caption"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!aPlusLinkInput.trim()}
                  onClick={() => {
                    setAPlusMedia([...aPlusMedia, { public_id: aPlusLinkInput.trim(), alt: `${form.name || "Product"} showcase` }]);
                    setAPlusLinkInput("");
                  }}
                  className="h-9 rounded-full px-4 text-caption"
                >
                  <Plus className="size-3.5" aria-hidden />
                  Add A+ link
                </Button>
              </div>
            </div>
          )}

          {activeMenuTab === "compare" && (
            <div className="pb-6 pt-3">
              {!id ? (
                <p className="rounded-xl border border-dashed border-line-strong bg-surface p-4 text-caption text-muted">
                  Save the product once to pin custom comparison peers or recommendations. Automatic category fallback is active until then.
                </p>
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  {[
                    {
                      title: "Compare Similar (max 3)",
                      list: compare,
                      setList: setCompare
                    },
                    {
                      title: "You May Also Like (bottom shelf picks)",
                      list: alsoBought,
                      setList: setAlsoBought
                    }
                  ].map((group) => (
                    <div key={group.title} className="rounded-xl border border-line bg-surface p-4">
                      <p className="text-body-sm font-bold text-ink">{group.title}</p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {group.list.map((pid, idx) => {
                          const peer = products.find((p) => p.id === pid);
                          return (
                            <span key={pid} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-page px-3 py-1 text-caption">
                              <span>{idx + 1}. {peer?.name ?? pid}</span>
                              <button
                                type="button"
                                onClick={() => group.setList(group.list.filter((x) => x !== pid))}
                                className="text-muted hover:text-danger"
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                        {group.list.length === 0 && (
                          <span className="text-caption text-muted">Using automatic storefront matches</span>
                        )}
                      </div>
                      <select
                        value=""
                        onChange={(e) => e.target.value && group.list.length < 12 && group.setList([...group.list, e.target.value])}
                        className="mt-3 h-9 w-full rounded-lg border border-line-strong bg-page px-2.5 text-caption"
                      >
                        <option value="">+ Pin product…</option>
                        {otherProducts
                          .filter((p) => !group.list.includes(p.id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
