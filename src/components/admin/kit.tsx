"use client";

import { classNames } from "@/lib/format";

/** Shared admin form & section primitives with crisp borders for clear field boundaries. */
export const inputCls =
  "h-10 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-body-sm text-ink shadow-2xs transition-colors placeholder:text-muted/65 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:border-line disabled:bg-subtle disabled:text-muted";

export function Labelled({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={classNames("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-caption font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="text-caption text-muted">{hint}</span>}
    </label>
  );
}

export function Input({
  label,
  hint,
  className,
  ...rest
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Labelled label={label} hint={hint} className={className}>
      <input {...rest} className={inputCls} />
    </Labelled>
  );
}

export function Area({
  label,
  hint,
  className,
  rows = 4,
  ...rest
}: { label: string; hint?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Labelled label={label} hint={hint} className={className}>
      <textarea rows={rows} {...rest} className={classNames(inputCls, "h-auto min-h-[6.5rem] py-2.5 leading-relaxed")} />
    </Labelled>
  );
}

export function Pick({
  label,
  value,
  onChange,
  options,
  className,
  hint,
  disabled
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
  className?: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <Labelled label={label} hint={hint} className={className}>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </Labelled>
  );
}

export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (value: boolean) => void; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 text-body-sm text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 accent-[rgb(var(--c-primary))]" />
      <span>
        {label}
        {hint && <span className="block text-caption text-muted">{hint}</span>}
      </span>
    </label>
  );
}

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-50 text-amber-900",
  red: "bg-rose-50 text-rose-800",
  blue: "bg-subtle text-ink",
  grey: "bg-subtle/70 text-muted"
};

export function Pill({ tone = "grey", children }: { tone?: keyof typeof TONES | string; children: React.ReactNode }) {
  return (
    <span className={classNames("inline-flex items-center rounded-full px-2.5 py-0.5 text-caption font-medium", TONES[tone] ?? TONES.grey)}>
      {children}
    </span>
  );
}

export function statusTone(status: string): string {
  if (["delivered", "paid", "confirmed", "ready_to_dispatch", "published", "captured", "processed", "sent", "refunded", "approved", "received"].includes(status)) return "green";
  if (["cancelled", "failed", "payment_failed", "rejected", "returned"].includes(status)) return "red";
  if (["payment_pending", "pending", "requested", "return_requested", "refund_processing", "partially_refunded", "needs_attention"].includes(status)) return "amber";
  if (["dispatched", "processing", "ready_to_pack", "packed", "in_transit", "out_for_delivery", "pickup_scheduled"].includes(status)) return "blue";
  return "grey";
}

/**
 * Storefront-inspired artistic divider (perforated dashed receipt rule with diamond motif,
 * serrated paper-cut zigzag seam, or side-notched bill tear line).
 */
export function PaperCutDivider({
  variant = "receipt",
  label,
  className
}: {
  variant?: "receipt" | "zigzag" | "notch";
  label?: string;
  className?: string;
}) {
  if (variant === "zigzag") {
    return (
      <div className={classNames("relative py-1", className)} aria-hidden={!label}>
        <div className="pm-paper-edge-hair" />
        {label && (
          <span className="mt-1.5 block text-center text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--pm-paper-ink)]/70">
            {label}
          </span>
        )}
      </div>
    );
  }
  if (variant === "notch") {
    return <div className={classNames("pm-receipt-tear my-2", className)} aria-hidden />;
  }
  return (
    <div className={classNames("flex items-center gap-3 py-1", className)} aria-hidden={!label}>
      <span className="h-px flex-1 border-t border-dashed border-[var(--pm-paper-border)]" />
      <span className="inline-flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--pm-paper-ink)]/75">
        <span className="size-1.5 rotate-45 rounded-[1px] bg-[var(--pm-paper-border)]" />
        {label && <span>{label}</span>}
        {label && <span className="size-1.5 rotate-45 rounded-[1px] bg-[var(--pm-paper-border)]" />}
      </span>
      <span className="h-px flex-1 border-t border-dashed border-[var(--pm-paper-border)]" />
    </div>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface shadow-[0_2px_8px_rgba(12,74,110,0.045)]">
      <header className="flex flex-wrap items-center justify-between gap-2 bg-[var(--pm-paper-soft)]/55 px-5 py-3.5 sm:px-6">
        <h2 className="font-display text-h4 font-bold text-ink">{title}</h2>
        {aside && <div className="min-w-0 max-w-full">{aside}</div>}
      </header>
      <div className="pm-receipt-tear px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

export function SimpleTable({
  head,
  rows,
  empty = "Nothing here yet."
}: {
  head: string[];
  rows: React.ReactNode[][];
  empty?: string;
}) {
  if (!rows.length) return <p className="py-6 text-center text-body-sm text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-left text-body-sm">
        <thead>
          <tr className="border-b border-line/80 text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
            {head.map((h) => (
              <th key={h} className="px-3 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/50">
          {rows.map((cells, i) => (
            <tr key={i} className="align-top transition-colors hover:bg-subtle/40">
              {cells.map((cell, j) => (
                <td key={j} className="px-3 py-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Loading({ what = "Loading" }: { what?: string }) {
  return (
    <p role="status" className="py-8 text-center text-body-sm text-muted">
      {what}…
    </p>
  );
}

export function ErrorLine({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-body-sm text-red-800">
      <span>{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-medium underline underline-offset-4">
          Try again
        </button>
      )}
    </div>
  );
}
