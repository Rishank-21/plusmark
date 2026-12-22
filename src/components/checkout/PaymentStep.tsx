"use client";

import { Lock, ShieldCheck } from "lucide-react";
import { resolveCheckoutPaymentChoice, type PaymentChoice } from "@/components/checkout/cart-support";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { Badge } from "@/components/ui/Badge";
import { RadioCard } from "@/components/ui/Field";
import { classNames, formatInr } from "@/lib/format";

export { resolveCheckoutPaymentChoice, type PaymentChoice };

const PAYMENT_PILLS = ["UPI", "GPay / PhonePe", "Cards", "Net Banking", "Wallets"];

/** Official Razorpay vector wordmark served locally for reliable, sharp rendering. */
export function RazorpayLogo({ className = "h-5 w-auto" }: { className?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-md bg-white px-2.5 py-1 ring-1 ring-[#C7DCFF] shadow-sm">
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

/** Official "Payments Powered by Razorpay" merchant trust badge matching storefront light/dark theme. */
export function RazorpayTrustBadge({ className = "h-9 w-auto" }: { className?: string }) {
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
  const { surfaceIsDark } = useStorefrontTheme();
  const effectiveChoice = resolveCheckoutPaymentChoice(choice, codEnabled, onlineEnabled);
  const razorpaySelected = effectiveChoice === "razorpay";

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2.5">
        <legend className="sr-only">Payment method</legend>

        <label
          className={classNames(
            "flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition-colors",
            razorpaySelected
              ? surfaceIsDark
                ? "border-[#3395FF] bg-[#0B1F3F]"
                : "border-[#072654] bg-[#F4F8FF]"
              : "border-line bg-surface hover:border-line-strong",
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
            className="mt-1 size-4 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-[#072654]/50 bg-white transition-colors checked:border-[#072654] checked:bg-[radial-gradient(circle,#072654_0_46%,transparent_48%)]"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={classNames(
                  "text-body font-bold tracking-tight",
                  surfaceIsDark ? "text-white" : "text-[#072654]"
                )}
              >
                Pay via Razorpay
              </span>
              {!onlineEnabled ? <Badge tone="neutral">Not available</Badge> : <RazorpayLogo className="h-[18px] w-auto" />}
            </span>

            <span
              className={classNames(
                "text-caption leading-relaxed",
                surfaceIsDark ? "text-[#CBD5E1]" : "text-[#1E3A5F]"
              )}
            >
              UPI, debit/credit cards, net banking &amp; wallets in Razorpay&apos;s encrypted checkout. Plusmark never
              sees your card or bank details.
            </span>

            <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {PAYMENT_PILLS.map((pill) => (
                <span
                  key={pill}
                  className={classNames(
                    "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold",
                    surfaceIsDark
                      ? "bg-white/10 text-white ring-1 ring-white/20"
                      : "bg-white text-[#072654] ring-1 ring-[#C7DCFF]"
                  )}
                >
                  {pill}
                </span>
              ))}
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
        <div
          className={classNames(
            "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3",
            surfaceIsDark
              ? "border-[#3395FF]/40 bg-[#0B1F3F]"
              : "border-[#BFDBFE] bg-white shadow-sm"
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#072654] text-[#3395FF]">
              <ShieldCheck className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p
                className={classNames(
                  "text-body-sm font-bold leading-tight",
                  surfaceIsDark ? "text-white" : "text-[#072654]"
                )}
              >
                Secure payment via Razorpay
              </p>
              <p
                className={classNames(
                  "mt-0.5 flex flex-wrap items-center gap-1 text-caption font-medium",
                  surfaceIsDark ? "text-[#BFDBFE]" : "text-[#1D4ED8]"
                )}
              >
                <Lock className="size-3 shrink-0" aria-hidden />
                {!codEnabled
                  ? "Prepaid orders only · 256-bit SSL encrypted"
                  : "256-bit SSL encrypted · Instant confirmation"}
              </p>
            </div>
          </div>
          <RazorpayTrustBadge className="h-10 w-auto" />
        </div>
      )}

      {!onlineEnabled && (
        <p className="flex items-start gap-1.5 text-caption leading-relaxed text-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {onlineReason}
        </p>
      )}

      <p
        className={classNames(
          "tabular text-caption font-medium",
          surfaceIsDark ? "text-[#E2E8F0]" : "text-[#334155]"
        )}
      >
        {amountDue === null
          ? "Delivery charge is confirmed on the invoice; the total is not final yet."
          : effectiveChoice === "cod"
            ? `${formatInr(amountDue)} payable on delivery.`
            : `${formatInr(amountDue)} payable securely via Razorpay.`}
      </p>
    </div>
  );
}
