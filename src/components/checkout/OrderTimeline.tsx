"use client";

import { Ban, Check, Circle, Clock, Home, Minus, Package, RotateCcw, Truck } from "lucide-react";
import { classNames, formatDate, formatDateTime } from "@/lib/format";
import { buildTimeline, type StepState } from "@/components/checkout/order-display";
import type { Order, OrderStatus } from "@/types";

const STEP_ICONS: Record<string, typeof Check> = {
  placed: Circle,
  confirmed: Check,
  ready_to_pack: Package,
  packed: Package,
  processing: Package,
  ready_to_dispatch: Package,
  dispatched: Truck,
  out_for_delivery: Truck,
  delivered: Home,
  payment_pending: Clock,
  payment_failed: Ban,
  cancelled: Ban,
  return_requested: RotateCcw,
  refund_processing: Clock,
  refunded: Check
};

const STATE_LABEL: Record<StepState, string> = {
  complete: "Done",
  current: "Current",
  upcoming: "Pending",
  not_recorded: "Not recorded",
  halted: "Stopped"
};

const STATE_CLASS: Record<StepState, string> = {
  complete: "bg-[var(--pm-paper-tint)] text-[var(--pm-paper-ink)] border-0",
  current: "bg-[var(--pm-offer-accent)] text-[var(--pm-offer-on-accent)] border-0",
  upcoming: "bg-subtle text-muted border-0",
  not_recorded: "border border-dashed border-line-strong bg-surface text-muted",
  halted: "bg-danger-wash text-danger border-0"
};

/**
 * Fulfilment timeline. Every stage is text plus icon — colour is never the only
 * signal — and stages with no logged event are labelled "not recorded" rather
 * than implied.
 */
export function OrderTimeline({ order, compact = false }: { order: Order; compact?: boolean }) {
  const steps = buildTimeline(order);

  return (
    <ol className="relative flex flex-col">
      {steps.map((entry, index) => {
        const Icon = STEP_ICONS[entry.key] ?? Circle;
        const last = index === steps.length - 1;
        const muted = entry.state === "upcoming" || entry.state === "not_recorded";
        return (
          <li key={entry.key} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && (
              <span
                aria-hidden
                className={classNames(
                  "absolute left-[0.875rem] top-8 h-[calc(100%-2rem)] w-[2px] rounded-full",
                  entry.state === "complete" ? "bg-[var(--pm-paper-border)]" : "bg-hair"
                )}
              />
            )}
            <span
              aria-hidden
              className={classNames(
                "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full",
                STATE_CLASS[entry.state]
              )}
            >
              {entry.state === "not_recorded" ? <Minus className="size-3.5" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
            </span>

            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <p className={classNames("text-body-sm font-semibold", muted ? "text-muted" : "text-ink")}>
                  {entry.label}
                </p>
                <span
                  className={classNames(
                    "rounded-full px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.06em]",
                    entry.state === "complete" && "bg-[var(--pm-paper-tint)] text-[var(--pm-paper-ink)]",
                    entry.state === "current" && "bg-[var(--pm-offer-accent)] text-[var(--pm-offer-on-accent)]",
                    entry.state === "upcoming" && "bg-subtle text-muted",
                    entry.state === "not_recorded" && "border border-dashed border-line-strong text-muted",
                    entry.state === "halted" && "bg-danger-wash text-danger"
                  )}
                >
                  {STATE_LABEL[entry.state]}
                </span>
                {entry.at && (
                  <span className="tabular text-caption text-muted">
                    {compact ? formatDate(entry.at) : formatDateTime(entry.at)}
                  </span>
                )}
              </div>
              {entry.detail && <p className="text-caption text-muted">{entry.detail}</p>}
              {entry.location && (
                <p className="text-caption text-muted">
                  {entry.state === "complete" || entry.state === "current" ? "At: " : ""}
                  {entry.location}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Plain-text fallback of the same path, used by tracking for screen readers. */
export function timelineSummary(order: Order): string {
  const steps = buildTimeline(order);
  const reached = steps.filter((s) => s.state === "complete" || s.state === "current");
  return `${reached.length} of ${steps.length} recorded stages. Latest: ${reached.at(-1)?.label ?? order.status.replace(/_/g, " ")}.`;
}

export function statusToLabel(status: OrderStatus): string {
  return status.replace(/_/g, " ");
}
