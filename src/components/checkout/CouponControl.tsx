"use client";

import { useState } from "react";
import { BadgeCheck, Ticket, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/format";
import type { CartTotals } from "@/types";

/**
 * Coupon entry. Every code is checked by the server for this exact cart, shopper and delivery state,
 * so public codes, codes meant for one customer and first-order codes all work the same way here.
 */
export interface CouponStatus {
  applied: boolean;
  message: string | null;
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
    <div className="flex flex-col gap-2 rounded-sm border border-line bg-subtle/40 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-body-sm font-medium text-ink">
          <BadgeCheck className="size-4 text-success" aria-hidden />
          <span className="tabular uppercase tracking-[0.06em]">{code}</span>
          <span className="sr-only">Coupon applied</span>
        </p>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 rounded-xs px-1.5 py-1 text-caption text-muted transition-colors hover:bg-subtle hover:text-danger"
        >
          <X className="size-3.5" aria-hidden />
          Remove
        </button>
      </div>
      {totals.discountInr > 0 ? (
        <p className="text-caption leading-relaxed text-success">
          Discount of {formatInr(totals.discountInr)} is included in the totals below.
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
  validate,
  onApply,
  onClear
}: {
  appliedCode: string | null;
  totals: CartTotals;
  status?: CouponStatus | null;
  /** Asks the server whether this code works for the cart. Resolves with a message when it does not. */
  validate: (code: string) => Promise<{ ok: boolean; message?: string }>;
  onApply: (code: string) => void;
  onClear: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  if (appliedCode) return <AppliedCoupon code={appliedCode} totals={totals} status={status ?? null} onClear={onClear} />;

  const submit = async (event?: { preventDefault: () => void }) => {
    event?.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) {
      setError("Enter a code first.");
      return;
    }
    setChecking(true);
    try {
      const result = await validate(value);
      if (result.ok) {
        setError(null);
        setCode("");
        onApply(value);
      } else {
        setError(result.message ?? `${value} is not a valid code.`);
      }
    } catch {
      setError("The code could not be checked right now. Try again shortly.");
    } finally {
      setChecking(false);
    }
  };

  return (
    // A div, not a form: this control also sits inside the checkout form and forms cannot nest.
    <div className="flex flex-col gap-1.5">
      <label htmlFor="coupon-code-input" className="text-caption font-medium text-ink">
        Coupon code
      </label>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <input
            id="coupon-code-input"
            type="text"
            value={code}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setError(null);
            }}
            placeholder="Enter your Plusmark code"
            autoComplete="off"
            maxLength={24}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "coupon-code-error" : "coupon-code-hint"}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit(event);
            }}
            className="h-11 w-full rounded-md border border-line-strong bg-surface px-3.5 text-body-sm text-ink placeholder:text-muted transition-colors hover:border-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
          />
          {!error ? (
            <p id="coupon-code-hint" className="mt-1.5 text-caption text-muted">
              Codes are checked for your cart when you apply them.
            </p>
          ) : (
            <p id="coupon-code-error" role="alert" className="mt-1.5 text-caption font-medium text-danger">
              {error}
            </p>
          )}
        </div>
        <Button type="button" onClick={() => void submit()} variant="secondary" className="h-11 shrink-0" disabled={checking}>
          <Ticket className="size-4" aria-hidden />
          {checking ? "Checking" : "Apply"}
        </Button>
      </div>
    </div>
  );
}
