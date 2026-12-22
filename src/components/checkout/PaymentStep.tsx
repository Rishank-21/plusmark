"use client";

import { Lock, ShieldCheck } from "lucide-react";
import { resolveCheckoutPaymentChoice, type PaymentChoice } from "@/components/checkout/cart-support";
import { Badge } from "@/components/ui/Badge";
import { RadioCard } from "@/components/ui/Field";
import { formatInr } from "@/lib/format";

export { resolveCheckoutPaymentChoice, type PaymentChoice };

export function RazorpayMark({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={
        compact
          ? "inline-flex items-center gap-1 rounded-md bg-[#072654] px-1.5 py-0.5 text-[11px] font-bold tracking-tight text-white"
          : "inline-flex items-center gap-1.5 rounded-lg bg-[#072654] px-2.5 py-1 text-xs font-bold tracking-tight text-white shadow-sm"
      }
    >
      <svg
        viewBox="0 0 18 18"
        className={compact ? "size-3 shrink-0" : "size-3.5 shrink-0"}
        aria-hidden
      >
        <path d="M11.6 1.5 6.8 11.4l2.7-.8L7.7 16.5l5.9-7.9-3.1.9 1.1-8Z" fill="#3395FF" />
      </svg>
      <span>Razorpay</span>
    </span>
  );
}

/**
 * Online prepaid payment (Razorpay) and optional Cash on Delivery (controlled globally
 * by `store_settings.cod_enabled` from Admin → Logistics / Settings).
 */
export function PaymentStep({
  choice,
  onChoose,
  amountDue,
  onlineEnabled,
  onlineReason,
  codEnabled = false,
  codFeeInr = 0
}: {
  choice: PaymentChoice;
  onChoose: (next: PaymentChoice) => void;
  amountDue: number | null;
  onlineEnabled: boolean;
  onlineReason: string;
  codEnabled?: boolean;
  codFeeInr?: number;
}) {
  const effectiveChoice = resolveCheckoutPaymentChoice(choice, codEnabled, onlineEnabled);

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Payment method</legend>
        <RadioCard
          name="payment-method"
          value="razorpay"
          checked={effectiveChoice === "razorpay"}
          disabled={!onlineEnabled}
          onChange={() => onChoose("razorpay")}
          title="Pay via Razorpay"
          description="UPI, debit/credit card, net banking & wallets in Razorpay's encrypted checkout. Plusmark never sees your card or bank details."
          meta={
            !onlineEnabled ? (
              <Badge tone="neutral">Not available</Badge>
            ) : (
              <RazorpayMark compact />
            )
          }
        />
        {codEnabled && (
          <RadioCard
            name="payment-method"
            value="cod"
            checked={effectiveChoice === "cod"}
            onChange={() => onChoose("cod")}
            title="Cash on delivery"
            description={
              codFeeInr > 0
                ? `Pay the courier when the boards arrive (includes ${formatInr(codFeeInr)} COD handling fee).`
                : "Pay the courier when the boards arrive."
            }
          />
        )}
      </fieldset>

      {onlineEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-700/20 bg-emerald-50/70 px-3.5 py-2.5 text-caption text-emerald-950 dark:border-emerald-400/20 dark:bg-emerald-950/30 dark:text-emerald-100">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
            Secure payment via Razorpay
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-900/80 dark:text-emerald-200/80">
            <Lock className="size-3 shrink-0" aria-hidden />
            {!codEnabled ? "Prepaid orders only · 256-bit SSL" : "UPI · Cards · Net Banking · 256-bit SSL"}
          </span>
        </div>
      )}

      {!onlineEnabled && (
        <p className="flex items-start gap-1.5 text-caption leading-relaxed text-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {onlineReason}
        </p>
      )}

      <p className="tabular text-caption text-muted">
        {amountDue === null
          ? "Freight is confirmed on the invoice; the total is not final yet."
          : effectiveChoice === "cod"
            ? `${formatInr(amountDue)} payable on delivery.`
        : `${formatInr(amountDue)} payable securely via Razorpay.`}
      </p>
    </div>
  );
}
