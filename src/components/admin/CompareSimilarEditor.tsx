"use client";

import { ArrowDown, ArrowUp, Eye, LayoutGrid, Plus, Sparkles, Trash2 } from "lucide-react";
import { AdminProductThumb } from "@/components/admin/CatalogPickerDrawers";
import type { RelatedProductCandidate, SeriesRecord } from "@/components/admin/product-editor-types";
import { classNames, formatInr } from "@/lib/format";
import type { ProductCompareMeta } from "@/lib/compare-meta";
import type { UsageLevel } from "@/types";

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
        {product?.surface && (
          <p className="truncate text-[0.6875rem] text-muted">{product.surface}</p>
        )}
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

/**
 * Kid-friendly visual editor for Compare Similar, You May Also Like,
 * Frequently Bought Together, and comparison attributes — backed by a visual right-hand product sidebar.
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
    coverImage?: string | null;
    surface: string;
    frame: string;
    corners: string;
    seriesId: string;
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

  const usageLabel = (u?: UsageLevel | null) => {
    if (u === "light") return "Light";
    if (u === "regular") return "Regular";
    if (u === "daily-intensive") return "Daily intensive";
    return "Auto from series";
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
      {/* Simple Top Guide */}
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

      {/* Comparison Table Details + Live Side-by-Side Website Preview */}
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        {/* Left: Edit Compare Attributes for THIS product */}
        <div className="flex min-w-0 flex-col gap-3.5 rounded-2xl bg-subtle/45 p-4">
          <div>
            <p className="text-body-sm font-bold text-ink">Details in Comparison Table</p>
            <p className="text-caption text-muted">
              Fill simple highlights for <span className="font-semibold text-ink">{currentProduct.name || "this product"}</span>.
            </p>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-caption font-semibold text-ink">Best for (Who should buy this?)</span>
            <input
              value={compareMeta.bestFor ?? ""}
              onChange={(e) => setCompareMeta({ ...compareMeta, bestFor: e.target.value })}
              placeholder="e.g. Daily classrooms, offices, coaching centres"
              className="h-10 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-caption font-semibold text-ink">Usage strength</span>
              <select
                value={compareMeta.usageLevel ?? ""}
                onChange={(e) =>
                  setCompareMeta({
                    ...compareMeta,
                    usageLevel: (e.target.value || null) as UsageLevel | null
                  })
                }
                className="h-10 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
              >
                <option value="">Auto from series</option>
                <option value="light">Light (Home / Kids)</option>
                <option value="regular">Regular (School / Office)</option>
                <option value="daily-intensive">Daily intensive (Heavy duty)</option>
              </select>
            </label>

            <div className="flex flex-col gap-1">
              <span className="text-caption font-semibold text-ink">Has Key Lock?</span>
              <div className="grid h-10 grid-cols-3 gap-1 rounded-xl bg-surface p-1">
                {(
                  [
                    ["auto", "Auto"],
                    ["yes", "Yes"],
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
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption font-semibold text-ink">Extra comparison rows</span>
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
              <div key={idx} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-surface p-1.5">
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
                <p className="text-caption font-bold text-ink">Website Preview · Compare Table</p>
                <p className="text-[0.6875rem] text-muted">
                  {pickedCompareProducts.length > 0
                    ? `Comparing with ${pickedCompareProducts.length} selected board${pickedCompareProducts.length > 1 ? "s" : ""}`
                    : "Automatic similar boards will fill beside this product"}
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl bg-surface p-3 shadow-2xs">
            <table className="w-full min-w-[26rem] border-collapse text-left text-caption">
              <thead>
                <tr>
                  <th className="w-24 p-2 align-bottom text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                    Feature
                  </th>
                  <th className="rounded-t-xl bg-primary-soft/35 p-2 align-top">
                    <div className="flex flex-col gap-1.5">
                      <AdminProductThumb
                        slug={currentProduct.slug || "product"}
                        name={currentProduct.name || "This product"}
                        coverImage={currentProduct.coverImage}
                        className="h-16 w-full rounded-lg"
                      />
                      <span className="inline-block w-fit rounded-sm bg-primary px-1.5 py-0.5 text-[0.5625rem] font-semibold uppercase text-onprimary">
                        This product
                      </span>
                      <span className="line-clamp-2 font-bold leading-snug text-ink">
                        {currentProduct.name || "Untitled product"}
                      </span>
                    </div>
                  </th>
                  {pickedCompareProducts.map((peer) => (
                    <th key={peer.id} className="p-2 align-top">
                      <div className="flex flex-col gap-1.5">
                        <AdminProductThumb
                          slug={peer.slug}
                          name={peer.name}
                          coverImage={peer.cover_image}
                          className="h-16 w-full rounded-lg bg-subtle/30"
                        />
                        {peer.series_id && seriesNameById.get(peer.series_id) && (
                          <span className="inline-block w-fit rounded-sm bg-subtle px-1.5 py-0.5 text-[0.5625rem] font-medium text-ink-soft">
                            {seriesNameById.get(peer.series_id)}
                          </span>
                        )}
                        <span className="line-clamp-2 font-semibold leading-snug text-ink">{peer.name}</span>
                      </div>
                    </th>
                  ))}
                  {pickedCompareProducts.length === 0 && (
                    <th className="p-2 align-middle text-center text-[0.6875rem] font-normal text-muted">
                      <div className="flex h-24 flex-col items-center justify-center rounded-xl bg-subtle/40 px-3">
                        Auto-matched boards appear here
                      </div>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                <tr>
                  <th className="p-2 font-medium text-muted">Surface</th>
                  <td className="bg-primary-soft/20 p-2 font-medium text-ink">
                    {currentProduct.surface || "—"}
                  </td>
                  {pickedCompareProducts.map((peer) => (
                    <td key={peer.id} className="p-2 text-ink-soft">
                      {peer.surface || "—"}
                    </td>
                  ))}
                  {pickedCompareProducts.length === 0 && <td className="p-2 text-muted">—</td>}
                </tr>
                <tr>
                  <th className="p-2 font-medium text-muted">Frame</th>
                  <td className="bg-primary-soft/20 p-2 font-medium text-ink">
                    {currentProduct.frame || "—"}
                  </td>
                  {pickedCompareProducts.map((peer) => (
                    <td key={peer.id} className="p-2 text-ink-soft">
                      {peer.frame || "—"}
                    </td>
                  ))}
                  {pickedCompareProducts.length === 0 && <td className="p-2 text-muted">—</td>}
                </tr>
                <tr>
                  <th className="p-2 font-medium text-muted">Best for</th>
                  <td className="bg-primary-soft/20 p-2 font-medium text-ink">
                    {compareMeta.bestFor?.trim() || "Auto from series / copy"}
                  </td>
                  {pickedCompareProducts.map((peer) => (
                    <td key={peer.id} className="p-2 text-muted">
                      From product record
                    </td>
                  ))}
                  {pickedCompareProducts.length === 0 && <td className="p-2 text-muted">—</td>}
                </tr>
                <tr>
                  <th className="p-2 font-medium text-muted">Usage</th>
                  <td className="bg-primary-soft/20 p-2 font-medium text-ink">
                    {usageLabel(compareMeta.usageLevel)}
                  </td>
                  {pickedCompareProducts.map((peer) => (
                    <td key={peer.id} className="p-2 text-muted">
                      {peer.series_id ? seriesNameById.get(peer.series_id) ?? "Auto" : "Auto"}
                    </td>
                  ))}
                  {pickedCompareProducts.length === 0 && <td className="p-2 text-muted">—</td>}
                </tr>
                {Object.entries(compareMeta.attributes ?? {}).map(([k, v]) => (
                  <tr key={k}>
                    <th className="p-2 font-medium text-muted">{k}</th>
                    <td className="bg-primary-soft/20 p-2 font-medium text-ink">{v || "—"}</td>
                    {pickedCompareProducts.map((peer) => (
                      <td key={peer.id} className="p-2 text-muted">
                        —
                      </td>
                    ))}
                    {pickedCompareProducts.length === 0 && <td className="p-2 text-muted">—</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </aside>
      </div>
    </div>
  );
}
