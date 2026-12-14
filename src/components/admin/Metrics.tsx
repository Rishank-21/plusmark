"use client";

import Link from "next/link";
import { Breadcrumbs } from "@/components/ui/Nav";
import { DemoBadge } from "@/components/ui/Badge";
import { classNames } from "@/lib/format";

/**
 * Page furniture shared by every admin screen: serif title, breadcrumb trail,
 * optional lede and a right-aligned action slot.
 */
export function AdminPageHeader({
  title,
  lede,
  crumbs,
  actions,
  demo,
  className
}: {
  title: string;
  lede?: string;
  crumbs: { label: string; href?: string }[];
  actions?: React.ReactNode;
  /** Marks the whole screen as prototype figures rather than Plusmark data. */
  demo?: boolean;
  className?: string;
}) {
  return (
    <header className={classNames("pm-offer-paper-cut-wrap pb-5", className)}>
      <div className="pm-paper-slip rounded-t-2xl border border-b-0 border-[var(--pm-board-mat-border)] px-5 py-4 sm:px-6">
        <Breadcrumbs trail={crumbs} />
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="flex flex-wrap items-center gap-2.5 font-display text-h1 font-extrabold tracking-[-0.02em] leading-tight text-ink">
              <span className="min-w-0">{title}</span>
              {demo && <DemoBadge label="Demo data" />}
            </h1>
            {lede && <p className="max-w-reading text-body-sm text-[var(--pm-paper-ink)]/80">{lede}</p>}
          </div>
          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
          )}
        </div>
      </div>
      <div className="border-t border-dashed border-[var(--pm-paper-border)]/75" aria-hidden />
      <div className="pm-paper-edge-soft pointer-events-none" aria-hidden />
    </header>
  );
}

/** Hairline-free tonal metric strip. */
export function StatStrip({
  items,
  caption
}: {
  items: { label: string; value: string; note?: string; href?: string }[];
  caption?: string;
}) {
  return (
    <section aria-label={caption ?? "Key figures"}>
      {caption && <h2 className="pm-eyebrow pb-2.5">{caption}</h2>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex flex-col justify-between gap-1.5 rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface px-4 py-3.5 shadow-[0_1px_4px_rgba(12,74,110,0.04)]"
          >
            <div className="space-y-1.5">
              <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">{item.label}</dt>
              <dd className="tabular text-price font-semibold leading-none text-ink">
                {item.href ? (
                  <Link
                    href={item.href}
                    className="rounded-xs underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink"
                  >
                    {item.value}
                  </Link>
                ) : (
                  item.value
                )}
              </dd>
            </div>
            {item.note && (
              <p className="border-t border-dashed border-[var(--pm-paper-border)]/70 pt-1.5 text-[0.6875rem] leading-snug text-muted">
                {item.note}
              </p>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Compact borderless table of label/value rows. */
export function MetricsTable({
  title,
  rows,
  note
}: {
  title: string;
  rows: { label: string; value: string; href?: string }[];
  note?: string;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="pm-eyebrow">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface p-1.5 shadow-[0_1px_4px_rgba(12,74,110,0.035)]">
        <table className="w-full border-collapse text-left">
          <tbody className="divide-y divide-dashed divide-[var(--pm-paper-border)]/60">
            {rows.map((row) => (
              <tr key={row.label} className="transition-colors hover:bg-surface/70">
                <th scope="row" className="w-1/2 px-3.5 py-2.5 text-body-sm font-normal text-muted">
                  {row.href ? (
                    <Link
                      href={row.href}
                      className="rounded-xs text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink"
                    >
                      {row.label}
                    </Link>
                  ) : (
                    row.label
                  )}
                </th>
                <td className="px-3.5 py-2.5 text-right tabular text-body-sm font-medium text-ink">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <p className="text-[0.6875rem] leading-snug text-muted">{note}</p>}
    </section>
  );
}

/**
 * Bars for the reports screen. Lengths are real counts divided by the largest
 * count in the same set — nothing here is invented.
 */
export function DemoBars({
  title,
  rows,
  unit,
  note
}: {
  title: string;
  rows: { label: string; value: number; secondary?: string }[];
  unit: string;
  note?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="pm-eyebrow">{title}</h2>
        <span className="text-[0.625rem] uppercase tracking-[0.1em] text-muted">{unit}</span>
      </div>
      <ul className="flex flex-col gap-1.5 rounded-2xl bg-subtle/50 p-3">
        {rows.map((row) => (
          <li key={row.label} className="flex flex-col gap-1.5 rounded-xl bg-surface px-3.5 py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-body-sm text-ink">{row.label}</span>
              <span className="shrink-0 tabular text-body-sm font-medium text-ink">
                {row.value.toLocaleString("en-IN")}
                {row.secondary && <span className="ml-2 font-normal text-muted">{row.secondary}</span>}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.round((row.value / max) * 100)}%` }}
                role="img"
                aria-label={`${row.label}: ${row.value} ${unit} (${Math.round((row.value / max) * 100)}% of the largest in this set)`}
              />
            </div>
          </li>
        ))}
      </ul>
      {note && <p className="text-[0.6875rem] leading-snug text-muted">{note}</p>}
    </section>
  );
}

/** Quiet borderless surface panel. */
export function AdminPanel({
  title,
  description,
  aside,
  children,
  className,
  padded = true
}: {
  title: string;
  description?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section
      className={classNames(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface shadow-[0_2px_8px_rgba(12,74,110,0.045)]",
        className
      )}
    >
      <div className="flex flex-col gap-1 bg-[var(--pm-paper-soft)]/50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-display text-h4 font-bold leading-tight text-ink">{title}</h2>
          {description && <p className="text-caption text-muted">{description}</p>}
        </div>
        {aside && <div className="flex shrink-0 items-center gap-2 pt-1 sm:pt-0">{aside}</div>}
      </div>
      <div className={classNames("pm-receipt-tear min-w-0", padded ? "p-5 sm:p-6" : "overflow-hidden bg-surface")}>
        {children}
      </div>
    </section>
  );
}
