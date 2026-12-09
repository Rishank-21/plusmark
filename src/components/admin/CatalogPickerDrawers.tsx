"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, ExternalLink, FolderTree, ImageOff, Layers, Plus, Search, Sparkles, X } from "lucide-react";
import type { CategoryRecord, RelatedProductCandidate, SeriesRecord } from "@/components/admin/product-editor-types";
import { Button } from "@/components/ui/Button";
import { classNames, formatInr } from "@/lib/format";
import { localProductImages } from "@/lib/local-assets";
import { imageUrl } from "@/lib/media";
import { useFocusTrap } from "@/lib/useFocusTrap";

export function AdminProductThumb({
  slug,
  name,
  coverImage,
  className = "size-14 rounded-xl"
}: {
  slug: string;
  name: string;
  coverImage?: string | null;
  className?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const urls = useMemo(() => {
    const out: string[] = [];
    const push = (raw?: string | null) => {
      const clean = raw?.trim();
      if (!clean) return;
      const u = imageUrl(clean, { fit: "limit", width: 320 });
      if (!out.includes(u)) out.push(u);
    };
    push(coverImage);
    for (const localId of localProductImages(slug) ?? []) {
      push(localId);
    }
    return out;
  }, [slug, coverImage]);

  const src = urls[attempt] ?? null;

  return (
    <div className={classNames("flex shrink-0 items-center justify-center overflow-hidden bg-white p-1", className)}>
      {src ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setAttempt((a) => a + 1)}
          className="h-full w-full object-contain"
        />
      ) : (
        <ImageOff className="size-4 text-muted/60" aria-hidden />
      )}
    </div>
  );
}

function SideDrawerShell({
  open,
  onClose,
  title,
  subtitle,
  manageHref,
  manageLabel,
  wide = false,
  children,
  footer
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  manageHref?: string;
  manageLabel?: string;
  wide?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef, onClose);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[85]">
      <div className="absolute inset-0 bg-scrim/45 backdrop-blur-[1px]" onClick={onClose} aria-hidden />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={classNames(
          "absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-surface shadow-drawer",
          wide ? "max-w-[33rem]" : "max-w-[27rem]"
        )}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h3 className="font-display text-h4 font-bold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-caption text-muted">{subtitle}</p>}
            {manageHref && manageLabel && (
              <Link
                href={manageHref}
                target="_blank"
                className="mt-1.5 inline-flex items-center gap-1 text-caption font-medium text-primary hover:underline"
              >
                {manageLabel}
                <ExternalLink className="size-3" aria-hidden />
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-page text-ink transition-colors hover:bg-subtle"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && <footer className="border-t border-line bg-page/70 px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  );
}

export function PickerFieldButton({
  label,
  required,
  valueText,
  placeholder,
  badge,
  subText,
  onClick,
  icon = "category"
}: {
  label: string;
  required?: boolean;
  valueText?: string | null;
  placeholder: string;
  badge?: string | null;
  subText?: string | null;
  onClick: () => void;
  icon?: "category" | "collection";
}) {
  const Icon = icon === "collection" ? Layers : FolderTree;
  const filled = Boolean(valueText && valueText.trim());
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-caption font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      <button
        type="button"
        onClick={onClick}
        className={classNames(
          "group flex min-h-11 w-full items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2 text-left transition-colors",
          filled
            ? "border-line-strong bg-surface hover:border-primary"
            : "border-amber-300 bg-amber-50/45 hover:border-amber-500"
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon className={classNames("size-4 shrink-0", filled ? "text-primary" : "text-muted")} aria-hidden />
          <span className="min-w-0">
            <span className={classNames("block truncate text-body-sm font-medium", filled ? "text-ink" : "text-muted")}>
              {filled ? valueText : placeholder}
            </span>
            {subText && <span className="block truncate text-[0.6875rem] text-muted">{subText}</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {badge && (
            <span className="rounded-full border border-line bg-subtle px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-muted">
              {badge}
            </span>
          )}
          <ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
        </span>
      </button>
    </div>
  );
}

export function CategoryPickerDrawer({
  open,
  onClose,
  categories,
  selectedCategoryId,
  selectedSubcategoryIds,
  onSelect
}: {
  open: boolean;
  onClose: () => void;
  categories: CategoryRecord[];
  selectedCategoryId: string;
  selectedSubcategoryIds: string[];
  onSelect: (categoryId: string, subcategoryIds: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const topCategories = useMemo(() => categories.filter((c) => !c.parent_id), [categories]);
  const childrenByParent = useMemo(() => {
    const map = new Map<string, CategoryRecord[]>();
    for (const c of categories) {
      if (!c.parent_id) continue;
      const list = map.get(c.parent_id) ?? [];
      list.push(c);
      map.set(c.parent_id, list);
    }
    return map;
  }, [categories]);

  const q = search.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!q) return topCategories;
    return topCategories.filter((cat) => {
      if (cat.name.toLowerCase().includes(q)) return true;
      const subs = childrenByParent.get(cat.id) ?? [];
      return subs.some((s) => s.name.toLowerCase().includes(q));
    });
  }, [topCategories, childrenByParent, q]);

  const toggleSub = (catId: string, subId: string) => {
    const baseSubs = selectedCategoryId === catId ? selectedSubcategoryIds : [];
    const nextSubs = baseSubs.includes(subId) ? baseSubs.filter((x) => x !== subId) : [...baseSubs, subId];
    onSelect(catId, nextSubs);
  };

  return (
    <SideDrawerShell
      open={open}
      onClose={onClose}
      title="Choose Category"
      subtitle="Loaded live from Categories created in your Categories tab."
      manageHref="/admin/categories"
      manageLabel="Manage Categories"
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption text-muted">
            {selectedCategoryId
              ? `${topCategories.find((c) => c.id === selectedCategoryId)?.name ?? selectedCategoryId}`
              : "No category chosen"}
          </span>
          <Button type="button" size="sm" className="rounded-full px-5" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="mb-4 relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search categories or subcategories…"
          className="h-10 w-full rounded-xl border border-line-strong bg-page pl-9 pr-3 text-body-sm text-ink placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none"
        />
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-subtle/40 p-6 text-center text-body-sm text-muted">
          No matching categories found.
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visible.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            const subs = childrenByParent.get(cat.id) ?? [];
            return (
              <li
                key={cat.id}
                className={classNames(
                  "rounded-2xl border p-3 transition-colors",
                  isSelected ? "border-primary bg-primary-soft/25" : "border-line bg-page/55 hover:border-line-strong"
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelect(cat.id, isSelected ? selectedSubcategoryIds : []);
                    if (subs.length === 0) onClose();
                  }}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate text-body-sm font-semibold text-ink">{cat.name}</p>
                    <p className="mt-0.5 text-[0.6875rem] text-muted">
                      {subs.length > 0 ? `${subs.length} subcategories` : "Main category"}
                      {cat.default_gst_rate ? ` · Default GST ${cat.default_gst_rate}%` : ""}
                    </p>
                  </div>
                  <span
                    className={classNames(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border",
                      isSelected ? "border-primary bg-primary text-onprimary" : "border-line bg-surface text-transparent"
                    )}
                  >
                    <Check className="size-3.5" aria-hidden />
                  </span>
                </button>

                {subs.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-line/60 pt-2.5">
                    {subs.map((sub) => {
                      const activeSub = isSelected && selectedSubcategoryIds.includes(sub.id);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => toggleSub(cat.id, sub.id)}
                          className={classNames(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-caption font-medium transition-colors",
                            activeSub
                              ? "border-ink bg-ink text-page"
                              : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink"
                          )}
                        >
                          {activeSub && <Check className="size-3" aria-hidden />}
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SideDrawerShell>
  );
}

export function CollectionPickerDrawer({
  open,
  onClose,
  seriesList,
  selectedSeriesId,
  onSelectSeries,
  onApplyDefaults
}: {
  open: boolean;
  onClose: () => void;
  seriesList: SeriesRecord[];
  selectedSeriesId: string;
  onSelectSeries: (seriesId: string) => void;
  onApplyDefaults?: (series: SeriesRecord, includeSizes: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "collection" | "series">("all");
  const q = search.trim().toLowerCase();

  const visible = useMemo(
    () =>
      seriesList.filter((item) => {
        if (kindFilter !== "all" && (item.kind ?? "series") !== kindFilter) return false;
        if (!q) return true;
        return item.name.toLowerCase().includes(q) || (item.surface ?? "").toLowerCase().includes(q) || (item.frame ?? "").toLowerCase().includes(q);
      }),
    [seriesList, kindFilter, q]
  );

  const selectedObj = seriesList.find((s) => s.id === selectedSeriesId) ?? null;

  return (
    <SideDrawerShell
      open={open}
      onClose={onClose}
      title="Choose Collection / Series"
      subtitle="Loaded live from Collections & Series created in Admin."
      manageHref="/admin/collections"
      manageLabel="Manage Collections & Series"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {selectedObj && onApplyDefaults ? (
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="rounded-full border border-line bg-surface text-caption"
                onClick={() => onApplyDefaults(selectedObj, false)}
              >
                <Sparkles className="size-3.5 text-primary" aria-hidden />
                Auto-fill specs
              </Button>
              {Boolean(selectedObj.sizes?.length) && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="rounded-full border border-line bg-surface text-caption"
                  onClick={() => onApplyDefaults(selectedObj, true)}
                >
                  + Sizes
                </Button>
              )}
            </div>
          ) : (
            <span className="text-caption text-muted">Optional product grouping</span>
          )}
          <Button type="button" size="sm" className="rounded-full px-5" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="mb-3 flex flex-col gap-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search collections or series…"
            className="h-10 w-full rounded-xl border border-line-strong bg-page pl-9 pr-3 text-body-sm text-ink placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {(
            [
              ["all", "All"],
              ["collection", "Collections"],
              ["series", "Series"]
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={classNames(
                "h-8 rounded-full border px-3 text-caption font-semibold transition-colors",
                kindFilter === k ? "border-ink bg-ink text-page" : "border-line bg-page text-muted hover:text-ink"
              )}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        <li>
          <button
            type="button"
            onClick={() => {
              onSelectSeries("");
              onClose();
            }}
            className={classNames(
              "flex w-full items-center justify-between gap-2 rounded-2xl border p-3 text-left transition-colors",
              !selectedSeriesId ? "border-primary bg-primary-soft/25" : "border-line bg-page/55 hover:border-line-strong"
            )}
          >
            <div>
              <p className="text-body-sm font-semibold text-ink">None</p>
              <p className="text-[0.6875rem] text-muted">Do not assign to a collection or series</p>
            </div>
            {!selectedSeriesId && (
              <span className="flex size-6 items-center justify-center rounded-full bg-primary text-onprimary">
                <Check className="size-3.5" aria-hidden />
              </span>
            )}
          </button>
        </li>

        {visible.map((s) => {
          const isSelected = selectedSeriesId === s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  onSelectSeries(s.id);
                  if (!onApplyDefaults) onClose();
                }}
                className={classNames(
                  "flex w-full items-start justify-between gap-3 rounded-2xl border p-3 text-left transition-colors",
                  isSelected ? "border-primary bg-primary-soft/25" : "border-line bg-page/55 hover:border-line-strong"
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-body-sm font-semibold text-ink">{s.name}</p>
                    <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-muted">
                      {s.kind === "collection" ? "Collection" : "Series"}
                    </span>
                  </div>
                  {(s.surface || s.frame) && (
                    <p className="mt-1 line-clamp-2 text-[0.6875rem] text-muted">
                      {[s.surface, s.frame].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {Boolean(s.sizes?.length) && (
                    <p className="mt-1 text-[0.6875rem] text-ink-soft">
                      Sizes: {s.sizes?.slice(0, 4).join(", ")}
                      {(s.sizes?.length ?? 0) > 4 ? ` +${(s.sizes?.length ?? 0) - 4}` : ""}
                    </p>
                  )}
                </div>
                <span
                  className={classNames(
                    "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border",
                    isSelected ? "border-primary bg-primary text-onprimary" : "border-line bg-surface text-transparent"
                  )}
                >
                  <Check className="size-3.5" aria-hidden />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </SideDrawerShell>
  );
}

export function ProductPickerDrawer({
  open,
  onClose,
  title,
  subtitle,
  products,
  categories,
  seriesList,
  currentProductId,
  currentCategoryId,
  selectedIds,
  onChangeSelected,
  maxCount = 12
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  products: RelatedProductCandidate[];
  categories: CategoryRecord[];
  seriesList: SeriesRecord[];
  currentProductId: string | null;
  currentCategoryId?: string;
  selectedIds: string[];
  onChangeSelected: (nextIds: string[]) => void;
  maxCount?: number;
}) {
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<"same" | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("");

  const topCategories = useMemo(() => categories.filter((c) => !c.parent_id), [categories]);
  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );
  const seriesNameById = useMemo(
    () => new Map(seriesList.map((s) => [s.id, s.name])),
    [seriesList]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const full = selectedIds.length >= maxCount;
  const q = search.trim().toLowerCase();

  const sameCategoryCount = useMemo(() => {
    if (!currentCategoryId) return 0;
    return products.filter((p) => p.id !== currentProductId && p.category_id === currentCategoryId).length;
  }, [products, currentProductId, currentCategoryId]);

  useEffect(() => {
    if (!open) return;
    setScope(sameCategoryCount > 0 ? "same" : "all");
    setCategoryFilter("");
  }, [open, sameCategoryCount]);

  const pool = useMemo(() => {
    const others = products.filter((p) => p.id !== currentProductId);
    const matchesQuery = (p: RelatedProductCandidate) => {
      if (!q) return true;
      const cat = p.category_id ? categoryNameById.get(p.category_id) ?? "" : "";
      const ser = p.series_id ? seriesNameById.get(p.series_id) ?? "" : "";
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        ser.toLowerCase().includes(q) ||
        (p.surface ?? "").toLowerCase().includes(q) ||
        (p.frame ?? "").toLowerCase().includes(q)
      );
    };

    const filtered = others.filter((p) => {
      if (!matchesQuery(p)) return false;
      if (categoryFilter) return p.category_id === categoryFilter;
      if (!q && scope === "same" && currentCategoryId && sameCategoryCount > 0) return p.category_id === currentCategoryId;
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aSelected = selectedSet.has(a.id) ? 0 : 1;
      const bSelected = selectedSet.has(b.id) ? 0 : 1;
      if (aSelected !== bSelected) return aSelected - bSelected;
      const aSame = currentCategoryId && a.category_id === currentCategoryId ? 0 : 1;
      const bSame = currentCategoryId && b.category_id === currentCategoryId ? 0 : 1;
      if (aSame !== bSame) return aSame - bSame;
      return a.name.localeCompare(b.name);
    });
  }, [products, currentProductId, q, categoryFilter, scope, currentCategoryId, sameCategoryCount, categoryNameById, seriesNameById, selectedSet]);

  const toggleProduct = (productId: string) => {
    if (maxCount === 1) {
      if (selectedSet.has(productId)) {
        onChangeSelected([]);
      } else {
        onChangeSelected([productId]);
        onClose();
      }
      return;
    }
    if (selectedSet.has(productId)) {
      onChangeSelected(selectedIds.filter((id) => id !== productId));
      return;
    }
    if (selectedIds.length >= maxCount) return;
    onChangeSelected([...selectedIds, productId]);
  };

  return (
    <SideDrawerShell
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      wide
      footer={
        <div className="flex items-center justify-between gap-2">
          <div className="text-caption text-muted">
            <span className="font-semibold text-ink">{selectedIds.length}</span> of {maxCount} products selected
          </div>
          <Button type="button" size="sm" className="rounded-full px-5" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="mb-4 flex flex-col gap-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, frame, or surface…"
            className="h-10 w-full rounded-xl bg-subtle/65 pl-9 pr-3 text-body-sm text-ink placeholder:text-muted/75 focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {currentCategoryId && sameCategoryCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setScope("same");
                setCategoryFilter("");
              }}
              className={classNames(
                "h-8 rounded-full px-3 text-caption font-semibold transition-colors",
                scope === "same" && !categoryFilter ? "bg-ink text-page" : "bg-subtle/70 text-ink-soft hover:text-ink"
              )}
            >
              Same Category ({sameCategoryCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setScope("all");
              setCategoryFilter("");
            }}
            className={classNames(
              "h-8 rounded-full px-3 text-caption font-semibold transition-colors",
              (scope === "all" || sameCategoryCount === 0 || !currentCategoryId) && !categoryFilter
                ? "bg-ink text-page"
                : "bg-subtle/70 text-ink-soft hover:text-ink"
            )}
          >
            All Products ({Math.max(0, products.length - (currentProductId ? 1 : 0))})
          </button>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              if (e.target.value) setScope("all");
            }}
            aria-label="Filter sidebar products by category"
            className="h-8 rounded-full bg-subtle/70 px-3 text-caption text-ink focus:outline-none"
          >
            <option value="">Filter category…</option>
            {topCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="rounded-2xl bg-primary-soft/35 p-2.5">
            <p className="mb-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-ink">
              Picked now ({selectedIds.length}/{maxCount})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {selectedIds.map((pid, idx) => {
                const p = products.find((x) => x.id === pid);
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onChangeSelected(selectedIds.filter((x) => x !== pid))}
                    title="Click to remove"
                    className="inline-flex items-center gap-1.5 rounded-full bg-surface pl-1.5 pr-2.5 py-1 text-caption font-medium text-ink shadow-2xs hover:bg-red-50 hover:text-danger"
                  >
                    <AdminProductThumb
                      slug={p?.slug ?? pid}
                      name={p?.name ?? pid}
                      coverImage={p?.cover_image}
                      className="size-5 rounded-full"
                    />
                    <span className="max-w-[11rem] truncate">
                      {idx + 1}. {p?.name ?? pid}
                    </span>
                    <X className="size-3 shrink-0 opacity-70" aria-hidden />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {pool.length === 0 ? (
        <div className="rounded-2xl bg-subtle/45 p-6 text-center text-body-sm text-muted">
          No matching products found. Try switching to &ldquo;All Products&rdquo; or clearing the search box.
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {pool.map((p) => {
            const isSelected = selectedSet.has(p.id);
            const serName = p.series_id ? seriesNameById.get(p.series_id) : null;
            const catName = p.category_id ? categoryNameById.get(p.category_id) : null;
            const priceLabel =
              p.min_price_inr && p.min_price_inr > 0
                ? `From ${formatInr(p.min_price_inr)}`
                : p.enquiry_only
                  ? "Price on request"
                  : null;
            const disabledAdd = maxCount > 1 && !isSelected && full;

            return (
              <li
                key={p.id}
                className={classNames(
                  "flex items-center gap-3 rounded-2xl p-2.5 transition-colors",
                  isSelected
                    ? "bg-emerald-50/80 ring-1 ring-emerald-500/35"
                    : "bg-subtle/45 hover:bg-subtle/80"
                )}
              >
                <AdminProductThumb
                  slug={p.slug}
                  name={p.name}
                  coverImage={p.cover_image}
                  className="size-16 rounded-xl shadow-2xs"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {serName && (
                      <span className="rounded-full bg-surface px-2 py-0.5 text-[0.625rem] font-semibold text-ink-soft">
                        {serName}
                      </span>
                    )}
                    {catName && (
                      <span className="text-[0.6875rem] text-muted">{catName}</span>
                    )}
                    {p.published === false && (
                      <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-semibold text-amber-900">
                        Draft
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-body-sm font-semibold leading-snug text-ink">
                    {p.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.6875rem] text-muted">
                    {priceLabel && <span className="font-semibold text-ink">{priceLabel}</span>}
                    {p.surface && <span className="truncate">· {p.surface}</span>}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={disabledAdd}
                  onClick={() => toggleProduct(p.id)}
                  className={classNames(
                    "inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-caption font-semibold transition-colors",
                    isSelected
                      ? "bg-emerald-700 text-white hover:bg-danger"
                      : disabledAdd
                        ? "cursor-not-allowed bg-surface/60 text-muted/50"
                        : "bg-ink text-page hover:bg-primary"
                  )}
                  title={
                    isSelected
                      ? "Click to remove"
                      : disabledAdd
                        ? `Maximum ${maxCount} allowed`
                        : "Add to list"
                  }
                >
                  {isSelected ? (
                    <>
                      <Check className="size-3.5" aria-hidden />
                      Added
                    </>
                  ) : (
                    <>
                      <Plus className="size-3.5" aria-hidden />
                      Add
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </SideDrawerShell>
  );
}
