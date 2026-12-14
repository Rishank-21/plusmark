"use client";

import { Lock, ShieldCheck } from "lucide-react";
import { resolveCheckoutPaymentChoice, type PaymentChoice } from "@/components/checkout/cart-support";
import { Badge } from "@/components/ui/Badge";
import { RadioCard } from "@/components/ui/Field";
import { formatInr } from "@/lib/format";

export { resolveCheckoutPaymentChoice, type PaymentChoice };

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
          title="Pay online"
          description="UPI, card or net banking in Razorpay's hosted checkout. Plusmark never sees your details."
          meta={!onlineEnabled ? <Badge tone="neutral">Not available</Badge> : !codEnabled ? <Badge tone="success">Prepaid only</Badge> : undefined}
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

      {!codEnabled && (
        <p className="flex items-start gap-1.5 text-caption leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-700" aria-hidden />
          Prepaid orders only — Cash on Delivery is disabled in store settings.
        </p>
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
            : `${formatInr(amountDue)} payable in Razorpay.`}
      </p>
    </div>
  );
}
