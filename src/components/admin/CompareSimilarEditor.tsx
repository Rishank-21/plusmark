"use client";

import { ArrowDown, ArrowUp, Eye, LayoutGrid, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { AdminProductThumb } from "@/components/admin/CatalogPickerDrawers";
import type { RelatedProductCandidate, SeriesRecord } from "@/components/admin/product-editor-types";
import {
  buildCompareEntry,
  buildCompareRows,
  getCompareEntry,
  getDefaultCompareRowsForEntry,
  getSimilarProducts,
  type CompareEntry
} from "@/lib/compare";
import type { ProductCompareMeta } from "@/lib/compare-meta";
import { classNames, formatInr } from "@/lib/format";
import type { BoardType, Product, SurfaceKind, UsageLevel } from "@/types";

function VisualProductCard({
  product,
  fallbackId,
  index,
  total,
  seriesName,
  onMove,
  onRemove
}: {
  product?: RelatedProductCandidate;
  fallbackId: string;
  index: number;
  total: number;
  seriesName?: string | null;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const name = product?.name ?? fallbackId;
  const priceLabel =
    product?.min_price_inr && product.min_price_inr > 0
      ? `From ${formatInr(product.min_price_inr)}`
      : product?.enquiry_only
        ? "Price on request"
        : null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface p-2.5 shadow-2xs sm:flex-nowrap">
      <AdminProductThumb
        slug={product?.slug ?? fallbackId}
        name={name}
        coverImage={product?.cover_image}
        className="size-14 rounded-xl bg-subtle/35"
      />
      <div className="min-w-[8rem] flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-subtle px-2 py-0.5 text-[0.625rem] font-bold text-ink">
            #{index + 1}
          </span>
          {seriesName && (
            <span className="rounded-full bg-primary-soft/50 px-2 py-0.5 text-[0.625rem] font-semibold text-primary-strong">
              {seriesName}
            </span>
          )}
          {priceLabel && <span className="text-[0.6875rem] font-semibold text-ink-soft">{priceLabel}</span>}
        </div>
        <p className="mt-0.5 truncate text-body-sm font-semibold text-ink">{name}</p>
        {product?.surface && <p className="truncate text-[0.6875rem] text-muted">{product.surface}</p>}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={`Move ${name} up`}
          title="Move earlier"
          className="inline-flex size-7 items-center justify-center rounded-full bg-subtle/70 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
        >
          <ArrowUp className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          disabled={index === total - 1}
          onClick={() => onMove(1)}
          aria-label={`Move ${name} down`}
          title="Move later"
          className="inline-flex size-7 items-center justify-center rounded-full bg-subtle/70 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
        >
          <ArrowDown className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className="inline-flex h-7 items-center gap-1 rounded-full bg-red-50 px-2.5 text-[0.6875rem] font-semibold text-danger hover:bg-red-100"
        >
          <Trash2 className="size-3" aria-hidden />
          Remove
        </button>
      </div>
    </div>
  );
}

interface RelationGroupSpec {
  key: "compare" | "also_bought" | "bought_together";
  title: string;
  subtitle: string;
  maxCount: number;
  emptyTitle: string;
  emptySubtitle: string;
  ids: string[];
  setIds: (next: string[]) => void;
  onOpenPicker: () => void;
  primaryButton?: boolean;
}

function RelationGroupCard({
  spec,
  products,
  seriesNameById,
  moveItem
}: {
  spec: RelationGroupSpec;
  products: RelatedProductCandidate[];
  seriesNameById: Map<string, string>;
  moveItem: (list: string[], setList: (next: string[]) => void, index: number, delta: -1 | 1) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-2xl bg-subtle/45 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-body-sm font-bold text-ink">
            {spec.title} ({spec.ids.length} / {spec.maxCount})
          </p>
          <p className="text-caption text-muted">{spec.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={spec.onOpenPicker}
          className={classNames(
            "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-caption font-semibold transition-colors",
            spec.primaryButton
              ? "bg-ink text-page hover:bg-primary"
              : "bg-surface text-ink shadow-2xs hover:bg-hair"
          )}
        >
          <LayoutGrid className={classNames("size-3.5", !spec.primaryButton && "text-primary")} aria-hidden />
          Browse in Sidebar
        </button>
      </div>

      {spec.ids.length === 0 ? (
        <button
          type="button"
          onClick={spec.onOpenPicker}
          className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface px-4 py-6 text-center transition-colors hover:bg-surface/80"
        >
          {spec.primaryButton ? (
            <Sparkles className="size-5 text-primary" aria-hidden />
          ) : (
            <Plus className="size-5 text-muted" aria-hidden />
          )}
          <p className="text-body-sm font-semibold text-ink">{spec.emptyTitle}</p>
          <p className="text-caption text-muted">{spec.emptySubtitle}</p>
        </button>
      ) : (
        <div className="flex flex-col gap-2">
          {spec.ids.map((pid, idx) => {
            const p = products.find((x) => x.id === pid);
            return (
              <VisualProductCard
                key={pid}
                product={p}
                fallbackId={pid}
                index={idx}
                total={spec.ids.length}
                seriesName={p?.series_id ? seriesNameById.get(p.series_id) : null}
                onMove={(d) => moveItem(spec.ids, spec.setIds, idx, d)}
                onRemove={() => spec.setIds(spec.ids.filter((x) => x !== pid))}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function buildSyntheticProduct(input: {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string | null;
  subcategoryIds?: string[];
  boardType?: string;
  surfaceKind?: string;
  magnetic?: boolean;
  doubleSided?: boolean;
  surface?: string | null;
  frame?: string | null;
  corners?: string | null;
  specs?: { label: string; value: string }[];
  coverImage?: string | null;
  sizeLabels?: string[];
  enquiryOnly?: boolean;
}): Product {
  return {
    id: input.id,
    slug: input.slug,
    name: input.name,
    categoryId: input.categoryId,
    seriesId: input.seriesId,
    subcategoryIds: input.subcategoryIds ?? [],
    boardType: (input.boardType as BoardType) || "n/a",
    surfaceKind: (input.surfaceKind as SurfaceKind) || "other",
    magnetic: Boolean(input.magnetic),
    doubleSided: Boolean(input.doubleSided),
    surface: input.surface ?? "",
    frame: input.frame ?? "",
    corners: input.corners ?? "",
    colours: [],
    minimumOrderQuantity: 1,
    bulkSuggestionQuantity: 10,
    priceMode: input.enquiryOnly ? "on_request" : "fixed",
    gstRatePercent: 18,
    videoId: null,
    blurb: "",
    description: "",
    specs: input.specs ?? [],
    media: input.coverImage
      ? [{ publicId: input.coverImage, alt: input.name, width: 800, height: 800, source: "product" }]
      : [],
    variants: (input.sizeLabels ?? []).map((label, i) => ({
      id: `preview-var-${i}`,
      productId: input.id,
      sku: `SKU-${i}`,
      size: { id: `sz-${i}`, label, widthCm: 60, heightCm: 90 },
      packQty: 1,
      priceMode: "on_request",
      priceInr: null,
      compareAtInr: null,
      stock: 0,
      trackInventory: false,
      available: true,
      leadTimeDays: 3,
      weightGrams: 1000,
      dimensionsCm: null
    })),
    hsnCode: "96100000",
    enquiryOnly: Boolean(input.enquiryOnly),
    needsData: false,
    published: true,
    featured: false,
    createdAt: "2026-01-01T00:00:00.000Z"
  };
}

function candidateToCompareEntry(peer: RelatedProductCandidate): CompareEntry {
  const existing = getCompareEntry(peer.slug);
  if (existing) return existing;
  return buildCompareEntry(
    buildSyntheticProduct({
      id: peer.id,
      slug: peer.slug,
      name: peer.name,
      categoryId: peer.category_id || "white-boards",
      seriesId: peer.series_id ?? null,
      boardType: peer.board_type,
      surfaceKind: peer.surface_kind,
      magnetic: peer.magnetic,
      doubleSided: peer.double_sided,
      surface: peer.surface,
      frame: peer.frame,
      corners: peer.corners,
      coverImage: peer.cover_image,
      enquiryOnly: peer.enquiry_only
    })
  );
}

/**
 * Kid-friendly visual editor for Compare Similar, You May Also Like,
 * Frequently Bought Together, and EVERY Comparison Table attribute (editable, renamable, hideable/restorable).
 */
export function CompareSimilarEditor({
  productId,
  currentProduct,
  products,
  seriesList,
  compare,
  setCompare,
  alsoBought,
  setAlsoBought,
  boughtTogether = [],
  setBoughtTogether,
  compareMeta,
  setCompareMeta,
  onOpenComparePicker,
  onOpenAlsoBoughtPicker,
  onOpenBoughtTogetherPicker
}: {
  productId: string | null;
  currentProduct: {
    slug: string;
    name: string;
    categoryId?: string;
    subcategoryIds?: string[];
    boardType?: BoardType | string;
    surfaceKind?: SurfaceKind | string;
    magnetic?: boolean;
    doubleSided?: boolean;
    enquiryOnly?: boolean;
    coverImage?: string | null;
    surface: string;
    frame: string;
    corners: string;
    seriesId: string;
    specs?: { label: string; value: string }[];
    sizeLabels?: string[];
    minPriceInr?: number | null;
  };
  products: RelatedProductCandidate[];
  seriesList: SeriesRecord[];
  compare: string[];
  setCompare: (ids: string[]) => void;
  alsoBought: string[];
  setAlsoBought: (ids: string[]) => void;
  boughtTogether?: string[];
  setBoughtTogether?: (ids: string[]) => void;
  compareMeta: ProductCompareMeta;
  setCompareMeta: (next: ProductCompareMeta) => void;
  onOpenComparePicker: () => void;
  onOpenAlsoBoughtPicker: () => void;
  onOpenBoughtTogetherPicker?: () => void;
}) {
  const seriesNameById = new Map(seriesList.map((s) => [s.id, s.name]));

  const moveItem = (list: string[], setList: (next: string[]) => void, index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    setList(next);
  };

  const pickedCompareProducts = compare
    .map((pid) => products.find((p) => p.id === pid))
    .filter((p): p is RelatedProductCandidate => Boolean(p));

  // Build live Product & CompareEntry for the currently edited form so preview & default rows are 100% accurate.
  const syntheticCurrentProduct = buildSyntheticProduct({
    id: productId || currentProduct.slug || "current",
    slug: currentProduct.slug || "product",
    name: currentProduct.name || "This product",
    categoryId: currentProduct.categoryId || "white-boards",
    seriesId: currentProduct.seriesId || null,
    subcategoryIds: currentProduct.subcategoryIds,
    boardType: currentProduct.boardType,
    surfaceKind: currentProduct.surfaceKind,
    magnetic: currentProduct.magnetic,
    doubleSided: currentProduct.doubleSided,
    surface: currentProduct.surface,
    frame: currentProduct.frame,
    corners: currentProduct.corners,
    specs: (currentProduct.specs ?? []).filter((s) => s.label.trim() && s.value.trim()),
    coverImage: currentProduct.coverImage,
    sizeLabels: currentProduct.sizeLabels,
    enquiryOnly: currentProduct.enquiryOnly
  });

  const currentCompareEntry = buildCompareEntry(syntheticCurrentProduct, compareMeta);
  const previewPeers: CompareEntry[] =
    pickedCompareProducts.length > 0
      ? pickedCompareProducts.map(candidateToCompareEntry)
      : getSimilarProducts(currentProduct.slug || "", 3);
  const defaultTemplates = getDefaultCompareRowsForEntry(currentCompareEntry, previewPeers);
  const hiddenSet = new Set(compareMeta.hiddenRows ?? []);
  const activeDefaultRows = defaultTemplates.filter((row) => !hiddenSet.has(row.key));
  const hiddenDefaultRows = defaultTemplates.filter((row) => hiddenSet.has(row.key));
  const previewRows = buildCompareRows([currentCompareEntry, ...previewPeers]);

  const setRowLabel = (rowKey: string, nextLabel: string, defaultLabel: string) => {
    const next = { ...(compareMeta.rowLabels ?? {}) };
    if (!nextLabel.trim() || nextLabel.trim() === defaultLabel) {
      delete next[rowKey];
    } else {
      next[rowKey] = nextLabel;
    }
    setCompareMeta({
      ...compareMeta,
      rowLabels: Object.keys(next).length > 0 ? next : null
    });
  };

  const setRowValue = (rowKey: string, nextValue: string) => {
    const next = { ...(compareMeta.rowValues ?? {}) };
    if (!nextValue) {
      delete next[rowKey];
    } else {
      next[rowKey] = nextValue;
    }
    const patch: ProductCompareMeta = {
      ...compareMeta,
      rowValues: Object.keys(next).length > 0 ? next : null
    };
    if (rowKey === "best-for") {
      patch.bestFor = nextValue.trim() || null;
    }
    setCompareMeta(patch);
  };

  const hideDefaultRow = (rowKey: string) => {
    const current = compareMeta.hiddenRows ?? [];
    if (current.includes(rowKey)) return;
    setCompareMeta({
      ...compareMeta,
      hiddenRows: [...current, rowKey]
    });
  };

  const restoreDefaultRow = (rowKey: string) => {
    const next = (compareMeta.hiddenRows ?? []).filter((k) => k !== rowKey);
    setCompareMeta({
      ...compareMeta,
      hiddenRows: next.length > 0 ? next : null
    });
  };

  const restoreAllDefaultRows = () => {
    setCompareMeta({
      ...compareMeta,
      hiddenRows: null
    });
  };

  const hideAllDefaultRows = () => {
    const merged = new Set([...(compareMeta.hiddenRows ?? []), ...defaultTemplates.map((r) => r.key)]);
    setCompareMeta({
      ...compareMeta,
      hiddenRows: merged.size > 0 ? [...merged] : null
    });
  };

  const relationGroups: RelationGroupSpec[] = [
    {
      key: "compare",
      title: "Compare Side-by-Side",
      subtitle: 'Shown in the "Compare with similar products" table on the website.',
      maxCount: 3,
      emptyTitle: "Showing automatic similar boards on site",
      emptySubtitle: "Click here to open the right Product Sidebar and pick up to 3 custom boards.",
      ids: compare,
      setIds: setCompare,
      onOpenPicker: onOpenComparePicker,
      primaryButton: true
    },
    ...(setBoughtTogether && onOpenBoughtTogetherPicker
      ? [
          {
            key: "bought_together" as const,
            title: "Frequently Bought Together",
            subtitle: "Shown as the checklist bundle right below this product with multi-add to cart.",
            maxCount: 12,
            emptyTitle: "No bundle companions picked yet",
            emptySubtitle: "Click here to open the right Product Sidebar and add compatible boards, stands, or kits.",
            ids: boughtTogether,
            setIds: setBoughtTogether,
            onOpenPicker: onOpenBoughtTogetherPicker
          }
        ]
      : []),
    {
      key: "also_bought",
      title: "You May Also Like",
      subtitle: "Shown in the horizontal product shelf near the bottom of the page.",
      maxCount: 12,
      emptyTitle: "Using automatic suggestions",
      emptySubtitle: "Click here to open the right Product Sidebar and pick companion boards or stands.",
      ids: alsoBought,
      setIds: setAlsoBought,
      onOpenPicker: onOpenAlsoBoughtPicker
    }
  ];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="rounded-2xl bg-subtle/55 px-4 py-3">
        <p className="text-body-sm font-semibold text-ink">
          Choose boards with photos from the Product Sidebar — no boring name dropdowns
        </p>
        <p className="text-caption text-muted">
          Pick items for Compare Similar, Frequently Bought Together bundle, and You May Also Like shelf. Click{" "}
          <span className="font-semibold text-ink">Browse in Sidebar</span> to search with product photos and prices.
        </p>
      </div>

      {!productId ? (
        <div className="rounded-2xl bg-amber-50/80 px-4 py-4 text-body-sm text-amber-950">
          Save this new product once (click <span className="font-semibold">Save</span> at top-right), then click{" "}
          <span className="font-semibold">Browse in Sidebar</span> to pick Compare Similar, Bought Together &amp; You May Also Like items.
        </div>
      ) : (
        <div className={classNames("grid min-w-0 gap-5", relationGroups.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
          {relationGroups.map((spec) => (
            <RelationGroupCard
              key={spec.key}
              spec={spec}
              products={products}
              seriesNameById={seriesNameById}
              moveItem={moveItem}
            />
          ))}
        </div>
      )}

      {/* Comparison Table Details (ALL editable + hideable rows) + Live Website Preview */}
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4 rounded-2xl bg-subtle/45 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-body-sm font-bold text-ink">Comparison Table Rows ({activeDefaultRows.length} default + {Object.keys(compareMeta.attributes ?? {}).length} custom)</p>
              <p className="text-caption text-muted">
                Edit any attribute name or value, remove any default or peer comparison row you don&apos;t want, or add custom rows.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeDefaultRows.length > 0 && (
                <button
                  type="button"
                  onClick={hideAllDefaultRows}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-red-50 px-3 text-caption font-semibold text-danger hover:bg-red-100"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Remove all ({activeDefaultRows.length})
                </button>
              )}
              {hiddenDefaultRows.length > 0 && (
                <button
                  type="button"
                  onClick={restoreAllDefaultRows}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 text-caption font-semibold text-ink hover:bg-hair"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  Restore all ({hiddenDefaultRows.length})
                </button>
              )}
            </div>
          </div>

          {/* All active built-in/default comparison rows */}
          <div className="flex flex-col gap-2">
            {activeDefaultRows.map((row) => {
              const labelVal = compareMeta.rowLabels?.[row.key] ?? row.label;
              const overrideVal = compareMeta.rowValues?.[row.key];
              const isOverridden = Boolean(
                overrideVal !== undefined ||
                  (compareMeta.rowLabels?.[row.key] && compareMeta.rowLabels[row.key] !== row.label)
              );

              return (
                <div key={row.key} className="flex flex-col gap-2 rounded-2xl bg-surface p-3 shadow-2xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={labelVal}
                      aria-label={`Row label for ${row.label}`}
                      onChange={(e) => setRowLabel(row.key, e.target.value, row.label)}
                      className="h-8 min-w-[8rem] flex-1 rounded-lg border-0 bg-subtle/50 px-2.5 text-caption font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                    />
                    <span
                      className={classNames(
                        "rounded-full px-2 py-0.5 text-[0.625rem] font-medium",
                        row.fromPeerOnly
                          ? "bg-primary-soft/60 text-primary-strong"
                          : "bg-subtle text-muted"
                      )}
                    >
                      {row.fromPeerOnly ? "From compared board" : "Default"}
                    </span>
                    {isOverridden && (
                      <button
                        type="button"
                        title="Reset custom edit back to product default"
                        onClick={() => {
                          setRowLabel(row.key, row.label, row.label);
                          setRowValue(row.key, "");
                          if (row.key === "usage-level") {
                            setCompareMeta({ ...compareMeta, usageLevel: null, rowValues: (() => { const n = { ...(compareMeta.rowValues ?? {}) }; delete n[row.key]; return Object.keys(n).length ? n : null; })() });
                          }
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-subtle px-2.5 text-[0.6875rem] font-medium text-ink hover:bg-hair"
                      >
                        <RotateCcw className="size-3" aria-hidden />
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => hideDefaultRow(row.key)}
                      aria-label={`Remove ${row.label} from comparison table`}
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-red-50 px-2.5 text-[0.6875rem] font-semibold text-danger hover:bg-red-100"
                    >
                      <Trash2 className="size-3" aria-hidden />
                      Remove
                    </button>
                  </div>

                  {row.key === "usage-level" && !overrideVal ? (
                    <select
                      aria-label="Usage level value"
                      value={compareMeta.usageLevel ?? ""}
                      onChange={(e) =>
                        setCompareMeta({
                          ...compareMeta,
                          usageLevel: (e.target.value || null) as UsageLevel | null
                        })
                      }
                      className="h-9 w-full rounded-xl border-0 bg-subtle/40 px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                    >
                      <option value="">Auto ({row.defaultValue || "From series"})</option>
                      <option value="light">Light (Home / Kids)</option>
                      <option value="regular">Regular (School / Office)</option>
                      <option value="daily-intensive">Daily intensive (Heavy duty)</option>
                    </select>
                  ) : row.key === "lockable" && !overrideVal ? (
                    <div className="grid h-9 grid-cols-3 gap-1 rounded-xl bg-subtle/40 p-1">
                      {(
                        [
                          ["auto", "Auto"],
                          ["yes", "Yes (Lockable)"],
                          ["no", "No"]
                        ] as const
                      ).map(([val, lbl]) => {
                        const currentVal =
                          compareMeta.lockable === true ? "yes" : compareMeta.lockable === false ? "no" : "auto";
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              setCompareMeta({
                                ...compareMeta,
                                lockable: val === "yes" ? true : val === "no" ? false : null
                              })
                            }
                            className={classNames(
                              "rounded-lg text-caption font-semibold transition-colors",
                              currentVal === val ? "bg-ink text-page" : "text-muted hover:text-ink"
                            )}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      value={
                        overrideVal !== undefined
                          ? overrideVal
                          : row.key === "best-for"
                            ? (compareMeta.bestFor ?? "")
                            : ""
                      }
                      placeholder={
                        row.defaultValue ? `Auto: ${row.defaultValue}` : "Enter value for this product..."
                      }
                      aria-label={`Comparison value for ${row.label}`}
                      onChange={(e) => setRowValue(row.key, e.target.value)}
                      className="h-9 w-full rounded-xl border-0 bg-subtle/40 px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Removed default rows tray */}
          {hiddenDefaultRows.length > 0 && (
            <div className="rounded-2xl bg-surface/80 p-3">
              <p className="pb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                Removed default rows ({hiddenDefaultRows.length}) — hidden on site
              </p>
              <div className="flex flex-wrap gap-1.5">
                {hiddenDefaultRows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => restoreDefaultRow(row.key)}
                    className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-medium text-ink transition-colors hover:bg-hair"
                  >
                    <Plus className="size-3" aria-hidden />
                    {row.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom extra comparison rows */}
          <div className="flex flex-col gap-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption font-semibold text-ink">Custom comparison rows</span>
              <button
                type="button"
                onClick={() => {
                  const cur = { ...(compareMeta.attributes ?? {}) };
                  let key = "Warranty";
                  let n = 1;
                  while (Object.prototype.hasOwnProperty.call(cur, key)) {
                    n += 1;
                    key = `Row ${n}`;
                  }
                  cur[key] = "";
                  setCompareMeta({ ...compareMeta, attributes: cur });
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-surface px-3 text-caption font-semibold text-ink hover:bg-hair"
              >
                <Plus className="size-3.5" aria-hidden />
                Add row
              </button>
            </div>

            {Object.entries(compareMeta.attributes ?? {}).map(([attrKey, attrVal], idx) => (
              <div
                key={idx}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-surface p-1.5"
              >
                <input
                  value={attrKey}
                  placeholder="Row name"
                  onChange={(e) => {
                    const entries = Object.entries(compareMeta.attributes ?? {});
                    const next: Record<string, string> = {};
                    entries.forEach(([k, v], i) => {
                      next[i === idx ? e.target.value : k] = v;
                    });
                    setCompareMeta({ ...compareMeta, attributes: next });
                  }}
                  className="h-8 min-w-0 w-full rounded-lg border-0 bg-subtle/60 px-2.5 text-caption font-medium text-ink focus:outline-none"
                />
                <input
                  value={attrVal}
                  placeholder="Value"
                  onChange={(e) => {
                    const next = { ...(compareMeta.attributes ?? {}) };
                    next[attrKey] = e.target.value;
                    setCompareMeta({ ...compareMeta, attributes: next });
                  }}
                  className="h-8 min-w-0 w-full rounded-lg border-0 bg-subtle/60 px-2.5 text-caption text-ink focus:outline-none"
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
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-red-50 px-2.5 text-[0.6875rem] font-semibold text-danger hover:bg-red-100"
                >
                  <Trash2 className="size-3" aria-hidden />
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Live Website Comparison Preview */}
        <aside className="min-w-0 rounded-2xl bg-subtle/40 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                <Eye className="size-3.5" aria-hidden />
              </span>
              <div>
                <p className="text-caption font-bold text-ink">
                  Website Preview · {previewRows.length} rows
                </p>
                <p className="text-[0.6875rem] text-muted">
                  {pickedCompareProducts.length > 0
                    ? `Comparing with ${pickedCompareProducts.length} selected board${pickedCompareProducts.length > 1 ? "s" : ""}`
                    : previewPeers.length > 0
                      ? `Previewing with ${previewPeers.length} auto-matched board${previewPeers.length > 1 ? "s" : ""}`
                      : "Select peers above to preview side-by-side rows"}
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl bg-surface p-3 shadow-2xs">
            <table className="w-full table-fixed border-collapse text-left text-caption">
              <thead>
                <tr>
                  <th className="w-28 p-2 align-bottom text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                    Feature
                  </th>
                  <th className="rounded-t-xl bg-[var(--pm-paper-soft)]/70 p-2 align-top">
                    <div className="flex flex-col gap-1">
                      <AdminProductThumb
                        slug={currentCompareEntry.slug}
                        name={currentCompareEntry.name}
                        coverImage={currentProduct.coverImage}
                        className="h-14 w-full rounded-lg"
                      />
                      <span
                        className="inline-block w-fit rounded-full px-2 py-0.5 text-[0.5625rem] font-semibold"
                        style={{
                          backgroundColor: "var(--pm-paper-tint)",
                          color: "var(--pm-paper-ink)"
                        }}
                      >
                        This product
                      </span>
                      <span className="line-clamp-2 font-bold leading-snug text-ink">
                        {currentCompareEntry.name}
                      </span>
                    </div>
                  </th>
                  {previewPeers.map((peer) => (
                    <th key={peer.slug} className="p-2 align-top">
                      <div className="flex flex-col gap-1">
                        <AdminProductThumb
                          slug={peer.slug}
                          name={peer.name}
                          coverImage={peer.image?.publicId ?? null}
                          className="h-14 w-full rounded-lg bg-subtle/30"
                        />
                        {peer.series && (
                          <span className="inline-block w-fit truncate rounded-full bg-subtle px-2 py-0.5 text-[0.5625rem] font-medium text-ink-soft">
                            {peer.series}
                          </span>
                        )}
                        <span className="line-clamp-2 font-semibold leading-snug text-ink">{peer.name}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {previewRows.length === 0 ? (
                  <tr>
                    <td colSpan={2 + previewPeers.length} className="p-4 text-center text-muted">
                      No active comparison rows. Add a custom row or restore a default row on the left.
                    </td>
                  </tr>
                ) : (
                  previewRows.map((row) => (
                    <tr key={row.key}>
                      <th className="p-2 align-top font-medium text-muted">{row.label}</th>
                      {row.values.map((val, cIdx) => (
                        <td
                          key={cIdx}
                          className={classNames(
                            "p-2 align-top break-words",
                            cIdx === 0 ? "bg-[var(--pm-paper-soft)]/50 font-medium text-ink" : "text-ink-soft"
                          )}
                        >
                          {val ?? <span className="text-muted">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </aside>
      </div>
    </div>
  );
}
