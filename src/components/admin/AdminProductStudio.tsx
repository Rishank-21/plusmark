"use client";

import { Fragment, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Expand,
  FolderTree,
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
  UploadCloud,
  X
} from "lucide-react";
import { PickerFieldButton } from "@/components/admin/CatalogPickerDrawers";
import { SpecBuilder } from "@/components/admin/SpecBuilder";
import { AmazonBlackLogo, FlipkartBlackLogo, MarketplaceChips } from "@/components/product/MarketplaceChips";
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
import {
  FRAME_TAG_PREFIX,
  canonicalFrameSeries,
  deriveFrameGroupKey,
  parseFrameTag
} from "@/lib/catalog";
import { GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
import { computeDiscountPercent } from "@/lib/discount";
import { classNames, formatInr } from "@/lib/format";
import type { ProductCompareMeta } from "@/lib/compare-meta";
import { localProductImages } from "@/lib/local-assets";
import { extractGoogleDriveId, imageUrl, normalizeMediaInput } from "@/lib/media";
import { swatchHexForColour } from "@/lib/product-colours";
import type { BoardType, SurfaceKind, UsageLevel } from "@/types";

const NOTICE_BOARD_DEFAULT_COLOURS = ["Royal Blue", "Navy Blue", "Green", "Maroon", "Light Grey", "Red"];

function resolveEditorMediaSrc(slug: string, publicId: string, index: number): string | null {
  const id = publicId.trim();
  if (!id) return null;
  if (extractGoogleDriveId(id) || id.startsWith("http://") || id.startsWith("https://") || id.startsWith("/")) {
    return imageUrl(id, { fit: "limit", width: 1000 });
  }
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
  compareMeta,
  setCompareMeta,
  basePrice,
  setBasePrice,
  baseStock,
  setBaseStock,
  bulkDiscount,
  setBulkDiscount,
  uploading,
  uploadingAPlus,
  fetchingMarketplace,
  presets,
  onSavePresets,
  onUploadImages,
  onFetchMarketplacePrice,
  onApplySeriesDefaults,
  onToggleStandardSize,
  onAddOption,
  onPatchOption,
  onAddValue,
  onPatchValue,
  onBuildCombinations,
  onAddSingleVariant,
  onAddCustomSizeVariant,
  onApplyQuickFillPrice,
  onOpenCategoryPicker,
  onOpenCollectionPicker,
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
  products: {
    id: string;
    name: string;
    slug: string;
    category_id?: string;
    series_id?: string | null;
    board_type?: string;
    surface_kind?: string;
    double_sided?: boolean;
    tags?: string[] | null;
  }[];
  compare: string[];
  setCompare: (ids: string[]) => void;
  alsoBought: string[];
  setAlsoBought: (ids: string[]) => void;
  compareMeta: ProductCompareMeta;
  setCompareMeta: (next: ProductCompareMeta) => void;
  basePrice: string;
  setBasePrice: (v: string) => void;
  baseStock: string;
  setBaseStock: (v: string) => void;
  bulkDiscount: string;
  setBulkDiscount: (v: string) => void;
  uploading: boolean;
  uploadingAPlus: boolean;
  fetchingMarketplace?: "amazon" | "flipkart" | null;
  presets: AdminProductPresetsConfig;
  onSavePresets: (next: AdminProductPresetsConfig) => Promise<void>;
  onUploadImages: (files: FileList | null, target: "product" | "a_plus") => Promise<void>;
  onFetchMarketplacePrice?: (kind: "amazon" | "flipkart", overrideUrl?: string) => Promise<number | null>;
  onApplySeriesDefaults: (series: SeriesRecord, includeSizes: boolean) => void;
  onToggleStandardSize: (size: { label: string; width_cm: number; height_cm: number }) => void;
  onAddOption: (kind: Option["kind"]) => void;
  onPatchOption: (i: number, patch: Partial<Option>) => void;
  onAddValue: (i: number, text: string) => void;
  onPatchValue: (i: number, k: number, patch: Partial<Option["values"][number]>) => void;
  onBuildCombinations: () => void;
  onAddSingleVariant: () => void;
  onAddCustomSizeVariant?: (label: string, price: string, stock: string) => void;
  onApplyQuickFillPrice?: (price: string, onlyBlank: boolean) => void;
  onOpenCategoryPicker?: () => void;
  onOpenCollectionPicker?: () => void;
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
  const [showMarketplaceBox, setShowMarketplaceBox] = useState(
    Boolean(form.amazon_url || form.flipkart_url || form.amazon_price_inr || form.flipkart_price_inr)
  );
  const [activeMenuTab, setActiveMenuTab] = useState<"details" | "delivery" | "care" | "reviews" | "showcase" | "compare" | null>("details");
  const [topDrawer, setTopDrawer] = useState<"basics" | "tax" | "sizes" | null>(id ? null : "basics");
  const [customSizeLabel, setCustomSizeLabel] = useState("");
  const [customSizePrice, setCustomSizePrice] = useState("");
  const [customSizeStock, setCustomSizeStock] = useState("");

  const topCategories = categories.filter((c) => !c.parent_id);
  const childCategories = categories.filter((c) => c.parent_id === form.category_id);
  const selectedCategory = topCategories.find((c) => c.id === form.category_id);
  const selectedSeries = seriesList.find((s) => s.id === form.series_id) ?? null;

  const rawTagsList = form.tags
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const explicitFrameOverride = parseFrameTag(rawTagsList);
  const resolvedFrameGroup = deriveFrameGroupKey({
    slug: form.slug,
    name: form.name,
    categoryId: form.category_id,
    boardType: form.board_type,
    surfaceKind: form.surface_kind,
    doubleSided: form.double_sided,
    tags: rawTagsList
  });
  const linkedFrameSiblings = resolvedFrameGroup
    ? products
        .filter((p) => {
          if (p.id === id || p.slug === form.slug) return true;
          const group = deriveFrameGroupKey({
            slug: p.slug,
            name: p.name,
            categoryId: p.category_id,
            boardType: p.board_type,
            surfaceKind: p.surface_kind,
            doubleSided: p.double_sided,
            tags: p.tags
          });
          return group === resolvedFrameGroup;
        })
        .map((p) => {
          const isCurrent = p.id === id || p.slug === form.slug;
          const sid = isCurrent
            ? canonicalFrameSeries(form.series_id, form.slug, form.frame)
            : canonicalFrameSeries(p.series_id, p.slug, null);
          const serObj = seriesList.find((s) => s.id === sid);
          return {
            slug: p.slug,
            name: isCurrent ? form.name || p.name : p.name,
            seriesId: sid,
            seriesLabel: serObj?.name ?? sid ?? p.name,
            isCurrent
          };
        })
        .sort((a, b) => {
          const order = ["metallic-premium", "eco-premium", "deluxe-standard", "eco-regular"];
          const ra = a.seriesId ? order.indexOf(a.seriesId) : 99;
          const rb = b.seriesId ? order.indexOf(b.seriesId) : 99;
          return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb) || a.name.localeCompare(b.name);
        })
    : [];

  const updateFrameOverrideTag = (nextGroup: string) => {
    const clean = nextGroup.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    const withoutFrame = rawTagsList.filter((t) => !t.toLowerCase().startsWith(FRAME_TAG_PREFIX));
    if (clean) withoutFrame.push(`${FRAME_TAG_PREFIX}${clean}`);
    setField("tags", withoutFrame.join(", "));
  };

  const applyNoticeBoardColours = () => {
    const labelText = NOTICE_BOARD_DEFAULT_COLOURS.join(", ");
    const idx = specs.findIndex((s) => /^(?:felt\s+)?colou?rs?$/i.test(s.label.trim()));
    if (idx >= 0) {
      setSpecs(specs.map((s, j) => (j === idx ? { ...s, value: labelText } : s)));
    } else {
      setSpecs([...specs, { label: "Colours", value: labelText }]);
    }
    const hasColorAxis = options.some((o) => o.kind === "color");
    if (!hasColorAxis) {
      setOptions([
        ...options,
        {
          name: "Colour",
          kind: "color",
          priceBy: {},
          values: NOTICE_BOARD_DEFAULT_COLOURS.map((name) => ({
            value: name,
            swatch_hex: swatchHexForColour(name),
            width_cm: "",
            height_cm: ""
          }))
        }
      ]);
    }
  };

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

  const jumpToMenu = (tab: "details" | "delivery" | "care" | "reviews" | "showcase" | "compare") => {
    setActiveMenuTab(tab);
    window.setTimeout(() => {
      document.getElementById("studio-details-menu")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  };

  const readiness = [
    { label: "Title & Category", ok: Boolean(form.name.trim() && form.slug.trim() && form.category_id), onClick: () => setTopDrawer("basics") },
    { label: `Photos (${media.length})`, ok: media.some((m) => m.public_id.trim()), onClick: () => document.getElementById("studio-gallery")?.scrollIntoView({ behavior: "smooth", block: "start" }) },
    { label: `Sizes & Price (${variants.length})`, ok: variants.length > 0, onClick: () => setTopDrawer("sizes") },
    { label: `A+ Banners (${aPlusMedia.length})`, ok: aPlusMedia.length > 0, onClick: () => jumpToMenu("showcase") },
    { label: `Overview & Specs`, ok: Boolean(form.description.trim() && (form.surface.trim() || specs.length > 0)), onClick: () => jumpToMenu("details") }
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
      {/* Studio Quick Setup Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl bg-subtle/50 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="size-4 text-primary" aria-hidden />
            <p className="text-caption font-semibold text-ink">Product Studio</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {readiness.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={classNames(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-medium transition-colors",
                  item.ok
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-surface text-muted hover:text-ink"
                )}
              >
                {item.ok ? <Check className="size-3" aria-hidden /> : <span className="size-1.5 rounded-full bg-amber-400" />}
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setField("published", !form.published)}
            className={classNames(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.6875rem] font-semibold transition-colors",
              form.published
                ? "bg-emerald-50 text-emerald-800"
                : "bg-amber-50 text-amber-900"
            )}
          >
            {form.published ? "● Live" : "○ Draft"}
          </button>
          <button
            type="button"
            onClick={() => setField("featured", !form.featured)}
            className={classNames(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.6875rem] font-semibold transition-colors",
              form.featured
                ? "bg-amber-50 text-amber-900"
                : "bg-surface text-muted hover:text-ink"
            )}
          >
            <Star className={classNames("size-3", form.featured && "fill-current")} aria-hidden />
            Featured
          </button>
          <button
            type="button"
            onClick={() => setTopDrawer((cur) => (cur === "basics" ? null : "basics"))}
            className={classNames(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.6875rem] font-semibold transition-colors",
              topDrawer === "basics" ? "bg-ink text-page" : "bg-surface text-ink hover:bg-hair"
            )}
          >
            Category & SEO
            <ChevronDown className={classNames("size-3 transition-transform", topDrawer === "basics" && "rotate-180")} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setTopDrawer((cur) => (cur === "tax" ? null : "tax"))}
            className={classNames(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.6875rem] font-semibold transition-colors",
              topDrawer === "tax" ? "bg-ink text-page" : "bg-surface text-ink hover:bg-hair"
            )}
          >
            GST {form.gst_rate || "12"}% & HSN
            <ChevronDown className={classNames("size-3 transition-transform", topDrawer === "tax" && "rotate-180")} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setTopDrawer((cur) => (cur === "sizes" ? null : "sizes"))}
            className={classNames(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.6875rem] font-semibold transition-colors",
              topDrawer === "sizes" ? "bg-ink text-page" : "bg-surface text-ink hover:bg-hair"
            )}
          >
            <SlidersHorizontal className="size-3" aria-hidden />
            Sizes ({variants.length})
            <ChevronDown className={classNames("size-3 transition-transform", topDrawer === "sizes" && "rotate-180")} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => jumpToMenu("showcase")}
            className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-[0.6875rem] font-semibold text-primary hover:bg-primary-soft"
          >
            <Layers className="size-3" aria-hidden />
            A+ Showcase ({aPlusMedia.length})
          </button>
        </div>

        {topDrawer === "basics" && (
          <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-2xs">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <PickerFieldButton
                label="Category"
                required
                icon="category"
                valueText={selectedCategory?.name}
                placeholder="Choose category from side panel…"
                badge={selectedCategory?.default_gst_rate ? `${selectedCategory.default_gst_rate}% GST` : null}
                subText={
                  form.subcategory_ids.length > 0
                    ? `${form.subcategory_ids.length} subcategor${form.subcategory_ids.length === 1 ? "y" : "ies"} linked`
                    : childCategories.length > 0
                      ? "Subcategories available"
                      : "Only categories created in Admin → Categories"
                }
                onClick={() => onOpenCategoryPicker?.()}
              />
              <PickerFieldButton
                label="Collection / Series"
                icon="collection"
                valueText={selectedSeries?.name}
                placeholder="Optional: choose collection or series…"
                badge={selectedSeries ? (selectedSeries.kind === "collection" ? "Collection" : "Series") : null}
                subText={selectedSeries?.surface || "Groups products into collections or 4-frame comparison sets"}
                onClick={() => onOpenCollectionPicker?.()}
              />
            </div>

            {selectedSeries && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary-soft/55 px-3.5 py-2.5">
                <span className="text-caption text-ink-soft">
                  Auto-fill specs from <strong>{selectedSeries.name}</strong>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Button type="button" size="sm" variant="secondary" onClick={() => onApplySeriesDefaults(selectedSeries, false)} className="h-7 rounded-full px-3 text-[0.6875rem]">
                    <Sparkles className="size-3 text-primary" aria-hidden />
                    Fill specs
                  </Button>
                  {Boolean(selectedSeries.sizes?.length) && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => onApplySeriesDefaults(selectedSeries, true)} className="h-7 rounded-full px-3 text-[0.6875rem]">
                      Fill specs + sizes
                    </Button>
                  )}
                </div>
              </div>
            )}

            {childCategories.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-page/60 px-3 py-2">
                <span className="mr-1 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">Subcategories:</span>
                {childCategories.map((sub) => {
                  const active = form.subcategory_ids.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => toggleSubcategory(sub.id)}
                      className={classNames(
                        "rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-medium transition-colors",
                        active ? "border-ink bg-ink text-page" : "border-line bg-surface text-ink-soft hover:border-ink/40"
                      )}
                    >
                      {sub.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                  Short Summary (Card &amp; Search Blurb)
                </span>
                <textarea
                  rows={3}
                  value={form.blurb}
                  onChange={(e) => setField("blurb", e.target.value)}
                  placeholder="Write a concise 1–2 line summary shown on shop cards, category pages, and search results..."
                  className="min-h-[5.75rem] w-full rounded-xl border border-line-strong bg-page p-3 text-caption leading-relaxed text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </label>

              <div className="flex flex-col gap-1">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                    Keywords &amp; Search Tags
                  </span>
                  <textarea
                    rows={3}
                    value={form.tags}
                    onChange={(e) => setField("tags", e.target.value)}
                    placeholder="Comma-separated keywords e.g. magnetic whiteboard, office board, wall mounted, coaching"
                    className="min-h-[5.75rem] w-full rounded-xl border border-line-strong bg-page p-3 text-caption leading-relaxed text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                </label>
                {rawTagsList.filter((t) => !t.toLowerCase().startsWith(FRAME_TAG_PREFIX)).length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {rawTagsList
                      .filter((t) => !t.toLowerCase().startsWith(FRAME_TAG_PREFIX))
                      .slice(0, 10)
                      .map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-line bg-subtle px-2 py-0.5 text-[0.6875rem] font-medium text-ink-soft"
                        >
                          {tag}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <details className="rounded-xl border border-line bg-page/65 px-3.5 py-2.5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-caption font-semibold text-ink">
                <span>Advanced &amp; SEO Details (Web Address Slug, Brand &amp; Frame Switcher)</span>
                <span className="text-[0.6875rem] font-normal text-muted">
                  /product/{form.slug || slugify(form.name || "product-name")}
                </span>
              </summary>
              <div className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                      Web Address Slug (Auto)
                    </span>
                    <button
                      type="button"
                      onClick={() => setField("slug", slugify(form.name))}
                      className="text-[0.6875rem] font-medium text-primary hover:underline"
                    >
                      Auto from name
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Link2 className="size-3.5 shrink-0 text-muted" aria-hidden />
                    <input
                      value={form.slug}
                      onChange={(e) => setField("slug", e.target.value)}
                      placeholder="auto-generated-from-name"
                      className="h-9 w-full rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">Brand</span>
                  <input
                    value={form.brand}
                    onChange={(e) => setField("brand", e.target.value)}
                    placeholder="Plusmark"
                    className="h-9 w-full rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                </label>

                <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                        4-Frame Switcher Linking
                      </p>
                      <p className="text-caption text-ink-soft">
                        Auto-links boards sharing Category, Board Type &amp; Surface across Series ({linkedFrameSiblings.length} {linkedFrameSiblings.length === 1 ? "frame" : "frames"} found).
                      </p>
                    </div>
                    <input
                      value={explicitFrameOverride === null ? "off" : explicitFrameOverride ?? ""}
                      onChange={(e) => updateFrameOverrideTag(e.target.value)}
                      placeholder={resolvedFrameGroup || "Auto group or custom key (or 'off')"}
                      aria-label="Frame switcher group override"
                      className="h-8 w-56 rounded-lg border border-line-strong bg-page px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                  </div>
                  {linkedFrameSiblings.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedFrameSiblings.map((sib) => (
                        <span
                          key={sib.slug}
                          className={classNames(
                            "rounded-full px-2.5 py-0.5 text-[0.6875rem] font-medium",
                            sib.isCurrent ? "bg-ink text-page" : "bg-subtle text-ink-soft"
                          )}
                        >
                          {sib.seriesLabel}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </details>
          </div>
        )}

        {topDrawer === "tax" && (
          <div className="grid gap-3 rounded-2xl border border-line bg-surface p-4 text-caption shadow-2xs sm:grid-cols-3 lg:grid-cols-6">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-[0.6875rem] font-medium text-muted">Selling mode</span>
              <select
                value={form.price_mode}
                onChange={(e) => setField("price_mode", e.target.value)}
                className="h-9 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
              >
                <option value="fixed">Online at listed prices</option>
                <option value="on_request">Price on request</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.6875rem] font-medium text-muted">GST %</span>
              <input type="number" step="0.01" value={form.gst_rate} onChange={(e) => setField("gst_rate", e.target.value)} className="h-9 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.6875rem] font-medium text-muted">HSN code</span>
              <input value={form.hsn_code} onChange={(e) => setField("hsn_code", e.target.value)} placeholder="96100000" className="h-9 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.6875rem] font-medium text-muted">Min qty</span>
              <input type="number" min={1} value={form.minimum_order_quantity} onChange={(e) => setField("minimum_order_quantity", e.target.value)} className="h-9 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[0.6875rem] font-medium text-muted">Bulk quote at</span>
              <input type="number" min={1} value={form.bulk_suggestion_quantity} onChange={(e) => setField("bulk_suggestion_quantity", e.target.value)} className="h-9 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none" />
            </label>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-3 lg:col-span-6">
              <label className="flex items-center gap-2 text-caption text-ink-soft">
                <input type="checkbox" checked={form.enquiry_only} onChange={(e) => setField("enquiry_only", e.target.checked)} className="accent-[var(--color-primary,#4f46e5)]" />
                Enquiry only (hide Buy/Cart)
              </label>
              <label className="flex items-center gap-2 text-caption text-ink-soft">
                <input type="checkbox" checked={form.needs_data} onChange={(e) => setField("needs_data", e.target.checked)} className="accent-[var(--color-primary,#4f46e5)]" />
                Flag as needs data
              </label>
            </div>
          </div>
        )}

        {topDrawer === "sizes" && (
          <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-caption font-semibold text-ink">Board Sizes &amp; Selling Prices (Single Unit)</span>
                <p className="text-[0.75rem] text-muted">
                  Click standard board sizes below to add/remove them immediately, then enter each size&apos;s Selling Price directly.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => onAddOption("color")} className="rounded-full border border-line bg-page px-3 py-1 text-[0.6875rem] font-medium hover:border-ink/40">
                  + Colour Axis
                </button>
                <button type="button" onClick={applyNoticeBoardColours} className="rounded-full border border-line bg-page px-3 py-1 text-[0.6875rem] font-medium text-primary hover:border-primary">
                  + Notice Felt Colours
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllVariantsTable((v) => !v)}
                  className="rounded-full border border-primary/30 bg-primary-soft/70 px-3 py-1 text-[0.6875rem] font-semibold text-primary"
                >
                  {showAllVariantsTable ? "Hide table" : `All Rows (${variants.length})`}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STANDARD_BOARD_SIZES.map((sz) => {
                const active = addedSizeLabels.has(sz.label.toLowerCase());
                return (
                  <button
                    key={sz.label}
                    type="button"
                    onClick={() => onToggleStandardSize(sz)}
                    className={classNames(
                      "rounded-full border px-3 py-1 text-[0.6875rem] font-medium transition-colors",
                      active ? "border-ink bg-ink text-page" : "border-line bg-page text-ink-soft hover:border-ink/40"
                    )}
                  >
                    {active ? "✓ " : "+ "}
                    {sz.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-page/60 p-3">
                <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                  Add Custom Size Directly
                </span>
                <div className="grid gap-2 sm:grid-cols-[1fr_7.5rem_5.5rem_auto]">
                  <input
                    value={customSizeLabel}
                    onChange={(e) => setCustomSizeLabel(e.target.value)}
                    placeholder="e.g. 5 x 4 ft or 150 x 120 cm"
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={customSizePrice}
                    onChange={(e) => setCustomSizePrice(e.target.value)}
                    placeholder="Price ₹"
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    value={customSizeStock}
                    onChange={(e) => setCustomSizeStock(e.target.value)}
                    placeholder={baseStock || "10"}
                    className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const lbl = customSizeLabel.trim();
                      if (!lbl) {
                        onAddSingleVariant();
                        return;
                      }
                      onAddCustomSizeVariant?.(lbl, customSizePrice, customSizeStock || baseStock);
                      setCustomSizeLabel("");
                      setCustomSizePrice("");
                    }}
                    className="h-9 rounded-full px-4 text-caption"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Add
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2 rounded-xl border border-line bg-page/60 p-3">
                <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                  Quick Fill Prices &amp; Bulk Discount
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    value={basePrice}
                    onChange={(e) => setBasePrice(e.target.value)}
                    placeholder="Quick price ₹"
                    className="h-9 w-28 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => onApplyQuickFillPrice?.(basePrice, true)}
                    className="h-9 rounded-full border border-line bg-surface px-3 text-[0.6875rem]"
                  >
                    Fill blanks
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => onApplyQuickFillPrice?.(basePrice, false)}
                    className="h-9 rounded-full border border-line bg-surface px-3 text-[0.6875rem]"
                  >
                    Set all
                  </Button>
                  <input
                    type="number"
                    value={baseStock}
                    onChange={(e) => setBaseStock(e.target.value)}
                    placeholder="Default stock"
                    title="Default stock for newly clicked sizes"
                    className="h-9 w-24 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none"
                  />
                  <div className="flex items-center gap-1">
                    <Percent className="size-3.5 shrink-0 text-muted" aria-hidden />
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={bulkDiscount}
                      onChange={(e) => setBulkDiscount(e.target.value)}
                      placeholder="Disc %"
                      className="h-9 w-20 rounded-xl border border-line-strong bg-surface px-2 text-caption text-ink focus:border-primary focus:outline-none"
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
                      className="h-9 rounded-full border border-line bg-surface px-3 text-[0.6875rem]"
                    >
                      Apply
                    </Button>
                  </div>
                  {options.filter((o) => o.kind !== "size" && o.values.length > 0).length > 0 && (
                    <Button type="button" size="sm" variant="secondary" onClick={onBuildCombinations} className="h-9 rounded-full border border-line bg-surface px-3 text-[0.6875rem]">
                      Combine axes
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Storefront PDP Visual Canvas (Borderless 1:1 Match with Live Storefront) */}
      <div className="overflow-hidden rounded-2xl bg-page py-2 sm:py-4">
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
          <div id="studio-gallery" className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.07em] text-muted">
                1. Gallery Photos (Hover / click thumbs to switch)
              </span>
              <span className="text-[0.6875rem] text-muted">1st photo = Shop card cover</span>
            </div>

            {media.length === 0 ? (
              <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-2xl bg-subtle/45 p-6 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-surface text-primary">
                  <ImagePlus className="size-6" aria-hidden />
                </div>
                <p className="mt-3 text-body-sm font-bold text-ink">Product photos</p>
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
                            referrerPolicy="no-referrer"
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
                        referrerPolicy="no-referrer"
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
                        setMedia(
                          media.map((m, i) =>
                            i === safePhotoIdx ? { ...m, public_id: normalizeMediaInput(e.target.value) } : m
                          )
                        )
                      }
                      aria-label="Selected photo URL, Google Drive link, or ID"
                      className="h-8 rounded-xl border-0 bg-subtle/50 px-3 text-[0.6875rem] text-muted focus:bg-subtle focus:text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Add / Upload Controls under gallery */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-subtle/45 p-2.5">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-surface px-3.5 text-caption font-semibold text-ink hover:bg-hair">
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
              <div className="flex min-w-[10rem] flex-1 items-center gap-1.5">
                <input
                  value={photoLinkInput}
                  onChange={(e) => setPhotoLinkInput(e.target.value)}
                  placeholder="Paste Google Drive share link, image URL, or ID"
                  className="h-8 w-full rounded-full border-0 bg-surface px-3.5 text-[0.6875rem] focus:outline-none focus:ring-2 focus:ring-ink/15"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!photoLinkInput.trim()}
                  onClick={() => {
                    const clean = normalizeMediaInput(photoLinkInput);
                    if (!clean) return;
                    setMedia([...media, { public_id: clean, alt: form.name, source: "product" }]);
                    setActivePhotoIdx(media.length);
                    setPhotoLinkInput("");
                  }}
                  className="h-8 rounded-full !border-0 !bg-surface px-3.5 text-caption"
                >
                  Add
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                value={form.video_id}
                onChange={(e) => setField("video_id", e.target.value)}
                placeholder="Video ID (optional)"
                aria-label="Video id"
                className="h-8 w-full rounded-xl border-0 bg-subtle/45 px-3 text-caption text-ink placeholder:text-muted/70 focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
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
                placeholder="Enter product name"
                className={classNames(
                  "w-full rounded-xl border px-3 py-1.5 font-display text-[1.5rem] font-bold leading-[1.2] tracking-[-0.015em] text-ink placeholder:text-muted/50 focus:border-primary focus:outline-none sm:text-[1.75rem]",
                  form.name.trim() ? "border-line-strong bg-surface" : "border-amber-300 bg-amber-50/50"
                )}
              />
              <p className="text-body-sm leading-snug text-muted">
                {[form.surface, form.frame].map((item) => item?.trim()).filter(Boolean).join(" · ") ||
                  selectedCategory?.name ||
                  "Surface & frame subtitle"}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => (onOpenCategoryPicker ? onOpenCategoryPicker() : setTopDrawer("basics"))}
                  className={classNames(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-caption font-medium transition-colors",
                    selectedCategory
                      ? "border-line-strong bg-surface text-ink hover:border-primary"
                      : "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500"
                  )}
                >
                  <FolderTree className="size-3.5 text-primary" aria-hidden />
                  {selectedCategory ? `Category: ${selectedCategory.name}` : "+ Choose category"}
                </button>
                <button
                  type="button"
                  onClick={() => (onOpenCollectionPicker ? onOpenCollectionPicker() : setTopDrawer("basics"))}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-caption font-medium text-ink-soft transition-colors hover:border-primary hover:text-ink"
                >
                  <Layers className="size-3.5 text-muted" aria-hidden />
                  {selectedSeries ? `${selectedSeries.kind === "collection" ? "Collection" : "Series"}: ${selectedSeries.name}` : "+ Collection"}
                </button>
              </div>
            </div>

            {/* Unified Price Display (matches storefront + GST & Prominent Discount) */}
            <div className="flex flex-col gap-1.5">
              {form.enquiry_only || form.price_mode === "on_request" || previewPrice === null ? (
                <div>
                  <p className="font-display text-[1.375rem] font-bold text-ink">Price on request</p>
                  <p className="text-caption text-muted">Quoted for your size & quantity · Custom sizes available</p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    <span className="tabular font-display text-[1.625rem] font-bold leading-none text-ink sm:text-[1.75rem]">
                      {formatInr(previewPrice)}
                    </span>
                    <span className="text-caption font-medium text-muted sm:text-body-sm">
                      {PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"}
                    </span>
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
                </>
              )}

              {/* Live Marketplace Cylindrical Chips Mirror + Link Fetch Controls */}
              <MarketplaceChips
                amazonUrl={form.amazon_url || null}
                amazonPriceInr={num(form.amazon_price_inr)}
                flipkartUrl={form.flipkart_url || null}
                flipkartPriceInr={num(form.flipkart_price_inr)}
              />

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowMarketplaceBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-subtle/80 px-3 py-1 text-[0.6875rem] font-semibold text-ink transition-colors hover:bg-subtle"
                >
                  <Link2 className="size-3" aria-hidden />
                  Amazon &amp; Flipkart links
                  <ChevronDown className={classNames("size-3 transition-transform", showMarketplaceBox && "rotate-180")} aria-hidden />
                </button>
              </div>

              {showMarketplaceBox && (
                <div className="mt-1 flex flex-col gap-2.5 rounded-2xl bg-subtle/50 p-3">
                  {/* Amazon Row */}
                  <div className="grid items-center gap-2 sm:grid-cols-[1fr_7rem_auto]">
                    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-line-strong bg-surface px-2.5">
                      <AmazonBlackLogo className="size-4 shrink-0 text-ink" />
                      <input
                        type="url"
                        value={form.amazon_url}
                        onChange={(e) => setField("amazon_url", e.target.value)}
                        onBlur={() => {
                          if (form.amazon_url.trim() && !form.amazon_price_inr.trim()) {
                            void onFetchMarketplacePrice?.("amazon", form.amazon_url);
                          }
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData.getData("text").trim();
                          if (/amazon\.in|amzn\.in|a\.co/i.test(pasted)) {
                            window.setTimeout(() => void onFetchMarketplacePrice?.("amazon", pasted), 40);
                          }
                        }}
                        placeholder="Paste https://amazon.in/... link"
                        aria-label="Amazon product link"
                        className="h-9 min-w-0 flex-1 border-0 bg-transparent text-caption text-ink focus:outline-none"
                      />
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      value={form.amazon_price_inr}
                      onChange={(e) => setField("amazon_price_inr", e.target.value)}
                      placeholder="Price ₹"
                      aria-label="Amazon price INR"
                      className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={fetchingMarketplace === "amazon"}
                      disabled={!form.amazon_url.trim() || Boolean(fetchingMarketplace)}
                      onClick={() => void onFetchMarketplacePrice?.("amazon")}
                      className="h-9 rounded-full border border-line bg-surface px-3 text-caption !text-ink hover:!bg-hair"
                    >
                      Fetch
                    </Button>
                  </div>

                  {/* Flipkart Row */}
                  <div className="grid items-center gap-2 sm:grid-cols-[1fr_7rem_auto]">
                    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-line-strong bg-surface px-2.5">
                      <FlipkartBlackLogo className="size-4 shrink-0 text-ink" />
                      <input
                        type="url"
                        value={form.flipkart_url}
                        onChange={(e) => setField("flipkart_url", e.target.value)}
                        onBlur={() => {
                          if (form.flipkart_url.trim() && !form.flipkart_price_inr.trim()) {
                            void onFetchMarketplacePrice?.("flipkart", form.flipkart_url);
                          }
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData.getData("text").trim();
                          if (/flipkart\.com/i.test(pasted)) {
                            window.setTimeout(() => void onFetchMarketplacePrice?.("flipkart", pasted), 40);
                          }
                        }}
                        placeholder="Paste https://flipkart.com/... link"
                        aria-label="Flipkart product link"
                        className="h-9 min-w-0 flex-1 border-0 bg-transparent text-caption text-ink focus:outline-none"
                      />
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      value={form.flipkart_price_inr}
                      onChange={(e) => setField("flipkart_price_inr", e.target.value)}
                      placeholder="Price ₹"
                      aria-label="Flipkart price INR"
                      className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={fetchingMarketplace === "flipkart"}
                      disabled={!form.flipkart_url.trim() || Boolean(fetchingMarketplace)}
                      onClick={() => void onFetchMarketplacePrice?.("flipkart")}
                      className="h-9 rounded-full border border-line bg-surface px-3 text-caption !text-ink hover:!bg-hair"
                    >
                      Fetch
                    </Button>
                  </div>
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
                    onClick={() => setTopDrawer((cur) => (cur === "sizes" ? null : "sizes"))}
                    className="inline-flex items-center gap-1 rounded-full bg-subtle px-3 py-1 text-[0.6875rem] font-semibold text-primary hover:bg-primary-soft"
                  >
                    <SlidersHorizontal className="size-3" aria-hidden />
                    Edit all ({variants.length})
                  </button>
                </div>
              </div>

              {variants.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setTopDrawer("sizes")}
                  className="rounded-2xl bg-subtle/50 p-4 text-center transition-colors hover:bg-subtle"
                >
                  <p className="text-caption font-semibold text-ink">No sizes yet</p>
                  <p className="mt-0.5 text-[0.6875rem] text-muted">Add board sizes &amp; pricing</p>
                </button>
              ) : (
                <div className={variants.length <= 1 ? "flex flex-wrap gap-2" : variants.length === 2 ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-3"}>
                  {variants.map((v, idx) => {
                    const selected = safeVariantIdx === idx;
                    const price = num(String(v.price_inr));
                    const removeSizeChip = () => {
                      const remaining = variants.filter((_, j) => j !== idx);
                      setVariants(remaining);
                      const removedSizeLabel = (v.options?.Size ?? v.title ?? "").trim().toLowerCase();
                      if (removedSizeLabel) {
                        const stillUsed = remaining.some(
                          (item) => (item.options?.Size ?? item.title ?? "").trim().toLowerCase() === removedSizeLabel
                        );
                        if (!stillUsed) {
                          setOptions(
                            options.map((opt) =>
                              opt.kind === "size"
                                ? {
                                    ...opt,
                                    values: opt.values.filter((ov) => ov.value.trim().toLowerCase() !== removedSizeLabel)
                                  }
                                : opt
                            )
                          );
                        }
                      }
                      if (safeVariantIdx === idx) {
                        setActiveVariantIdx(Math.min(idx, Math.max(0, remaining.length - 1)));
                      } else if (safeVariantIdx > idx) {
                        setActiveVariantIdx(safeVariantIdx - 1);
                      }
                    };
                    return (
                      <div
                        key={v.id ?? `${v.sku}-${idx}`}
                        className={classNames("group relative", variants.length <= 1 && "min-w-[8.5rem]")}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveVariantIdx(idx)}
                          className={classNames(
                            "flex min-h-[3rem] w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-5 py-2 text-center transition-colors",
                            selected
                              ? "bg-ink text-page"
                              : "bg-subtle/60 text-ink hover:bg-subtle",
                            !v.available && "opacity-50 line-through"
                          )}
                        >
                          <span className="flex max-w-full items-center justify-center gap-1 text-[0.8125rem] font-medium leading-tight">
                            <span className="truncate">{formatSizeBadge(v.title)}</span>
                            {selected && <Check className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden />}
                          </span>
                          <span className={classNames("tabular text-[0.6875rem] leading-tight", selected ? "text-page/80" : "text-muted")}>
                            {form.price_mode === "on_request" || price === null ? "On request" : formatInr(price)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={removeSizeChip}
                          aria-label={`Remove size ${formatSizeBadge(v.title)}`}
                          title={`Remove ${formatSizeBadge(v.title)}`}
                          className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-surface text-muted shadow-sm transition-colors hover:bg-danger hover:text-onprimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/50"
                        >
                          <X className="size-3" strokeWidth={2.5} aria-hidden />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {previewVariant && (
                <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-line bg-surface p-3.5 shadow-2xs sm:grid-cols-6">
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[0.625rem] font-medium text-muted">Size</span>
                    <input
                      value={previewVariant.title}
                      onChange={(e) => onPatchVariant(safeVariantIdx, { title: e.target.value })}
                      className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[0.625rem] font-medium text-muted">SKU</span>
                    <input
                      value={previewVariant.sku}
                      onChange={(e) => onPatchVariant(safeVariantIdx, { sku: e.target.value })}
                      className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[0.625rem] font-medium text-muted">Weight (g)</span>
                    <input
                      type="number"
                      value={String(previewVariant.weight_g)}
                      onChange={(e) => onPatchVariant(safeVariantIdx, { weight_g: e.target.value })}
                      placeholder="grams"
                      className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[0.625rem] font-medium text-muted">Selling Price ₹ ({PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"})</span>
                    <input
                      type="number"
                      step="0.01"
                      value={previewVariant.price_inr}
                      onChange={(e) => onPatchVariant(safeVariantIdx, { price_inr: e.target.value })}
                      className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[0.625rem] font-medium text-muted">M.R.P. ₹</span>
                    <input
                      type="number"
                      step="0.01"
                      value={previewVariant.compare_at_inr}
                      onChange={(e) => onPatchVariant(safeVariantIdx, { compare_at_inr: e.target.value })}
                      placeholder="None"
                      className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[0.625rem] font-medium text-muted">Disc %</span>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={previewDiscPct > 0 ? String(previewDiscPct) : ""}
                      placeholder="0"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const pct = raw === "" ? 0 : Number(raw);
                        if (Number.isFinite(pct) && pct >= 0) {
                          onPatchVariant(safeVariantIdx, onDiscountVariantRow(previewVariant, Math.min(95, pct)));
                        }
                      }}
                      className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[0.625rem] font-medium text-muted">Stock</span>
                    <input
                      type="number"
                      value={previewVariant.stock}
                      onChange={(e) => onPatchVariant(safeVariantIdx, { stock: e.target.value })}
                      className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {linkedFrameSiblings.length > 1 && (
                <div className="pt-0.5" aria-label="Linked 4-frame switcher preview">
                  <div className="flex items-center justify-between gap-2 pb-1.5">
                    <p className="text-body-sm">
                      <span className="font-medium text-ink">Frame</span>
                      {selectedSeries && <span className="text-muted"> · {selectedSeries.name}</span>}
                    </p>
                    <button
                      type="button"
                      onClick={() => setTopDrawer("basics")}
                      className="text-[0.6875rem] font-medium text-primary hover:underline"
                    >
                      Configure group
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {linkedFrameSiblings.map((sib) => (
                      <span
                        key={sib.slug}
                        className={classNames(
                          "inline-flex items-center rounded-full px-3 py-1 text-[0.75rem] font-medium",
                          sib.isCurrent ? "bg-ink text-page" : "bg-subtle/60 text-ink-soft"
                        )}
                      >
                        {sib.seriesLabel}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Simulated Storefront Pill Buy Actions */}
            <div className="flex flex-col gap-2.5">
              {form.enquiry_only ? (
                <>
                  <div className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-body-sm font-semibold text-onprimary opacity-90">
                    <MessageCircle className="size-4" aria-hidden />
                    Ask on WhatsApp
                  </div>
                  <div className="flex h-12 w-full items-center justify-center rounded-full bg-subtle text-body-sm font-semibold text-ink opacity-90">
                    Send an enquiry
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-body-sm font-semibold text-onprimary opacity-90">
                    Buy Now
                  </div>
                  <div className="flex h-12 w-full items-center justify-center rounded-full bg-subtle text-body-sm font-semibold text-ink opacity-90">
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

            {/* Short Description Preview (matches right-column bottom) */}
            <div className="flex flex-col gap-2 pt-1">
              <p className="line-clamp-3 text-body-sm leading-relaxed text-ink/90">
                {form.description.split(/\n{2,}/).find((p) => p.trim())?.trim() ||
                  form.blurb.trim() ||
                  "Write the product Overview in Product Details & Specifications below."}
              </p>
              <div className="flex items-center justify-between gap-2 text-caption text-muted">
                <span>
                  {previewVariant ? `SKU: ${previewVariant.sku}` : ""}
                  {form.hsn_code ? `${previewVariant ? " · " : ""}HSN ${form.hsn_code}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToMenu("details")}
                  className="font-medium text-ink underline decoration-line-strong underline-offset-4"
                >
                  View product details
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Optional Expanded Options & Full Variants Drawer when requested */}
        {showAllVariantsTable && (
          <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-2xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-h4 font-bold text-ink">All Size Variants &amp; Direct Pricing</h3>
              <button type="button" onClick={() => setShowAllVariantsTable(false)} className="text-caption font-medium text-primary hover:underline">
                Collapse
              </button>
            </div>

            {options.length > 0 && (
              <div className="mb-4 flex flex-col gap-3">
                {options.map((o, i) => (
                  <div key={i} className="rounded-2xl border border-line bg-page/55 p-3.5">
                    <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto]">
                      <input
                        value={o.name}
                        onChange={(e) => onPatchOption(i, { name: e.target.value })}
                        placeholder="Option name (Size, Colour...)"
                        className="h-9 rounded-xl border border-line-strong bg-surface px-2.5 text-caption font-semibold"
                      />
                      <select
                        value={o.kind}
                        onChange={(e) => onPatchOption(i, { kind: e.target.value as Option["kind"] })}
                        className="h-9 rounded-xl border border-line-strong bg-surface px-2 text-caption"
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
                          <input value={v.value} onChange={(e) => onPatchValue(i, k, { value: e.target.value })} className="h-8 rounded-xl border border-line-strong bg-surface px-2 text-caption" />
                          {o.kind === "size" ? (
                            <input type="number" placeholder="W cm" value={String(v.width_cm)} onChange={(e) => onPatchValue(i, k, { width_cm: e.target.value })} className="h-8 rounded-xl border border-line-strong bg-surface px-2 text-caption" />
                          ) : <span />}
                          {o.kind === "size" ? (
                            <input type="number" placeholder="H cm" value={String(v.height_cm)} onChange={(e) => onPatchValue(i, k, { height_cm: e.target.value })} className="h-8 rounded-xl border border-line-strong bg-surface px-2 text-caption" />
                          ) : <span />}
                          <input type="number" placeholder="Price ₹" value={o.priceBy[v.value] ?? ""} onChange={(e) => onPatchOption(i, { priceBy: { ...o.priceBy, [v.value]: e.target.value } })} className="h-8 rounded-xl border border-line-strong bg-surface px-2 text-caption" />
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
                        <input name="v" className="h-8 flex-1 rounded-xl border border-line-strong bg-surface px-2.5 text-caption" placeholder="Add values separated by commas..." />
                        <Button type="submit" size="sm" variant="secondary" className="h-8 rounded-full border border-line bg-surface px-3 text-caption">Add</Button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {variants.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-line bg-page p-2">
                <table className="w-full min-w-[54rem] border-collapse text-caption">
                  <thead>
                    <tr className="border-b border-line text-left text-[0.6875rem] uppercase text-muted">
                      {["Title", "SKU", `Selling ₹ (${PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"})`, "MRP ₹", "Disc %", "Wt (g)", "Stock", "Sell", ""].map((h) => (
                        <th key={h} className="px-1.5 py-2 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {variants.map((v, i) => {
                      const d = computeDiscountPercent(num(String(v.price_inr)), num(String(v.compare_at_inr)));
                      return (
                        <tr key={v.id ?? i}>
                          <td className="px-1.5 py-1.5"><input className="h-8 w-36 rounded-lg border border-line-strong bg-surface px-2" value={v.title} onChange={(e) => onPatchVariant(i, { title: e.target.value })} /></td>
                          <td className="px-1.5 py-1.5"><input className="h-8 w-40 rounded-lg border border-line-strong bg-surface px-2" value={v.sku} onChange={(e) => onPatchVariant(i, { sku: e.target.value })} /></td>
                          <td className="px-1.5 py-1.5"><input type="number" className="h-8 w-24 rounded-lg border border-line-strong bg-surface px-2" value={v.price_inr} onChange={(e) => onPatchVariant(i, { price_inr: e.target.value })} /></td>
                          <td className="px-1.5 py-1.5"><input type="number" className="h-8 w-24 rounded-lg border border-line-strong bg-surface px-2" value={v.compare_at_inr} onChange={(e) => onPatchVariant(i, { compare_at_inr: e.target.value })} /></td>
                          <td className="px-1.5 py-1.5">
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
                              className="h-8 w-16 rounded-lg border border-line-strong bg-surface px-1 text-center"
                            />
                          </td>
                          <td className="px-1.5 py-1.5"><input type="number" className="h-8 w-20 rounded-lg border border-line-strong bg-surface px-2" placeholder="g" value={String(v.weight_g)} onChange={(e) => onPatchVariant(i, { weight_g: e.target.value })} /></td>
                          <td className="px-1.5 py-1.5"><input type="number" className="h-8 w-20 rounded-lg border border-line-strong bg-surface px-2" value={v.stock} onChange={(e) => onPatchVariant(i, { stock: e.target.value })} /></td>
                          <td className="px-1.5 py-1.5 text-center"><input type="checkbox" checked={v.available} onChange={(e) => onPatchVariant(i, { available: e.target.checked })} /></td>
                          <td className="px-1.5 py-1.5"><button type="button" onClick={() => setVariants(variants.filter((_, j) => j !== i))} className="text-muted hover:text-danger">Remove</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Storefront Section 3: Responsive Details Menu Mirror (Vertical on phone, borderless Horizontal on desktop) */}
        <section id="studio-details-menu" className="mt-8">
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-2 lg:gap-y-1.5 lg:py-3">
            {(
              [
                {
                  id: "details" as const,
                  label: "Product Details & Specifications",
                  content: (
                    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
                      <div>
                        <h3 className="font-display text-lg font-bold text-ink">Overview</h3>
                        <p className="mt-0.5 text-caption text-muted">
                          First paragraph appears directly beneath Add to cart; remaining paragraphs & specs appear inside this tab.
                        </p>
                        <textarea
                          rows={8}
                          value={form.description}
                          onChange={(e) => setField("description", e.target.value)}
                          placeholder="Write detailed product description, features, room usage, and benefits..."
                          className={classNames(
                            "mt-3 min-h-[12rem] w-full rounded-2xl border p-4 text-body-sm leading-relaxed text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15",
                            form.description.trim() ? "border-line-strong bg-surface" : "border-amber-300 bg-amber-50/50"
                          )}
                        />
                      </div>

                      <div className="flex flex-col gap-4">
                        <h3 className="font-display text-lg font-bold text-ink">Specifications</h3>

                        <div className="rounded-2xl border border-line bg-surface p-4 text-body-sm">
                          <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-1.5">
                            <span className="font-medium text-muted">Surface</span>
                            <input
                              value={form.surface}
                              onChange={(e) => setField("surface", e.target.value)}
                              placeholder="e.g. High Gloss Marker HPL"
                              className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                            />
                          </div>
                          <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-1.5">
                            <span className="font-medium text-muted">Frame</span>
                            <input
                              value={form.frame}
                              onChange={(e) => setField("frame", e.target.value)}
                              placeholder="e.g. Anodized aluminium"
                              className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                            />
                          </div>
                          <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-1.5">
                            <span className="font-medium text-muted">Corners</span>
                            <input
                              value={form.corners}
                              onChange={(e) => setField("corners", e.target.value)}
                              placeholder="e.g. ABS Dual-Tone"
                              className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                            />
                          </div>
                          <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 py-1.5">
                            <span className="font-medium text-muted">Board & Face</span>
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={form.board_type}
                                onChange={(e) => setField("board_type", e.target.value as BoardType)}
                                aria-label="Board type"
                                className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption"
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
                                className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption"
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
                            <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 pt-1.5 text-caption">
                              <span className="font-medium text-muted">Selected SKU</span>
                              <span className="font-medium text-ink">
                                {formatSizeBadge(previewVariant.title)}
                                {sizeDimPreview ? ` (${sizeDimPreview})` : ""} · {previewVariant.sku}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl border border-line bg-surface p-4">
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
                  )
                },
                {
                  id: "delivery" as const,
                  label: "Delivery, Pickup & GST",
                  content: (
                    <div className="grid gap-6 text-body-sm lg:grid-cols-2 lg:gap-10">
                      <div className="flex flex-col gap-2 text-muted">
                        <p className="inline-flex items-center gap-2 text-caption font-medium text-ink">
                          <MapPin className="size-3.5" aria-hidden />
                          PIN delivery &amp; Ahmedabad works pickup
                        </p>
                        <p>
                          GST {form.gst_rate || "12"}%{form.hsn_code ? ` · HSN ${form.hsn_code}` : ""} (bulk at {form.bulk_suggestion_quantity || "5"} units)
                        </p>
                      </div>
                      <div className="grid gap-2.5 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[0.6875rem] font-medium text-muted">GST %</span>
                          <input type="number" step="0.01" value={form.gst_rate} onChange={(e) => setField("gst_rate", e.target.value)} className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption" />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[0.6875rem] font-medium text-muted">HSN code</span>
                          <input value={form.hsn_code} onChange={(e) => setField("hsn_code", e.target.value)} className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption" />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[0.6875rem] font-medium text-muted">Min order qty</span>
                          <input type="number" min={1} value={form.minimum_order_quantity} onChange={(e) => setField("minimum_order_quantity", e.target.value)} className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption" />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[0.6875rem] font-medium text-muted">Bulk suggestion qty</span>
                          <input type="number" min={1} value={form.bulk_suggestion_quantity} onChange={(e) => setField("bulk_suggestion_quantity", e.target.value)} className="h-8 rounded-xl border border-line-strong bg-page px-2.5 text-caption" />
                        </label>
                      </div>
                    </div>
                  )
                },
                {
                  id: "care" as const,
                  label: "Installation & Care",
                  content: (
                    <div className="grid gap-6 text-body-sm text-muted lg:grid-cols-3 lg:gap-8">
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
                  )
                },
                {
                  id: "reviews" as const,
                  label: "Reviews",
                  content: (
                    <div className="text-body-sm text-muted">
                      <p>
                        Verified buyer reviews, rating breakdown, and the borderless Google rating summary appear cleanly in this tab on the storefront PDP.
                      </p>
                    </div>
                  )
                },
                {
                  id: "showcase" as const,
                  label: `Product Showcase (${aPlusMedia.length})`,
                  content: (
                    <div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-caption text-muted">
                          Wide feature/callout banners visible when buyers open Product Showcase in this menu.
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
                        <div className="rounded-2xl bg-subtle/45 p-6 text-center">
                          <Layers className="mx-auto size-6 text-primary/70" aria-hidden />
                          <p className="mt-1.5 text-body-sm font-bold text-ink">No A+ banners yet</p>
                        </div>
                      ) : (
                        <div className="overflow-hidden rounded-2xl bg-white">
                          {aPlusMedia.map((m, i) => (
                            <div key={i} className="group relative">
                              {m.public_id.trim() ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={imageUrl(m.public_id.trim(), { fit: "scale", width: 1600 })}
                                  alt={m.alt || `A+ banner ${i + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="block h-auto w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-36 items-center justify-center bg-subtle text-caption text-muted">
                                  Enter image URL or ID below
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2 bg-subtle/50 px-3 py-2 text-caption">
                                <span className="font-semibold text-muted">#{i + 1}</span>
                                <input
                                  value={m.public_id}
                                  onChange={(e) => setAPlusMedia(aPlusMedia.map((x, j) => (j === i ? { ...x, public_id: normalizeMediaInput(e.target.value) } : x)))}
                                  placeholder="Google Drive share link, image URL, or ID"
                                  className="h-7 min-w-[12rem] flex-1 rounded-lg border-0 bg-surface px-2.5 text-caption"
                                />
                                <input
                                  value={m.alt}
                                  onChange={(e) => setAPlusMedia(aPlusMedia.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                                  placeholder="Alt text (optional)"
                                  className="h-7 min-w-[10rem] flex-1 rounded-lg border-0 bg-surface px-2.5 text-caption"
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
                          placeholder="Paste Google Drive link, A+ banner URL, or ID"
                          className="h-9 min-w-[14rem] flex-1 rounded-full border-0 bg-subtle/55 px-4 text-caption"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!aPlusLinkInput.trim()}
                          onClick={() => {
                            const clean = normalizeMediaInput(aPlusLinkInput);
                            if (!clean) return;
                            setAPlusMedia([...aPlusMedia, { public_id: clean, alt: `${form.name || "Product"} showcase` }]);
                            setAPlusLinkInput("");
                          }}
                          className="h-9 rounded-full !border-0 !bg-subtle px-4 text-caption"
                        >
                          <Plus className="size-3.5" aria-hidden />
                          Add A+ link
                        </Button>
                      </div>
                    </div>
                  )
                },
                {
                  id: "compare" as const,
                  label: "Compare & Similar",
                  content: (
                    <div className="flex flex-col gap-6">
                      {!id ? (
                        <p className="rounded-2xl bg-subtle/45 p-4 text-caption text-muted">
                          Save the product once to pin comparison &amp; more-like-this picks. You can still configure comparison attributes below.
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
                              title: "More Like This / You May Also Like",
                              list: alsoBought,
                              setList: setAlsoBought
                            }
                          ].map((group) => (
                            <div key={group.title} className="rounded-2xl bg-subtle/45 p-4">
                              <p className="text-body-sm font-bold text-ink">{group.title}</p>
                              <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {group.list.map((pid, idx) => {
                                  const peer = products.find((p) => p.id === pid);
                                  return (
                                    <span key={pid} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-caption">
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
                                  <span className="text-caption text-muted">Automatic storefront matches</span>
                                )}
                              </div>
                              <select
                                value=""
                                onChange={(e) => e.target.value && group.list.length < 12 && group.setList([...group.list, e.target.value])}
                                className="mt-3 h-9 w-full rounded-xl border-0 bg-surface px-3 text-caption"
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

                      <div className="rounded-2xl bg-subtle/45 p-4">
                        <p className="text-body-sm font-bold text-ink">Comparison Table Attributes</p>
                        <p className="mt-0.5 text-caption text-muted">
                          Shown in the &ldquo;Compare with similar&rdquo; table on the product page (or filled automatically by AI Copilot).
                        </p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                          <label className="flex flex-col gap-1 sm:col-span-2">
                            <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">Best for</span>
                            <input
                              value={compareMeta.bestFor ?? ""}
                              onChange={(e) => setCompareMeta({ ...compareMeta, bestFor: e.target.value })}
                              placeholder="e.g. Daily classrooms, training rooms, corporate offices"
                              className="h-9 rounded-xl border-0 bg-surface px-3 text-caption focus:outline-none focus:ring-2 focus:ring-ink/15"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">Usage level</span>
                            <select
                              value={compareMeta.usageLevel ?? ""}
                              onChange={(e) =>
                                setCompareMeta({
                                  ...compareMeta,
                                  usageLevel: (e.target.value || null) as UsageLevel | null
                                })
                              }
                              className="h-9 rounded-xl border-0 bg-surface px-3 text-caption"
                            >
                              <option value="">Auto from series</option>
                              <option value="light">Light</option>
                              <option value="regular">Regular</option>
                              <option value="daily-intensive">Daily intensive</option>
                            </select>
                          </label>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-caption text-ink">
                            <span>Lockable:</span>
                            <select
                              value={compareMeta.lockable === true ? "yes" : compareMeta.lockable === false ? "no" : "auto"}
                              onChange={(e) =>
                                setCompareMeta({
                                  ...compareMeta,
                                  lockable: e.target.value === "yes" ? true : e.target.value === "no" ? false : null
                                })
                              }
                              className="border-0 bg-transparent text-caption font-semibold text-ink focus:outline-none"
                            >
                              <option value="auto">Auto</option>
                              <option value="yes">Yes</option>
                              <option value="no">No</option>
                            </select>
                          </label>
                        </div>

                        <div className="mt-4 flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                              Custom comparison rows
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const cur = { ...(compareMeta.attributes ?? {}) };
                                let key = "Attribute";
                                let n = 1;
                                while (Object.prototype.hasOwnProperty.call(cur, key)) {
                                  n += 1;
                                  key = `Attribute ${n}`;
                                }
                                cur[key] = "";
                                setCompareMeta({ ...compareMeta, attributes: cur });
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-full bg-surface px-3 text-[0.75rem] font-medium text-ink hover:bg-hair"
                            >
                              <Plus className="size-3" aria-hidden />
                              Add row
                            </button>
                          </div>
                          {Object.entries(compareMeta.attributes ?? {}).map(([attrKey, attrVal], idx) => (
                            <div key={idx} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                              <input
                                value={attrKey}
                                placeholder="Row label (e.g. Warranty)"
                                onChange={(e) => {
                                  const entries = Object.entries(compareMeta.attributes ?? {});
                                  const next: Record<string, string> = {};
                                  entries.forEach(([k, v], i) => {
                                    next[i === idx ? e.target.value : k] = v;
                                  });
                                  setCompareMeta({ ...compareMeta, attributes: next });
                                }}
                                className="h-9 rounded-xl border-0 bg-surface px-3 text-caption"
                              />
                              <input
                                value={attrVal}
                                placeholder="Value (e.g. 2 Years)"
                                onChange={(e) => {
                                  const next = { ...(compareMeta.attributes ?? {}) };
                                  next[attrKey] = e.target.value;
                                  setCompareMeta({ ...compareMeta, attributes: next });
                                }}
                                className="h-9 rounded-xl border-0 bg-surface px-3 text-caption"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const entries = Object.entries(compareMeta.attributes ?? {}).filter((_, i) => i !== idx);
                                  setCompareMeta({
                                    ...compareMeta,
                                    attributes: entries.length ? Object.fromEntries(entries) : null
                                  });
                                }}
                                className="px-2 text-caption text-muted hover:text-danger"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )
                }
              ]
            ).map((tab) => {
              const isOpen = activeMenuTab === tab.id;
              return (
                <Fragment key={tab.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setActiveMenuTab((prev) => (prev === tab.id ? null : tab.id))}
                    className={classNames(
                      "group flex w-full items-center justify-between gap-2 py-4 text-left text-[0.9375rem] font-semibold transition-colors lg:order-1 lg:inline-flex lg:w-auto lg:shrink-0 lg:justify-start lg:gap-1.5 lg:whitespace-nowrap lg:rounded-full lg:px-3 lg:py-1.5 lg:text-[0.875rem]",
                      isOpen ? "text-ink lg:bg-subtle lg:text-ink" : "text-ink/85 hover:text-ink lg:text-muted lg:hover:bg-subtle/50 lg:hover:text-ink"
                    )}
                  >
                    <span>{tab.label}</span>
                    <ChevronDown
                      className={classNames("size-4 shrink-0 transition-transform duration-200", isOpen ? "rotate-180 text-ink" : "text-muted")}
                      aria-hidden
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pt-1 lg:order-2 lg:w-full lg:basis-full lg:pb-6 lg:pt-3">
                      {tab.content}
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
