"use client";

import { useState } from "react";
import { BadgeCheck, Ticket, X } from "lucide-react";
import { useLiveCoupons } from "@/components/checkout/coupon-store";
import { Button } from "@/components/ui/Button";
import { classNames, formatInr } from "@/lib/format";
import type { CartTotals, Coupon } from "@/types";

export interface CouponStatus {
  applied: boolean;
  message: string | null;
}

function couponBadgeText(c: Coupon): string {
  if (c.kind === "percent") return `${c.value}% OFF`;
  return `${formatInr(c.value)} OFF`;
}

function AppliedCoupon({
  code,
  totals,
  status,
  onClear
}: {
  code: string;
  totals: CartTotals;
  status: CouponStatus | null;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-[var(--pm-paper-soft)] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-body-sm font-semibold text-[var(--pm-paper-ink)]">
          <BadgeCheck className="size-4 text-success" aria-hidden />
          <span className="tabular font-mono uppercase tracking-[0.06em]">{code}</span>
          <span className="sr-only">Coupon applied</span>
        </p>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-caption font-medium text-muted transition-colors hover:text-danger"
        >
          <X className="size-3.5" aria-hidden />
          Remove
        </button>
      </div>
      {totals.discountInr > 0 ? (
        <p className="text-caption leading-relaxed text-success">
          Saved {formatInr(totals.discountInr)} on your order totals.
        </p>
      ) : (
        <p role="status" className="text-caption leading-relaxed text-warning">
          {status?.message ?? "No discount is showing for this cart yet."}
        </p>
      )}
    </div>
  );
}

export function CouponControl({
  appliedCode,
  totals,
  status,
  availableCoupons,
  subtotalInr,
  validate,
  onApply,
  onClear
}: {
  appliedCode: string | null;
  totals: CartTotals;
  status?: CouponStatus | null;
  availableCoupons?: Coupon[];
  subtotalInr?: number | null;
  /** Asks the server whether this code works for the cart. Resolves with a message when it does not. */
  validate: (code: string) => Promise<{ ok: boolean; message?: string }>;
  onApply: (code: string) => void;
  onClear: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState<string | null>(null);
  const couponFeed = useLiveCoupons();
  const coupons = (availableCoupons ?? couponFeed.coupons).filter((c) => c.active);

  if (appliedCode) return <AppliedCoupon code={appliedCode} totals={totals} status={status ?? null} onClear={onClear} />;

  const applyCode = async (raw: string) => {
    const value = raw.trim().toUpperCase();
    if (!value) {
      setError("Enter a code first.");
      return;
    }
    setCheckingCode(value);
    try {
      const result = await validate(value);
      if (result.ok) {
        setError(null);
        setCode("");
        onApply(value);
      } else {
        setError(result.message ?? `${value} is not valid for this cart.`);
      }
    } catch {
      setError("The code could not be checked right now. Try again shortly.");
    } finally {
      setCheckingCode(null);
    }
  };

  return (
    // A div, not a form: this control also sits inside the checkout form and forms cannot nest.
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <input
            id="coupon-code-input"
            aria-label="Coupon code"
            type="text"
            value={code}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setError(null);
            }}
            placeholder="Enter coupon code"
            autoComplete="off"
            maxLength={24}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "coupon-code-error" : undefined}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void applyCode(code);
              }
            }}
            className="h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-body-sm text-ink placeholder:text-muted transition-colors hover:border-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
          />
          {error && (
            <p id="coupon-code-error" role="alert" className="mt-1.5 text-caption font-medium text-danger">
              {error}
            </p>
          )}
        </div>
        <Button
          type="button"
          onClick={() => void applyCode(code)}
          variant="secondary"
          className="h-11 shrink-0 rounded-xl"
          disabled={checkingCode !== null}
        >
          <Ticket className="size-4" aria-hidden />
          {checkingCode === code.trim().toUpperCase() && checkingCode !== "" ? "Checking…" : "Apply"}
        </Button>
      </div>

      {coupons.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-muted">
            Quick-apply coupons
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {coupons.map((c) => {
              const min = c.minimumOrderInr ?? 0;
              const currentSub = subtotalInr ?? totals.subtotalInr ?? 0;
              const remaining = min > 0 && currentSub > 0 && currentSub < min ? min - currentSub : 0;
              const isCheckingThis = checkingCode === c.code.toUpperCase();
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={checkingCode !== null}
                  onClick={() => void applyCode(c.code)}
                  className={classNames(
                    "group flex items-center justify-between gap-2.5 rounded-xl bg-surface px-3.5 py-2.5 text-left transition-all hover:bg-[var(--pm-paper-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    remaining > 0 && "opacity-80"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded-md px-2 py-0.5 font-mono text-[0.75rem] font-bold tracking-wider"
                        style={{
                          backgroundColor: "var(--pm-paper-tint)",
                          color: "var(--pm-paper-ink)"
                        }}
                      >
                        {c.code}
                      </span>
                      <span className="text-caption font-bold text-ink">{couponBadgeText(c)}</span>
                    </div>
                    <p className="mt-1 truncate text-[0.6875rem] text-muted">
                      {remaining > 0
                        ? `Add ${formatInr(remaining)} more (min ${formatInr(min)})`
                        : c.description?.trim() || (min > 0 ? `Min order ${formatInr(min)}` : "Applies to this order")}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-semibold text-ink transition-colors group-hover:bg-primary group-hover:text-onprimary">
                    {isCheckingThis ? "…" : "Apply"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
