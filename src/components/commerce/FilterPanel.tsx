"use client";

import { useRef } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Collapsible } from "@/components/ui/Accordion";
import { categories, isStorefrontListed, products, seriesList } from "@/lib/catalog";
import { DEMO_PRICING_ENABLED, PRICES_ARE_LIVE } from "@/lib/config";
import { activeFilterCount, countByCategory, FILTER_SIZE_OPTIONS, PRICE_BANDS } from "@/lib/filters";
import { filtersToQuery } from "@/lib/listing-query";
import { classNames } from "@/lib/format";
import { useFocusTrap } from "@/lib/useFocusTrap";
import type { PriceBand, ProductFilterState, SortKey } from "@/types";

export interface FilterTarget {
  /** Route that renders the listing, e.g. `/shop` or `/shop/chalk-boards`. */
  basePath: string;
  /** Set when the route already fixes the category, so it is not re-offered. */
  lockedCategoryId?: string | null;
  lockedSubcategoryId?: string | null;
}

interface FilterPanelProps extends Omit<FilterTarget, "basePath"> {
  filters: ProductFilterState;
  sort: SortKey;
  onChange: (next: ProductFilterState) => void;
  onClear: () => void;
}

export function FilterPanel({ filters, sort, lockedCategoryId, lockedSubcategoryId, onChange, onClear }: FilterPanelProps) {
  const active = activeFilterCount(filters);
  const lockedCategory = categories.find((c) => c.id === lockedCategoryId) ?? null;
  const catCounts = countByCategory();
  const visibleCategories = categories.filter((c) => (catCounts[c.id] ?? 0) > 0);
  const visibleSeries = seriesList.filter((s) => products.some((p) => p.seriesId === s.id && isStorefrontListed(p)));

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
        <h2 className="font-sans text-body font-semibold text-ink">
          Filters{active > 0 ? ` · ${active}` : ""}
        </h2>
        {active > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-caption font-medium underline underline-offset-4 transition-opacity hover:opacity-80"
            style={{ color: "var(--pm-paper-ink)" }}
          >
            <X className="size-3.5" aria-hidden />
            Clear all
          </button>
        )}
      </div>

      {!lockedCategory && (
        <Collapsible title="Category" defaultOpen>
          <ul className="flex flex-col gap-0.5">
            <li>
              <RowLink href={`/shop${filtersToQuery({ ...filters, categoryId: null, subcategoryId: null }, sort, 1)}`} active={!filters.categoryId}>
                All categories
              </RowLink>
            </li>
            {visibleCategories.map((category) => (
              <li key={category.id}>
                <RowLink
                  href={`/shop/${category.slug}${filtersToQuery({ ...filters, categoryId: null, subcategoryId: null }, sort, 1)}`}
                  active={filters.categoryId === category.id}
                >
                  {category.name}
                </RowLink>
              </li>
            ))}
          </ul>
        </Collapsible>
      )}

      {lockedCategory && lockedCategory.subcategories.length > 0 && (
        <Collapsible title="Subcategory" defaultOpen>
          <ul className="flex flex-col gap-0.5">
            <li>
              <RowLink href={`/shop/${lockedCategory.slug}${filtersToQuery({ ...filters, categoryId: null, subcategoryId: null }, sort, 1)}`} active={!lockedSubcategoryId}>
                All {lockedCategory.name.toLowerCase()}
              </RowLink>
            </li>
            {lockedCategory.subcategories.map((sub) => (
              <li key={sub.id}>
                <RowLink
                  href={`/shop/${lockedCategory.slug}/${sub.id}${filtersToQuery({ ...filters, categoryId: null, subcategoryId: null }, sort, 1)}`}
                  active={lockedSubcategoryId === sub.id}
                >
                  {sub.name}
                </RowLink>
              </li>
            ))}
          </ul>
        </Collapsible>
      )}

      {visibleSeries.length > 0 && (
        <Collapsible
          title={
            visibleSeries.every((s) => s.kind === "collection")
              ? "Collection"
              : visibleSeries.every((s) => s.kind !== "collection")
                ? "Series"
                : "Collection / Series"
          }
          defaultOpen
        >
          <ul className="flex flex-col gap-2">
            {visibleSeries.map((series) => (
              <li key={series.id}>
                <CheckRow
                  label={series.name}
                  hint={series.blurb || series.surface || undefined}
                  checked={filters.seriesIds.includes(series.id)}
                  onToggle={() =>
                    onChange({
                      ...filters,
                      seriesIds: filters.seriesIds.includes(series.id)
                        ? filters.seriesIds.filter((id) => id !== series.id)
                        : [...filters.seriesIds, series.id]
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </Collapsible>
      )}

      <Collapsible title="Dimensions">
        <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
          {FILTER_SIZE_OPTIONS.map((size) => (
            <li key={size.id}>
              <CheckRow
                label={size.label}
                checked={filters.sizeIds.includes(size.id)}
                onToggle={() =>
                  onChange({
                    ...filters,
                    sizeIds: filters.sizeIds.includes(size.id)
                      ? filters.sizeIds.filter((id) => id !== size.id)
                      : [...filters.sizeIds, size.id]
                  })
                }
              />
            </li>
          ))}
        </ul>
      </Collapsible>

      <Collapsible title="Board type">
        <Segmented
          label="Board type"
          value={filters.boardType}
          options={[
            { value: "any", label: "Any" },
            { value: "non-magnetic", label: "Non-magnetic" },
            { value: "magnetic", label: "Magnetic" },
            { value: "ceramic", label: "Ceramic" }
          ]}
          onChange={(value) => onChange({ ...filters, boardType: value as ProductFilterState["boardType"] })}
        />
      </Collapsible>

      <Collapsible title="Writing surface">
        <Segmented
          label="Writing surface"
          value={filters.surfaceKind}
          options={[
            { value: "any", label: "Any" },
            { value: "marker", label: "Marker" },
            { value: "chalk", label: "Chalk" },
            { value: "pin-up", label: "Pin-up" }
          ]}
          onChange={(value) => onChange({ ...filters, surfaceKind: value as ProductFilterState["surfaceKind"] })}
        />
      </Collapsible>

      <Collapsible title="Sides">
        <Segmented
          label="Sides"
          value={filters.doubleSided}
          options={[
            { value: "any", label: "Any" },
            { value: "yes", label: "Both side" },
            { value: "no", label: "Single side" }
          ]}
          onChange={(value) => onChange({ ...filters, doubleSided: value as ProductFilterState["doubleSided"] })}
        />
      </Collapsible>

      <Collapsible title="Availability">
        <Segmented
          label="Availability"
          value={filters.availability}
          options={[
            { value: "any", label: "Any" },
            { value: "in_stock", label: "Ready to ship" }
          ]}
          onChange={(value) => onChange({ ...filters, availability: value as ProductFilterState["availability"] })}
        />
      </Collapsible>

      {(PRICES_ARE_LIVE || DEMO_PRICING_ENABLED) && (
        <Collapsible title={PRICES_ARE_LIVE ? "Price range" : "Demo price band"}>
          <ul className="flex flex-col gap-2">
            {PRICE_BANDS.map((band) => (
              <li key={band.value}>
                <RadioRow
                  name="priceBand"
                  label={band.label}
                  checked={filters.priceBand === band.value}
                  onChange={() => onChange({ ...filters, priceBand: band.value as PriceBand })}
                />
              </li>
            ))}
          </ul>
          <p className="pt-2 text-caption leading-snug text-muted">
            {PRICES_ARE_LIVE
              ? "Filter by GST-inclusive unit price."
              : "Offline preview rate card. Plusmark quotes per series, size and quantity."}
          </p>
        </Collapsible>
      )}
    </div>
  );
}

export function FilterDrawer({ open, onClose, ...panelProps }: FilterPanelProps & { open: boolean; onClose: () => void }) {
  const drawerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, drawerRef, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
      <button type="button" className="absolute inset-0 bg-scrim/40" onClick={onClose} aria-label="Close filters" />
      <div ref={drawerRef} tabIndex={-1} className="absolute inset-y-0 left-0 flex w-[min(22rem,92vw)] flex-col bg-surface shadow-drawer pm-slide-in-left">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="font-sans text-body font-semibold text-ink">Refine</span>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-xs text-muted transition-colors hover:bg-subtle"
            aria-label="Close filters"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <FilterPanel {...panelProps} />
        </div>
        <div className="border-t border-line p-4">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-full items-center justify-center rounded-md bg-primary text-body-sm font-medium text-onprimary transition-colors hover:bg-primary-strong"
          >
            Show results
          </button>
        </div>
      </div>
    </div>
  );
}

function RowLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? "true" : undefined}
      className={classNames(
        "-mx-2 block rounded-md px-2.5 py-1.5 text-body-sm transition-colors",
        active ? "font-semibold" : "text-muted hover:bg-[var(--pm-paper-soft)] hover:text-ink"
      )}
      style={
        active
          ? {
              backgroundColor: "var(--pm-paper-tint)",
              color: "var(--pm-paper-ink)"
            }
          : undefined
      }
    >
      {children}
    </Link>
  );
}

function CheckRow({ label, hint, checked, onToggle }: { label: string; hint?: string; checked: boolean; onToggle: () => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-body-sm text-muted hover:text-ink">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={onToggle} />
      <span
        className={classNames(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2",
          checked ? "font-semibold" : "border-line-strong bg-surface"
        )}
        style={
          checked
            ? {
                backgroundColor: "var(--pm-paper-accent)",
                borderColor: "var(--pm-paper-accent)",
                color: "var(--pm-offer-on-accent)"
              }
            : undefined
        }
        aria-hidden
      >
        {checked && <Check className="size-3" />}
      </span>
      <span className="min-w-0">
        <span className="block leading-snug">{label}</span>
        {hint && <span className="block text-caption leading-snug text-muted">{hint}</span>}
      </span>
    </label>
  );
}

function RadioRow({ name, label, checked, onChange }: { name: string; label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-body-sm text-muted hover:text-ink">
      <input type="radio" name={name} className="peer sr-only" checked={checked} onChange={onChange} />
      <span
        className={classNames(
          "flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2",
          !checked && "border-line-strong bg-surface"
        )}
        style={checked ? { borderColor: "var(--pm-paper-accent)" } : undefined}
        aria-hidden
      >
        {checked && <span className="size-2 rounded-full" style={{ backgroundColor: "var(--pm-paper-accent)" }} />}
      </span>
      {label}
    </label>
  );
}

function Segmented({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={classNames(
              "h-9 rounded-full border-0 px-3 text-caption font-medium transition-colors",
              selected
                ? "font-semibold"
                : "bg-subtle/60 text-muted hover:bg-[var(--pm-paper-soft)] hover:text-ink"
            )}
            style={
              selected
                ? {
                    backgroundColor: "var(--pm-paper-tint)",
                    color: "var(--pm-paper-ink)"
                  }
                : undefined
            }
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
