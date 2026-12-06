"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, ExternalLink, FolderTree, Layers, Search, Sparkles, X } from "lucide-react";
import type { CategoryRecord, SeriesRecord } from "@/components/admin/product-editor-types";
import { Button } from "@/components/ui/Button";
import { classNames } from "@/lib/format";
import { useFocusTrap } from "@/lib/useFocusTrap";

function SideDrawerShell({
  open,
  onClose,
  title,
  subtitle,
  manageHref,
  manageLabel,
  children,
  footer
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  manageHref: string;
  manageLabel: string;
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
        className="absolute inset-y-0 right-0 flex w-full max-w-[27rem] flex-col border-l border-line bg-surface shadow-drawer"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h3 className="font-display text-h4 font-bold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-caption text-muted">{subtitle}</p>}
            <Link
              href={manageHref}
              target="_blank"
              className="mt-1.5 inline-flex items-center gap-1 text-caption font-medium text-primary hover:underline"
            >
              {manageLabel}
              <ExternalLink className="size-3" aria-hidden />
            </Link>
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
