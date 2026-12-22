"use client";

import { Lock, ShieldCheck } from "lucide-react";
import { resolveCheckoutPaymentChoice, type PaymentChoice } from "@/components/checkout/cart-support";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { Badge } from "@/components/ui/Badge";
import { RadioCard } from "@/components/ui/Field";
import { classNames, formatInr } from "@/lib/format";

export { resolveCheckoutPaymentChoice, type PaymentChoice };

/** Official Razorpay vector logo served locally. */
export function RazorpayLogo({ className = "h-[18px] w-auto" }: { className?: string }) {
  const { surfaceIsDark } = useStorefrontTheme();
  return (
    <span
      className={classNames(
        "inline-flex shrink-0 items-center",
        surfaceIsDark && "rounded bg-white px-1.5 py-0.5"
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/payments/razorpay-logo.svg"
        alt="Razorpay"
        width={126}
        height={27}
        className={classNames("block object-contain", className)}
      />
    </span>
  );
}

/** Official "Payments Powered by Razorpay" badge matched to the active storefront surface. */
export function RazorpayTrustBadge({ className = "h-8 w-auto" }: { className?: string }) {
  const { surfaceIsDark } = useStorefrontTheme();
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={
        surfaceIsDark
          ? "/images/payments/razorpay-badge-dark.png"
          : "/images/payments/razorpay-badge-light.png"
      }
      alt="Payments Powered by Razorpay"
      width={114}
      height={45}
      className={classNames("block shrink-0 object-contain", className)}
    />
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
  const razorpaySelected = effectiveChoice === "razorpay";

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Payment method</legend>

        <label
          className={classNames(
            "flex cursor-pointer items-center gap-3 rounded-2xl bg-surface px-4 py-3.5 transition-colors",
            razorpaySelected ? "ring-1 ring-ink/20" : "hover:bg-surface/80",
            !onlineEnabled && "cursor-not-allowed opacity-55"
          )}
        >
          <input
            type="radio"
            name="payment-method"
            value="razorpay"
            checked={razorpaySelected}
            disabled={!onlineEnabled}
            onChange={() => onChoose("razorpay")}
            className="size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-line-strong bg-surface transition-colors checked:border-primary checked:bg-[radial-gradient(circle,rgb(var(--c-primary))_0_45%,transparent_46%)]"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-body-sm font-semibold text-ink">Pay via Razorpay</span>
              {!onlineEnabled ? <Badge tone="neutral">Not available</Badge> : <RazorpayLogo />}
            </span>
            <span className="text-caption text-muted">
              UPI, cards, net banking &amp; wallets.
              {!codEnabled ? " Prepaid orders only." : ""}
            </span>
          </span>
        </label>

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
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-0.5">
          <p className="inline-flex items-center gap-1.5 text-caption font-medium text-ink">
            <ShieldCheck className="size-4 shrink-0 text-ink" aria-hidden />
            Secure payment via Razorpay
          </p>
          <RazorpayTrustBadge className="h-8 w-auto" />
        </div>
      )}

      {!onlineEnabled && (
        <p className="flex items-start gap-1.5 text-caption text-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {onlineReason}
        </p>
      )}

      {amountDue !== null && (
        <p className="px-1 tabular text-caption text-muted">
          {effectiveChoice === "cod"
            ? `${formatInr(amountDue)} payable on delivery.`
            : `${formatInr(amountDue)} payable via Razorpay.`}
        </p>
      )}
    </div>
  );
}
