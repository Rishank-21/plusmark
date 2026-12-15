"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Info, Settings, ShieldCheck } from "lucide-react";
import { Input, Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { callFunction, inr, rpc } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import {
  computePrepaidCancellationQuote,
  computeReturnWindowStatus,
  formatWindowDuration,
  type PrepaidCancellationPolicy
} from "@/lib/storefront-flags";
import { useToast } from "@/state/toast";

export interface RefundOrderContext {
  id: string;
  order_number: string;
  email?: string | null;
  status: string;
  payment_method: string;
  payment_status: string;
  placed_at: string;
  paid_at?: string | null;
  cancelled_at?: string | null;
  delivered_at?: string | null;
  total_inr: number;
  refunded_inr: number;
  pendingRefundInr?: number;
}

export interface RefundRowItem {
  id: string;
  amount_inr: number;
  reason: string;
  status: string;
  error?: string | null;
}

/** Displays active cancellation, fee, and return-refund rules clearly in Admin pages and dialogs. */
export function RefundRulesInfoBox({
  cancelPolicy,
  returnWindowDays,
  orderContext,
  compact = false,
  actionSlot
}: {
  cancelPolicy: PrepaidCancellationPolicy;
  returnWindowDays: number;
  orderContext?: RefundOrderContext;
  compact?: boolean;
  actionSlot?: React.ReactNode;
}) {
  const paidTotal = Math.max(0, Number(orderContext?.total_inr ?? 0));
  const refunded = Math.max(0, Number(orderContext?.refunded_inr ?? 0));
  const pending = Math.max(0, Number(orderContext?.pendingRefundInr ?? 0));
  const remaining = Math.max(0, Math.round((paidTotal - refunded) * 100) / 100);
  const availableToQueue = Math.max(0, Math.round((remaining - pending) * 100) / 100);
  const isPaidOrder = orderContext
    ? ["paid", "partially_refunded"].includes(orderContext.payment_status)
    : false;

  const quote =
    orderContext && isPaidOrder
      ? computePrepaidCancellationQuote(cancelPolicy, {
          paidAt: orderContext.paid_at,
          placedAt: orderContext.placed_at,
          cancelledAt: orderContext.cancelled_at,
          paidAmountInr: remaining,
          orderStatus: orderContext.status
        })
      : null;

  const returnCheck = orderContext?.delivered_at
    ? computeReturnWindowStatus(orderContext.delivered_at, returnWindowDays)
    : null;

  return (
    <div className="rounded-2xl bg-[var(--pm-paper-soft)]/70 p-4 ring-1 ring-line/65">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ink" aria-hidden />
          <div>
            <p className="text-body-sm font-semibold text-ink">Active Refund &amp; Cancellation Rules</p>
            <p className="text-caption text-muted">
              Rules enforced across customer self-cancel, order cancellation refunds, and return requests.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actionSlot}
          <Link
            href="/admin/settings?tab=cancel"
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-caption font-medium text-ink ring-1 ring-line/80 transition-colors hover:bg-subtle"
          >
            <Settings className="size-3.5" aria-hidden />
            Refund Settings
          </Link>
        </div>
      </div>

      <div className={classNames("mt-3 grid gap-2.5", compact ? "sm:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4")}>
        <div className="rounded-xl bg-surface p-3">
          <div className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">Customer Cancel &amp; RTO</div>
          <div className="mt-1 text-body-sm font-semibold text-ink">
            {!cancelPolicy.customerCancelEnabled
              ? "Disabled (Admin only)"
              : cancelPolicy.allowCancelAfterDispatch
                ? "Allowed before & after dispatch (RTO)"
                : cancelPolicy.cancelWindowMinutes > 0
                  ? `Pre-dispatch within ${formatWindowDuration(cancelPolicy.cancelWindowMinutes)}`
                  : "Until Packed"}
          </div>
          <p className="mt-0.5 text-caption text-muted">
            {cancelPolicy.allowCancelAfterDispatch
              ? "Cancelling on the way sends courier RTO signal & charges post-dispatch fee."
              : "Locks automatically once packed or dispatched."}
          </p>
        </div>

        <div className="rounded-xl bg-surface p-3">
          <div className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">Cancellation Fee Policy</div>
          <div className="mt-1 text-body-sm font-semibold text-ink">
            {cancelPolicy.enabled && cancelPolicy.chargeInr > 0
              ? `Pre: ${inr(cancelPolicy.chargeInr)} after ${formatWindowDuration(cancelPolicy.freeWindowMinutes)}`
              : "Pre-dispatch: 100% Full"}
            {cancelPolicy.postDispatchChargeInr > 0 ? ` · Post: ${inr(cancelPolicy.postDispatchChargeInr)}` : ""}
          </div>
          <p className="mt-0.5 text-caption text-muted">
            {cancelPolicy.postDispatchChargeInr > 0
              ? `${cancelPolicy.postDispatchChargeName} after dispatch (${cancelPolicy.respectFreeWindowAfterDispatch ? "free window applies" : "always charged"}).`
              : cancelPolicy.enabled && cancelPolicy.chargeInr > 0
                ? `${cancelPolicy.chargeName}; admin can adjust before payout.`
                : "No cancellation fee charged."}
          </p>
        </div>

        <div className="rounded-xl bg-surface p-3">
          <div className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">Return Window</div>
          <div className="mt-1 text-body-sm font-semibold text-ink">
            {returnWindowDays > 0 ? `${returnWindowDays} days post-delivery` : "Returns disabled"}
          </div>
          <p className="mt-0.5 text-caption text-muted">Prorated by returned item quantity upon receipt &amp; restock.</p>
        </div>

        {!compact && (
          <div className="rounded-xl bg-surface p-3">
            <div className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">COD &amp; Payout Timing</div>
            <div className="mt-1 text-body-sm font-semibold text-ink">5–7 Working Days</div>
            <p className="mt-0.5 text-caption text-muted">COD cancel releases stock with ₹0 refund; paid refunds settle via Razorpay or UTR.</p>
          </div>
        )}
      </div>

      {orderContext && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5 text-caption">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Order Total: <strong className="text-ink">{inr(paidTotal)}</strong>
            </span>
            <span>
              Refunded: <strong className="text-ink">{inr(refunded)}</strong>
            </span>
            {pending > 0 && (
              <span>
                Pending Queue: <strong className="text-amber-700">{inr(pending)}</strong>
              </span>
            )}
            <span>
              Available to Issue:{" "}
              <strong className={availableToQueue > 0 ? "text-ink" : "text-muted"}>{inr(availableToQueue)}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isPaidOrder ? (
              <Pill tone="grey">
                {orderContext.payment_status === "refunded"
                  ? "Fully refunded"
                  : `${orderContext.payment_method.toUpperCase()} unpaid — ₹0 refund needed`}
              </Pill>
            ) : returnCheck ? (
              <Pill tone={returnCheck.eligible ? "green" : "grey"}>
                {returnCheck.eligible
                  ? `Return eligible (${returnCheck.remainingDays}d left)`
                  : `Return window closed (${returnCheck.windowDays}d)`}
              </Pill>
            ) : quote ? (
              <Pill tone={quote.chargeApplied ? "amber" : "green"}>
                {quote.chargeApplied
                  ? quote.isPostDispatch
                    ? `Post-dispatch / RTO fee applies: ${inr(quote.deductionInr)}`
                    : `Past free window (${formatWindowDuration(quote.elapsedMinutes)}) — Default fee ${inr(quote.deductionInr)}`
                  : quote.withinFreeWindow
                    ? `Inside free refund window (${formatWindowDuration(quote.freeWindowMinutes)}) — 100% refundable`
                    : "100% refundable under current policy"}
              </Pill>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

/** Interactive Admin Refund Dialog supporting Razorpay & Manual payouts with embedded Refund Rules & Settings footer. */
export function AdminRefundDialog({
  open,
  onClose,
  mode,
  order,
  pendingRefund,
  pendingTotalInr = 0,
  isRazorpayOrder,
  cancelPolicy,
  returnWindowDays,
  onSuccess
}: {
  open: boolean;
  onClose: () => void;
  mode: "process" | "create";
  order: RefundOrderContext | null;
  pendingRefund?: RefundRowItem | null;
  pendingTotalInr?: number;
  isRazorpayOrder: boolean;
  cancelPolicy: PrepaidCancellationPolicy;
  returnWindowDays: number;
  onSuccess: (msg: string) => void;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<"razorpay" | "manual" | "queue">(
    isRazorpayOrder ? "razorpay" : "manual"
  );
  const [manualRef, setManualRef] = useState("manual");
  const [submitting, setSubmitting] = useState(false);

  const totalPaid = Math.max(0, Number(order?.total_inr ?? 0));
  const alreadyRefunded = Math.max(0, Number(order?.refunded_inr ?? 0));
  const remainingBalance = Math.max(0, Math.round((totalPaid - alreadyRefunded) * 100) / 100);
  const otherPending = Math.max(
    0,
    Math.round((pendingTotalInr - (mode === "process" ? Number(pendingRefund?.amount_inr ?? 0) : 0)) * 100) / 100
  );
  const maxForDialog = Math.max(0, Math.round((remainingBalance - otherPending) * 100) / 100);

  useEffect(() => {
    if (!open || !order) return;
    if (mode === "process" && pendingRefund) {
      setAmount(String(pendingRefund.amount_inr));
      setReason(pendingRefund.reason || "Order refund");
      setPayoutMethod(isRazorpayOrder ? "razorpay" : "manual");
    } else {
      setAmount(maxForDialog > 0 ? String(maxForDialog) : "");
      setReason(order.status === "cancelled" ? "Order cancellation refund" : "Admin refund");
      setPayoutMethod(isRazorpayOrder ? "razorpay" : "manual");
    }
    setManualRef("manual");
  }, [open, mode, order?.id, pendingRefund?.id, isRazorpayOrder, maxForDialog]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!order) return null;

  const parsedAmount = Math.round((Number(amount) || 0) * 100) / 100;
  const quote = computePrepaidCancellationQuote(cancelPolicy, {
    paidAt: order.paid_at,
    placedAt: order.placed_at,
    cancelledAt: order.cancelled_at,
    paidAmountInr: remainingBalance,
    orderStatus: order.status
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > maxForDialog) {
      toast.push(`Enter a valid refund amount between ₹1 and ${inr(maxForDialog)}.`, "error");
      return;
    }
    const cleanReason = reason.trim() || "Order refund";
    setSubmitting(true);
    try {
      if (mode === "process" && pendingRefund) {
        if (payoutMethod === "razorpay") {
          await callFunction("admin-refund", {
            refund_id: pendingRefund.id,
            amount_inr: parsedAmount,
            reason: cleanReason
          });
          onSuccess(`Refund of ${inr(parsedAmount)} sent via Razorpay.`);
        } else {
          const cleanRef = manualRef.trim() || "manual";
          if (Math.abs(parsedAmount - Number(pendingRefund.amount_inr)) >= 0.01 || cleanReason !== pendingRefund.reason) {
            await rpc("admin_adjust_pending_refund", {
              p_refund_id: pendingRefund.id,
              p_amount_inr: parsedAmount,
              p_reason: cleanReason
            });
          }
          await rpc("admin_mark_refund_done", {
            p_refund_id: pendingRefund.id,
            p_reference: cleanRef
          });
          onSuccess(`Manual refund of ${inr(parsedAmount)} marked paid (${cleanRef}).`);
        }
      } else {
        const createdId = await rpc<string>("admin_create_refund", {
          p_order_id: order.id,
          p_amount_inr: parsedAmount,
          p_reason: cleanReason
        });
        if (payoutMethod === "razorpay") {
          await callFunction("admin-refund", {
            refund_id: createdId,
            amount_inr: parsedAmount,
            reason: cleanReason
          });
          onSuccess(`Refund of ${inr(parsedAmount)} created & sent via Razorpay.`);
        } else if (payoutMethod === "manual") {
          const cleanRef = manualRef.trim() || "manual";
          await rpc("admin_mark_refund_done", {
            p_refund_id: createdId,
            p_reference: cleanRef
          });
          onSuccess(`Manual refund of ${inr(parsedAmount)} recorded (${cleanRef}).`);
        } else {
          onSuccess(`Refund of ${inr(parsedAmount)} queued as pending.`);
        }
      }
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not process refund.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={mode === "process" ? `Process Refund · ${order.order_number}` : `Issue Refund · ${order.order_number}`}
      description={`${order.email ?? "Customer"} · Paid via ${order.payment_method.toUpperCase()} · Order status: ${order.status.replace(/_/g, " ")}`}
      footer={
        <div className="flex w-full flex-col gap-3">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" className="rounded-full" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="pm-admin-refund-form"
              className="rounded-full px-5"
              loading={submitting}
              disabled={submitting || maxForDialog <= 0}
            >
              {payoutMethod === "razorpay"
                ? `Refund ${parsedAmount > 0 ? inr(parsedAmount) : ""} via Razorpay`
                : payoutMethod === "manual"
                  ? `Mark ${parsedAmount > 0 ? inr(parsedAmount) : ""} Paid Manually`
                  : `Queue ${parsedAmount > 0 ? inr(parsedAmount) : ""} Pending`}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3 text-caption">
            <span className="text-muted">
              Rules:{" "}
              {cancelPolicy.enabled && cancelPolicy.chargeInr > 0
                ? `${inr(cancelPolicy.chargeInr)} fee after ${formatWindowDuration(cancelPolicy.freeWindowMinutes)}`
                : "100% full refund"}{" "}
              · Returns open {returnWindowDays}d after delivery · 5–7 working days settlement.
            </span>
            <Link
              href="/admin/settings?tab=cancel"
              onClick={onClose}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-subtle px-3.5 font-medium text-ink transition-colors hover:bg-hair"
            >
              <Settings className="size-3.5" aria-hidden />
              Refund Settings →
            </Link>
          </div>
        </div>
      }
    >
      <form id="pm-admin-refund-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        {pendingRefund?.error && (
          <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-caption text-red-800">
            Previous attempt failed: {pendingRefund.error}
          </div>
        )}

        <div className="grid gap-2.5 rounded-2xl bg-subtle/55 p-3.5 sm:grid-cols-4">
          <div>
            <div className="text-[0.6875rem] uppercase tracking-[0.06em] text-muted">Order Paid</div>
            <div className="font-semibold text-ink">{inr(totalPaid)}</div>
          </div>
          <div>
            <div className="text-[0.6875rem] uppercase tracking-[0.06em] text-muted">Already Refunded</div>
            <div className="font-semibold text-ink">{inr(alreadyRefunded)}</div>
          </div>
          <div>
            <div className="text-[0.6875rem] uppercase tracking-[0.06em] text-muted">Max This Refund</div>
            <div className="font-semibold text-ink">{inr(maxForDialog)}</div>
          </div>
          <div>
            <div className="text-[0.6875rem] uppercase tracking-[0.06em] text-muted">Policy Window</div>
            <div className="text-body-sm font-medium text-ink">
              {quote.chargeApplied
                ? quote.isPostDispatch
                  ? "RTO / Dispatch fee"
                  : "After free window"
                : quote.withinFreeWindow
                  ? "Inside free window (₹0 fee)"
                  : "Full eligible"}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-[var(--pm-paper-soft)]/80 px-3.5 py-2.5 text-caption text-ink-soft">
          <Info className="mt-0.5 size-4 shrink-0 text-ink" aria-hidden />
          <span>
            {quote.chargeApplied
              ? `Configured ${quote.chargeName} is ${inr(quote.deductionInr)}${quote.isPostDispatch ? " (post-dispatch / RTO rate)" : ""}. Policy-suggested net refund: ${inr(quote.refundInr)}.`
              : quote.withinFreeWindow
                ? `Inside ${formatWindowDuration(quote.freeWindowMinutes)} free cancellation window — 100% full refund (${inr(quote.refundInr)}, ₹0 fee) applies.`
                : "Current store policy grants 100% full refund with ₹0 cancellation fee."}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {maxForDialog > 0 && (
            <button
              type="button"
              onClick={() => setAmount(String(maxForDialog))}
              className="rounded-full bg-subtle px-3 py-1 text-caption font-medium text-ink hover:bg-hair"
            >
              Full ({inr(maxForDialog)})
            </button>
          )}
          {quote.chargeApplied && quote.refundInr > 0 && quote.refundInr < maxForDialog && (
            <button
              type="button"
              onClick={() => {
                setAmount(String(quote.refundInr));
                setReason(`Order cancelled - ${quote.chargeName}: Rs ${quote.deductionInr.toFixed(2)}`);
              }}
              className="rounded-full bg-amber-50 px-3 py-1 text-caption font-medium text-amber-900 hover:bg-amber-100"
            >
              After {inr(quote.deductionInr)} fee ({inr(quote.refundInr)})
            </button>
          )}
          {maxForDialog >= 2 && (
            <button
              type="button"
              onClick={() => setAmount(String(Math.round((maxForDialog / 2) * 100) / 100))}
              className="rounded-full bg-subtle px-3 py-1 text-caption text-ink-soft hover:bg-hair hover:text-ink"
            >
              50% ({inr(Math.round((maxForDialog / 2) * 100) / 100)})
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={`Refund amount (₹, max ${inr(maxForDialog)})`}
            type="number"
            min="1"
            max={maxForDialog}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <Input
            label="Reason (shown on email & ledger)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Order cancellation / Customer return"
            required
          />
        </div>

        <div>
          <span className="mb-1.5 block text-caption font-medium text-ink-soft">Refund Payout Method</span>
          <div className="flex flex-wrap gap-2">
            {isRazorpayOrder && (
              <button
                type="button"
                onClick={() => setPayoutMethod("razorpay")}
                className={classNames(
                  "h-9 rounded-full px-4 text-caption font-medium transition-colors",
                  payoutMethod === "razorpay"
                    ? "bg-ink text-surface"
                    : "bg-subtle text-ink-soft hover:bg-hair hover:text-ink"
                )}
              >
                Razorpay API Refund
              </button>
            )}
            <button
              type="button"
              onClick={() => setPayoutMethod("manual")}
              className={classNames(
                "h-9 rounded-full px-4 text-caption font-medium transition-colors",
                payoutMethod === "manual"
                  ? "bg-ink text-surface"
                  : "bg-subtle text-ink-soft hover:bg-hair hover:text-ink"
              )}
            >
              Manual (UPI / Bank / Cash)
            </button>
            {mode === "create" && (
              <button
                type="button"
                onClick={() => setPayoutMethod("queue")}
                className={classNames(
                  "h-9 rounded-full px-4 text-caption font-medium transition-colors",
                  payoutMethod === "queue"
                    ? "bg-ink text-surface"
                    : "bg-subtle text-ink-soft hover:bg-hair hover:text-ink"
                )}
              >
                Queue Pending Only
              </button>
            )}
          </div>
        </div>

        {payoutMethod === "manual" && (
          <Input
            label="UTR / Bank Transfer / Reference ID"
            value={manualRef}
            onChange={(e) => setManualRef(e.target.value)}
            placeholder="e.g. UTR 43291099281 or bank ref"
            hint="Saved on the refund ledger and emailed to the customer"
            required
          />
        )}
      </form>
    </Modal>
  );
}
