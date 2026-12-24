"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, RefreshCw, Send, Truck, Zap } from "lucide-react";
import { adminFetchJson } from "@/components/admin/logistics-client";
import { describeFulfilmentStatus } from "@/components/admin/FulfilmentAutomationFields";
import { Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { rpc, when } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import type { AutoDispatchAction, OrderFulfilmentOverride } from "@/lib/logistics/types";
import { useToast } from "@/state/toast";

interface OrderFulfilmentModeCardProps {
  orderId: string;
  orderStatus: string;
  fulfilmentMode?: string | null;
  autoDispatchState?: string | null;
  autoDispatchEligibleAt?: string | null;
  autoDispatchError?: string | null;
  effectiveMode: "manual" | "auto_api";
  autoDispatchAction?: AutoDispatchAction;
  hasActiveShipment: boolean;
  hasPendingOrderSync?: boolean;
  onOpenCourierPicker?: () => void;
  onReload: () => void;
}

const PACKING_FLOW_STEPS = [
  { key: "ready_to_pack", label: "Ready to pack" },
  { key: "packed", label: "Packed" },
  { key: "ready_to_dispatch", label: "Ready to dispatch" }
] as const;

export function isReadyToDispatchStatus(status: string): boolean {
  return ["packed", "ready_to_dispatch", "processing", "dispatched"].includes(status);
}

/**
 * Simplified Delivery Partner card for Order Detail:
 * - Unlocks all 3 Shiprocket delivery options immediately once the order is marked `Packed`.
 * - If store Auto-Assign is ON, marking `Packed` automatically assigns a courier (or pushes
 *   order-only when Amazon-style sync is selected).
 */
export function OrderFulfilmentModeCard({
  orderId,
  orderStatus,
  fulfilmentMode,
  autoDispatchState,
  autoDispatchEligibleAt,
  autoDispatchError,
  effectiveMode,
  autoDispatchAction = "book_awb",
  hasActiveShipment,
  hasPendingOrderSync = false,
  onOpenCourierPicker,
  onReload
}: OrderFulfilmentModeCardProps) {
  const toast = useToast();
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [assigningNow, setAssigningNow] = useState(false);
  const [pushingOrderOnly, setPushingOrderOnly] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const isClosed = ["cancelled", "delivered", "return_requested", "returned", "refund_processing", "refunded"].includes(orderStatus);
  const isPaidBlocked = ["payment_pending", "payment_failed"].includes(orderStatus);
  const dispatchUnlocked = isReadyToDispatchStatus(orderStatus);

  useEffect(() => {
    if (autoDispatchState !== "waiting_window" || !autoDispatchEligibleAt || isClosed) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [autoDispatchState, autoDispatchEligibleAt, isClosed]);

  const statusInfo = describeFulfilmentStatus({
    fulfilmentMode: effectiveMode === "manual" ? "manual" : fulfilmentMode || "auto_api",
    autoDispatchState,
    autoDispatchEligibleAt,
    orderStatus,
    hasShipment: hasActiveShipment,
    hasPendingOrderSync,
    nowMs
  });

  const currentOverride = (fulfilmentMode || "inherit") as OrderFulfilmentOverride;

  const triggerAutoDispatch = async (stageLabel: string) => {
    try {
      const res = await adminFetchJson<{
        assigned: { orderNumber: string; awb: string; carrier: string }[];
        failed: { orderNumber: string; error: string }[];
      }>("/api/admin/logistics/auto-dispatch", {
        method: "POST",
        body: JSON.stringify({ orderId, forceImmediate: true })
      });
      if (res.assigned && res.assigned.length > 0) {
        const hit = res.assigned[0];
        toast.push(
          hit.awb === "ORDER_ONLY"
            ? `${stageLabel} → Sent to ${hit.carrier} Orders tab (AWB pending)`
            : `${stageLabel} → Auto-assigned ${hit.carrier} · AWB ${hit.awb}`,
          "success"
        );
        return true;
      }
      if (res.failed && res.failed.length > 0) {
        toast.push(`${stageLabel}, auto-assign failed: ${res.failed[0].error}`, "error");
        return true;
      }
    } catch (autoErr) {
      toast.push(
        `${stageLabel}, auto-assign note: ${autoErr instanceof Error ? autoErr.message : "check Shiprocket settings"}`,
        "error"
      );
      return true;
    }
    return false;
  };

  const moveStage = async (nextStatus: "ready_to_pack" | "packed" | "ready_to_dispatch") => {
    setBusyStage(nextStatus);
    try {
      await rpc("admin_update_order_status", {
        p_order_id: orderId,
        p_status: nextStatus,
        p_note: null,
        p_notify: nextStatus === "packed"
      });
      const label = nextStatus.replace(/_/g, " ");
      if ((nextStatus === "packed" || nextStatus === "ready_to_dispatch") && effectiveMode === "auto_api") {
        const handled = await triggerAutoDispatch(`Moved to ${label}`);
        if (handled) {
          onReload();
          return;
        }
      }
      toast.push(`Order moved to ${label}.`, "success");
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not update order stage.", "error");
    } finally {
      setBusyStage(null);
    }
  };

  const switchMode = async (mode: OrderFulfilmentOverride) => {
    setBusyMode(mode);
    try {
      await rpc("admin_set_order_fulfilment", {
        p_order_id: orderId,
        p_mode: mode,
        p_assign_now: false
      });
      toast.push(
        mode === "manual"
          ? "Switched to Manual / Pick Courier mode."
          : mode === "auto_api"
            ? "Auto-Assign enabled for this order."
            : "Reset to store default delivery mode.",
        "success"
      );
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not update delivery mode.", "error");
    } finally {
      setBusyMode(null);
    }
  };

  const assign3plNow = async () => {
    if (!dispatchUnlocked) {
      toast.push("Mark order as Packed first before assigning a courier.", "error");
      return;
    }
    setAssigningNow(true);
    try {
      if (currentOverride === "manual" || effectiveMode === "manual") {
        await rpc("admin_set_order_fulfilment", {
          p_order_id: orderId,
          p_mode: "auto_api",
          p_assign_now: true
        });
      }
      await triggerAutoDispatch("Shiprocket");
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not auto-assign courier.", "error");
    } finally {
      setAssigningNow(false);
    }
  };

  const sendOrderOnly = async () => {
    if (!dispatchUnlocked) {
      toast.push("Mark order as Packed first before sending to Shiprocket.", "error");
      return;
    }
    setPushingOrderOnly(true);
    try {
      const res = await adminFetchJson<{
        ok: boolean;
        booked: { providerOrderId?: string | null; raw?: { sandbox?: boolean } };
      }>("/api/admin/logistics/book", {
        method: "POST",
        body: JSON.stringify({ orderId, provider: "shiprocket", orderOnly: true })
      });
      const isSandbox = res.booked?.raw?.sandbox === true;
      toast.push(
        isSandbox
          ? `Sandbox simulated Shiprocket order (#${res.booked.providerOrderId || "test"}). Switch to Live to appear in Shiprocket.`
          : `Sent to Shiprocket Orders tab (#${res.booked.providerOrderId || "created"}) — accept & create label inside Shiprocket.`,
        "success"
      );
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not send order to Shiprocket.", "error");
    } finally {
      setPushingOrderOnly(false);
    }
  };

  const headlineCopy = hasActiveShipment
    ? "Courier booked & tracking recorded below."
    : hasPendingOrderSync
      ? "Order is inside Shiprocket's Orders tab (no AWB yet) — accept in Shiprocket or assign a courier right here."
      : orderStatus === "cancelled"
        ? "Order was cancelled — no courier will be booked."
        : !dispatchUnlocked
          ? isPaidBlocked
            ? "Waiting for payment before packing can start."
            : "Mark order as Packed to unlock all 3 Shiprocket delivery options."
          : effectiveMode === "auto_api"
            ? autoDispatchAction === "push_order_only"
              ? "Auto mode: Send Order Only to Shiprocket Orders tab. You can also auto-book or pick a courier below."
              : autoDispatchState === "waiting_window" && autoDispatchEligibleAt && statusInfo.countdownText
                ? `Hold window active until ${when(autoDispatchEligibleAt)} IST (${statusInfo.countdownText} left) — or assign right now below.`
                : "Packed! Choose how to ship: Auto-assign, pick a courier partner here, or send order only to Shiprocket."
            : "Packed! Auto-assign, pick a Shiprocket courier inside this portal, send order to Shiprocket, or enter tracking manually below.";

  const canReachPack = ["placed", "confirmed"].includes(orderStatus);
  const canReachPacked = ["placed", "confirmed", "ready_to_pack"].includes(orderStatus);
  const canReachReadyToDispatch = ["placed", "confirmed", "ready_to_pack", "packed", "processing"].includes(orderStatus);

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-2xl bg-subtle/45 p-4">
      {!isClosed && !isPaidBlocked && !hasActiveShipment && orderStatus !== "dispatched" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PACKING_FLOW_STEPS.map((step, idx) => {
              const stepIdx = PACKING_FLOW_STEPS.findIndex((s) => s.key === orderStatus);
              const isCurrent = orderStatus === step.key;
              const isDone = (stepIdx >= 0 && idx < stepIdx) || (orderStatus === "processing" && idx < 2);
              const enabled =
                step.key === "ready_to_pack"
                  ? canReachPack
                  : step.key === "packed"
                    ? canReachPacked
                    : canReachReadyToDispatch;

              return (
                <button
                  key={step.key}
                  type="button"
                  disabled={!enabled || busyStage !== null}
                  onClick={() => void moveStage(step.key)}
                  className={classNames(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-medium transition-colors",
                    isCurrent
                      ? "bg-ink text-surface"
                      : isDone
                        ? "bg-emerald-50 text-emerald-800"
                        : enabled
                          ? "bg-surface text-ink ring-1 ring-line/80 hover:bg-subtle"
                          : "bg-surface/60 text-muted opacity-70"
                  )}
                >
                  {busyStage === step.key ? (
                    <RefreshCw className="size-3 animate-spin" aria-hidden />
                  ) : isDone || isCurrent ? (
                    <CheckCircle2 className="size-3" aria-hidden />
                  ) : null}
                  <span>{step.label}</span>
                </button>
              );
            })}
          </div>
          {!dispatchUnlocked && (
            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-amber-800">
              <Lock className="size-3" aria-hidden />
              Unlocks at Packed
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={statusInfo.tone}>{statusInfo.label}</Pill>
            {!isClosed && !hasActiveShipment && currentOverride !== "inherit" && (
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => void switchMode("inherit")}
                className="text-caption text-muted underline underline-offset-4 hover:text-ink disabled:opacity-50"
              >
                Use store default
              </button>
            )}
          </div>
          <p className="mt-1.5 text-body-sm text-ink-soft">{headlineCopy}</p>
        </div>

        {!isClosed && !hasActiveShipment && !isPaidBlocked && (
          <div className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line/80" role="group" aria-label="Auto assign mode">
            {(
              [
                ["auto_api", "Auto on Packed"],
                ["manual", "Manual"]
              ] as const
            ).map(([mode, label]) => {
              const active = effectiveMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={busyMode !== null}
                  onClick={() => void switchMode(mode)}
                  className={classNames(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-caption font-medium transition-colors disabled:opacity-50",
                    active ? "bg-ink text-surface" : "text-ink-soft hover:text-ink"
                  )}
                >
                  {busyMode === mode && <RefreshCw className="size-3 animate-spin" aria-hidden />}
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3 Simple Delivery Partner Options once order is Packed */}
      {!isClosed && !hasActiveShipment && !isPaidBlocked && dispatchUnlocked && (
        <div className="grid gap-2 border-t border-line/60 pt-3 sm:grid-cols-3">
          <Button
            type="button"
            size="sm"
            loading={assigningNow}
            onClick={() => void assign3plNow()}
            className="h-10 rounded-xl px-3"
          >
            <Zap className="size-3.5" aria-hidden />
            Auto-Assign Courier
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onOpenCourierPicker?.()}
            className="h-10 rounded-xl !border-0 !bg-surface !text-ink ring-1 ring-line/80 hover:!bg-subtle"
          >
            <Truck className="size-3.5" aria-hidden />
            Choose Courier Here
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={pushingOrderOnly}
            disabled={hasPendingOrderSync}
            onClick={() => void sendOrderOnly()}
            className="h-10 rounded-xl !border-0 !bg-surface !text-ink ring-1 ring-line/80 hover:!bg-subtle"
          >
            <Send className="size-3.5" aria-hidden />
            {hasPendingOrderSync ? "Already in Shiprocket" : "Send to Shiprocket"}
          </Button>
        </div>
      )}

      {autoDispatchState === "failed" && autoDispatchError && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-caption text-rose-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <span className="font-semibold">Auto-assign failed:</span> {autoDispatchError} — Fix Shiprocket credentials or{" "}
            <button type="button" onClick={() => onOpenCourierPicker?.()} className="font-semibold underline">
              choose a courier manually
            </button>
            .
          </div>
        </div>
      )}
    </div>
  );
}
