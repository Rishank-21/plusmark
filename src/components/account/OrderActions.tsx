"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, Download, FileText, RefreshCw, RotateCcw, ShieldCheck, ShoppingBag, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { orderInvoiceHref } from "@/lib/order-links";
import { fetchLiveCatalogBrowser } from "@/lib/backend/browser-catalog";
import { formatInr } from "@/lib/format";
import { startRazorpayCheckout } from "@/lib/payments/razorpay-checkout";
import {
  computePrepaidCancellationQuote,
  computeReturnWindowStatus,
  evaluateCustomerCancelWindow,
  getLivePrepaidCancelPolicy,
  isPostDispatchCancelStatus
} from "@/lib/storefront-flags";
import { cancelOwnOrder, getOrderByReference, getPublicReturnWindowDays, openInvoicePdf, requestOrderReturn } from "@/lib/supabase/account";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useCart } from "@/state/cart";
import { useSession } from "@/state/session";
import { useToast } from "@/state/toast";
import type { Order, OrderStatus } from "@/types";

const PRE_DISPATCH_CANCELLABLE: OrderStatus[] = ["placed", "payment_pending", "payment_failed", "confirmed", "ready_to_pack"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function message(reason: unknown, fallback: string) {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

export function OrderBillButton({
  order,
  label,
  className,
  size = "sm",
  variant = "secondary",
  token
}: {
  order: Order;
  label?: string;
  className?: string;
  size?: "sm" | "md";
  variant?: "primary" | "secondary";
  token?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const storedOnServer = UUID.test(order.id);
  const cancelled = order.status === "cancelled";
  const canFetchOfficialPdf = isSupabaseConfigured && storedOnServer && (Boolean(order.invoiceNumber) || cancelled);

  const invoicePath = `${orderInvoiceHref(order.id)}&ref=${encodeURIComponent(order.reference)}${token ? `&token=${encodeURIComponent(token)}` : ""}`;

  const handleBill = async () => {
    if (!canFetchOfficialPdf) {
      router.push(invoicePath);
      return;
    }
    setBusy(true);
    try {
      await openInvoicePdf(order);
    } catch {
      toast.push("Opening printable bill view.", "info");
      router.push(invoicePath);
    } finally {
      setBusy(false);
    }
  };

  const resolvedLabel = cancelled
    ? canFetchOfficialPdf
      ? "Cancelled Bill (PDF)"
      : "Cancelled Bill"
    : (label ?? (order.invoiceNumber ? "Download Bill (PDF)" : "View / Save Bill"));

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      loading={busy}
      disabled={busy}
      onClick={() => void handleBill()}
      className={
        className ??
        (cancelled
          ? "h-10 rounded-full !border-0 !bg-danger-wash px-4 font-semibold !text-danger hover:opacity-90"
          : "h-10 rounded-full !border-0 !bg-[var(--pm-paper-tint)] px-4 font-semibold !text-[var(--pm-paper-ink)] hover:opacity-90")
      }
    >
      {canFetchOfficialPdf ? <Download className="size-4" aria-hidden /> : <FileText className="size-4" aria-hidden />}
      {resolvedLabel}
    </Button>
  );
}

export function OrderActions({ order, onUpdated }: { order: Order; onUpdated: () => void }) {
  const cart = useCart();
  const session = useSession();
  const toast = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancelSlipRef = useRef<HTMLDivElement>(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"cancel" | "return" | "pay" | "status" | null>(null);
  const [cancelPolicy, setCancelPolicy] = useState(() => getLivePrepaidCancelPolicy());
  const [liveOrder, setLiveOrder] = useState<Order>(order);
  const [returnWindowDays, setReturnWindowDays] = useState(7);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setLiveOrder(order);
  }, [order]);

  const activeOrder = liveOrder;

  const refreshLiveContext = async () => {
    if (!isSupabaseConfigured) return;
    await Promise.all([
      fetchLiveCatalogBrowser()
        .then(() => setCancelPolicy(getLivePrepaidCancelPolicy()))
        .catch(() => undefined),
      UUID.test(order.id)
        ? getOrderByReference(order.reference, order.email)
            .then((fresh) => {
              if (!fresh) return;
              setLiveOrder(fresh);
              session.placeOrder(fresh);
            })
            .catch(() => undefined)
        : Promise.resolve()
    ]);
    setNowMs(Date.now());
  };

  useEffect(() => {
    setCancelPolicy(getLivePrepaidCancelPolicy());
    let alive = true;
    void fetchLiveCatalogBrowser().then(() => {
      if (alive) setCancelPolicy(getLivePrepaidCancelPolicy());
    });
    if (order.status === "delivered" && isSupabaseConfigured) {
      void getPublicReturnWindowDays().then((days) => {
        if (alive) setReturnWindowDays(days);
      });
    }
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      setCancelPolicy(getLivePrepaidCancelPolicy());
    }, 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [order.status]);

  const storedOnServer = UUID.test(activeOrder.id);
  const isPostDispatch = isPostDispatchCancelStatus(activeOrder.status);
  const isCancellableStatus = PRE_DISPATCH_CANCELLABLE.includes(activeOrder.status) || isPostDispatch;
  const cancelWindow = evaluateCustomerCancelWindow(cancelPolicy, {
    placedAt: activeOrder.placedAt,
    status: activeOrder.status,
    nowMs
  });
  const canCancel = isCancellableStatus && cancelWindow.allowed;
  const returnCheck = activeOrder.status === "delivered"
    ? activeOrder.deliveredAt
      ? computeReturnWindowStatus(activeOrder.deliveredAt, returnWindowDays, nowMs)
      : { eligible: returnWindowDays > 0, windowDays: returnWindowDays, closesAtIso: null, remainingDays: returnWindowDays }
    : null;
  const canReturn = activeOrder.status === "delivered" && Boolean(returnCheck?.eligible);
  const canPay =
    storedOnServer && activeOrder.paymentMethod === "razorpay" && (activeOrder.paymentStatus === "pending" || activeOrder.paymentStatus === "failed") && activeOrder.status !== "cancelled";
  const canCheckStatus = storedOnServer && activeOrder.paymentMethod === "razorpay" && activeOrder.paymentStatus === "pending" && activeOrder.status !== "cancelled";

  const checkStatus = async () => {
    setBusy("status");
    try {
      const fresh = await getOrderByReference(order.reference, order.email);
      if (fresh) {
        onUpdated();
        if (fresh.paymentStatus === "paid") toast.push(`Payment confirmed for ${fresh.reference}.`, "success");
        else if (fresh.paymentStatus === "failed") toast.push("Payment failed — you can retry payment now.", "error");
        else toast.push("Payment is still pending gateway confirmation.", "info");
      } else {
        toast.push("Order status could not be verified right now.", "error");
      }
    } catch (error) {
      toast.push(message(error, "Could not check payment status."), "error");
    } finally {
      setBusy(null);
    }
  };

  const prepaidQuote =
    activeOrder.paymentStatus === "paid"
      ? computePrepaidCancellationQuote(cancelPolicy, {
          paidAt: activeOrder.paidAt,
          placedAt: activeOrder.placedAt,
          nowMs,
          paidAmountInr: activeOrder.totals.totalInr ?? 0,
          orderStatus: activeOrder.status
        })
      : null;

  const isTransitCancel = activeOrder.status === "dispatched" || Boolean(activeOrder.shipment?.awb);
  const isPackedOrReady = ["packed", "ready_to_dispatch", "processing"].includes(activeOrder.status) && !isTransitCancel;
  const cancelEffectNote = isTransitCancel
    ? "Because this order is already with the courier, cancelling sends an immediate RTO (Return to Origin) signal to the courier."
    : isPackedOrReady
      ? `This order is currently ${activeOrder.status.replace(/_/g, " ")}. Cancelling releases reserved stock and notifies our dispatch desk.`
      : storedOnServer
        ? "The order will be cancelled, reserved stock will be released, and these items will be moved back to your cart."
        : "This order will be cancelled on this device and its items will be moved back to your cart.";
  const refundPayoutNote = cancelPolicy.autoRefundOnCancel
    ? "Refunded automatically via Razorpay (5–7 working days to bank)."
    : "Refunded after quick review (5–7 working days to bank).";

  const toggleCancelSlip = () => {
    setConfirmCancel((open) => {
      const next = !open;
      if (next) {
        void refreshLiveContext();
        window.requestAnimationFrame(() => {
          cancelSlipRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      }
      return next;
    });
  };

  const pay = async () => {
    setBusy("pay");
    try {
      const outcome = await startRazorpayCheckout({
        orderId: order.id,
        onPaid: (result) => {
          toast.push(`Payment confirmed for ${result.reference}.`, "success");
          onUpdated();
        }
      });
      if (outcome === "dismissed") {
        toast.push("Payment was closed before it completed. The order is still payment pending.", "error");
      }
    } catch (error) {
      toast.push(message(error, "The payment could not be completed."), "error");
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    setBusy("cancel");
    try {
      let updatedOrder: Order = {
        ...order,
        status: "cancelled",
        cancelledAt: new Date().toISOString()
      };
      if (storedOnServer) {
        updatedOrder = await cancelOwnOrder(order.id);
      } else {
        session.updateOrderStatus(order.id, "cancelled");
      }
      if (updatedOrder.status === "cancelled") {
        session.placeOrder(updatedOrder);
      }
      const restored = cart.restoreOrderLines(updatedOrder);
      toast.push(
        restored > 0
          ? `${order.reference} cancelled — items moved back to your cart.`
          : storedOnServer
            ? `${order.reference} is cancelled and any reserved stock is released.`
            : `${order.reference} is cancelled.`,
        "success"
      );
      setConfirmCancel(false);
      onUpdated();
    } catch (error) {
      toast.push(message(error, "The order could not be cancelled."), "error");
    } finally {
      setBusy(null);
    }
  };

  const restoreToCart = () => {
    const restored = cart.restoreOrderLines(order, { force: true });
    if (restored > 0) {
      toast.push(`${restored} ${restored === 1 ? "item" : "items"} from ${order.reference} added back to your cart.`, "success");
      cart.openDrawer();
    } else {
      toast.push("These items are no longer available for online checkout.", "info");
    }
  };

  const submitReturn = async () => {
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setReasonError("Describe the problem in at least 10 characters.");
      return;
    }
    setBusy("return");
    try {
      await requestOrderReturn(order.id, trimmed);
      toast.push("Replacement request received. The team will review it and contact you.");
      setReturnOpen(false);
      setReason("");
      onUpdated();
    } catch (error) {
      setReasonError(message(error, "The replacement request could not be submitted."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <OrderBillButton order={order} />
        {canPay && (
          <Button size="sm" className="h-10 rounded-full px-4" loading={busy === "pay"} disabled={busy !== null} onClick={() => void pay()}>
            <CreditCard className="size-4" aria-hidden />
            {order.paymentStatus === "failed" ? "Retry payment" : "Pay now"}
          </Button>
        )}
        {canCheckStatus && (
          <Button variant="secondary" size="sm" className="h-10 rounded-full !border-0 !bg-subtle px-4 text-ink hover:!bg-hair" loading={busy === "status"} disabled={busy !== null} onClick={() => void checkStatus()}>
            <RefreshCw className="size-4" aria-hidden />
            Check payment status
          </Button>
        )}
        {canCancel && (
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={confirmCancel}
            className="h-10 rounded-full !border-0 !bg-subtle px-4 text-ink hover:!bg-hair"
            disabled={busy !== null}
            onClick={toggleCancelSlip}
          >
            <XCircle className="size-4" aria-hidden />
            {confirmCancel ? "Hide cancel bill" : "Cancel order"}
          </Button>
        )}
        {isCancellableStatus && !cancelWindow.allowed && (
          <span className="inline-flex items-center gap-1.5 text-caption text-muted">
            {cancelWindow.reason === "disabled"
              ? "Online cancellation closed."
              : "Order is already packed / on the way."}{" "}
            <Link href={`/contact?order=${encodeURIComponent(order.reference)}`} className="font-semibold text-ink underline underline-offset-4">
              Contact support
            </Link>
          </span>
        )}
        {order.status === "delivered" && !canReturn && returnCheck && (
          <span className="inline-flex items-center gap-1.5 text-caption text-muted">
            {returnCheck.windowDays > 0
              ? `${returnCheck.windowDays}-day replacement window closed.`
              : "Online replacements are currently closed."}{" "}
            <Link href={`/contact?order=${encodeURIComponent(order.reference)}`} className="font-semibold text-ink underline underline-offset-4">
              Contact support
            </Link>
          </span>
        )}
        {order.status === "cancelled" && !order.shipment?.awb && order.lines.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            className="h-10 rounded-full !border-0 !bg-subtle px-4 text-ink hover:!bg-hair"
            disabled={busy !== null}
            onClick={restoreToCart}
          >
            <ShoppingBag className="size-4" aria-hidden />
            Move items to cart
          </Button>
        )}
        {canReturn && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="h-10 rounded-full !border-0 !bg-subtle px-4 text-ink hover:!bg-hair"
              disabled={busy !== null}
              onClick={() => {
                setReasonError(null);
                setReturnOpen(true);
              }}
            >
              <RotateCcw className="size-4" aria-hidden />
              Request a replacement
            </Button>
            {returnCheck?.remainingDays !== null && returnCheck?.remainingDays !== undefined && (
              <span className="text-[0.6875rem] font-medium text-muted">
                {returnCheck.remainingDays}d left to replace
              </span>
            )}
          </div>
        )}
      </div>

      {canCancel && confirmCancel && (
        <div
          ref={cancelSlipRef}
          role="region"
          aria-label={`Cancel ${order.reference} bill summary`}
          className="pm-paper-slip w-full max-w-md rounded-2xl border border-dashed border-[var(--pm-paper-border)] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                Cancellation bill · Stage: {activeOrder.status.replace(/_/g, " ")}
              </p>
              <h3 className="mt-0.5 font-display text-h4 font-bold text-ink">
                Cancel {activeOrder.reference}
              </h3>
            </div>
            {prepaidQuote && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[0.6875rem] font-semibold text-ink">
                <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
                {cancelPolicy.autoRefundOnCancel ? "Auto via Razorpay" : "Manual refund"}
              </span>
            )}
          </div>

          <dl className="mt-4 flex flex-col gap-2 border-t border-dashed border-[var(--pm-paper-border)] pt-3 text-body-sm">
            {prepaidQuote ? (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">Amount paid</dt>
                  <dd className="tabular font-medium text-ink">{formatInr(prepaidQuote.paidAmountInr)}</dd>
                </div>

                {prepaidQuote.chargeApplied ? (
                  prepaidQuote.matchedCharges.map((rule) => (
                    <div key={rule.id} className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted">{rule.label}</dt>
                      <dd className="tabular font-medium text-danger">− {formatInr(rule.amountInr)}</dd>
                    </div>
                  ))
                ) : (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted">Cancellation charge</dt>
                    <dd className="tabular font-medium text-ink">₹0.00</dd>
                  </div>
                )}

                <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-dashed border-[var(--pm-paper-border)] pt-2.5">
                  <dt className="font-bold text-ink">Net refund</dt>
                  <dd className="tabular font-display text-price font-bold text-ink">
                    {formatInr(prepaidQuote.refundInr)}
                  </dd>
                </div>
              </>
            ) : (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Amount to refund</dt>
                <dd className="tabular font-medium text-ink">₹0.00 (no payment captured)</dd>
              </div>
            )}
          </dl>

          <p className="mt-3 text-caption leading-relaxed text-muted">
            {prepaidQuote ? `${refundPayoutNote} ` : ""}
            {cancelEffectNote}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-dashed border-[var(--pm-paper-border)] pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-10 rounded-full !border-0 !bg-surface px-4 text-ink hover:!bg-subtle"
              disabled={busy === "cancel"}
              onClick={() => setConfirmCancel(false)}
            >
              Keep order
            </Button>
            <Button
              type="button"
              size="sm"
              loading={busy === "cancel"}
              disabled={busy !== null}
              onClick={() => void cancel()}
              className="h-10 rounded-full !border-0 !bg-danger px-4 font-semibold !text-white hover:opacity-90"
            >
              Confirm cancel
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={returnOpen}
        onClose={() => {
          if (busy !== "return") setReturnOpen(false);
        }}
        title="Request a replacement"
        description={`We offer a 7-day replacement for transit damage, manufacturing defects or wrong items on ${order.reference}. No returns for change of mind.`}
        footer={
          <>
            <Button variant="secondary" size="md" disabled={busy === "return"} onClick={() => setReturnOpen(false)}>
              Keep order
            </Button>
            <Button size="md" loading={busy === "return"} onClick={() => void submitReturn()}>
              Submit request
            </Button>
          </>
        }
      >
        <TextArea
          label="What is the problem?"
          required
          rows={5}
          maxLength={500}
          placeholder="For example: the board arrived with a cracked corner; the printed grid does not match the order."
          value={reason}
          error={reasonError}
          hint="10–500 characters. The team will confirm replacement pickup free of charge once verified."
          onChange={(event) => {
            setReason(event.target.value);
            setReasonError(null);
          }}
        />
      </Modal>
    </div>
  );
}
