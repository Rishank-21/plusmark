"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, RefreshCw, Zap } from "lucide-react";
import { adminFetchJson } from "@/components/admin/logistics-client";
import { describeFulfilmentStatus } from "@/components/admin/FulfilmentAutomationFields";
import { Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { rpc, when } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import type { OrderFulfilmentOverride } from "@/lib/logistics/types";
import { useToast } from "@/state/toast";

interface OrderFulfilmentModeCardProps {
  orderId: string;
  orderStatus: string;
  fulfilmentMode?: string | null;
  autoDispatchState?: string | null;
  autoDispatchEligibleAt?: string | null;
  autoDispatchError?: string | null;
  effectiveMode: "manual" | "auto_api";
  hasActiveShipment: boolean;
  hasPendingOrderSync?: boolean;
  onReload: () => void;
}

const PACKING_FLOW_STEPS = [
  { key: "ready_to_pack", label: "Ready to pack" },
  { key: "packed", label: "Packed" },
  { key: "ready_to_dispatch", label: "Ready to dispatch" }
] as const;

export function isReadyToDispatchStatus(status: string): boolean {
  return ["ready_to_dispatch", "processing", "dispatched"].includes(status);
}

/**
 * Displays the pre-dispatch packing stage gate (Ready to pack -> Packed -> Ready to dispatch)
 * and a clean 2-choice shipping mode selector (Auto 3PL vs Manual). Courier booking
 * and in-transit updates stay locked until the order reaches Ready to dispatch.
 */
export function OrderFulfilmentModeCard({
  orderId,
  orderStatus,
  fulfilmentMode,
  autoDispatchState,
  autoDispatchEligibleAt,
  autoDispatchError,
  effectiveMode,
  hasActiveShipment,
  hasPendingOrderSync = false,
  onReload
}: OrderFulfilmentModeCardProps) {
  const toast = useToast();
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [assigningNow, setAssigningNow] = useState(false);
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

  const moveStage = async (nextStatus: "ready_to_pack" | "packed" | "ready_to_dispatch") => {
    setBusyStage(nextStatus);
    try {
      await rpc("admin_update_order_status", {
        p_order_id: orderId,
        p_status: nextStatus,
        p_note: null,
        p_notify: nextStatus === "packed"
      });
      if (nextStatus === "ready_to_dispatch" && effectiveMode === "auto_api") {
        // Trigger immediate auto-assign when Ready to Dispatch is marked with Auto-Assign ON
        try {
          const res = await adminFetchJson<{
            assigned: { orderNumber: string; awb: string; carrier: string; strategyReason?: string }[];
            failed: { orderNumber: string; error: string }[];
          }>("/api/admin/logistics/auto-dispatch", {
            method: "POST",
            body: JSON.stringify({ orderId, forceImmediate: true })
          });
          if (res.assigned && res.assigned.length > 0) {
            const hit = res.assigned[0];
            toast.push(
              hit.awb === "ORDER_ONLY"
                ? `Ready to Dispatch → Pushed to ${hit.carrier} (accept & label in Shiprocket)`
                : `Ready to Dispatch → Auto-Assigned ${hit.carrier} · AWB ${hit.awb}`,
              "success"
            );
            onReload();
            return;
          }
          if (res.failed && res.failed.length > 0) {
            toast.push(`Marked Ready to dispatch, auto-assign failed: ${res.failed[0].error}`, "error");
            onReload();
            return;
          }
        } catch (autoErr) {
          toast.push(
            `Marked Ready to dispatch, auto-assign note: ${autoErr instanceof Error ? autoErr.message : "check 3PL"}`,
            "error"
          );
          onReload();
          return;
        }
      }
      toast.push(`Order moved to ${nextStatus.replace(/_/g, " ")}.`, "success");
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
          ? "Switched to Manual shipping."
          : mode === "auto_api"
            ? "Switched to Auto 3PL courier assignment."
            : "Reset to store default shipping mode.",
        "success"
      );
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not update shipping mode.", "error");
    } finally {
      setBusyMode(null);
    }
  };

  const assign3plNow = async () => {
    if (!dispatchUnlocked) {
      toast.push("Mark order as Ready to dispatch first before assigning a courier.", "error");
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
            ? `Pushed to ${hit.carrier} (Orders tab — awaiting AWB)`
            : `Booked ${hit.carrier} · AWB ${hit.awb}`,
          "success"
        );
      } else if (res.failed && res.failed.length > 0) {
        toast.push(res.failed[0].error || "Could not book courier.", "error");
      } else {
        toast.push("No eligible 3PL shipment queued (order may already have an AWB or missing PIN).", "error");
      }
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not book courier.", "error");
    } finally {
      setAssigningNow(false);
    }
  };

  const headlineCopy = hasActiveShipment
    ? "Shipment details are recorded below."
    : hasPendingOrderSync
      ? "Order is inside Shiprocket's Orders tab (no AWB yet) — accept & book inside Shiprocket, or mark Ready to dispatch to assign courier here."
      : orderStatus === "cancelled"
      ? "Order was cancelled — no courier will be booked."
      : !dispatchUnlocked
        ? isPaidBlocked
          ? "Waiting for payment completion before packing can begin."
          : "Complete packing steps or mark Ready to dispatch to unlock courier assignment."
        : effectiveMode === "manual"
          ? "Ready to dispatch — enter courier name and tracking number manually below."
          : autoDispatchState === "waiting_window" && autoDispatchEligibleAt
            ? statusInfo.countdownText
              ? `Ready to dispatch · Waiting for cancel window. Auto-books courier at ${when(autoDispatchEligibleAt)} IST (${statusInfo.countdownText} left).`
              : `Ready to dispatch · Cancel window ended — ready to book courier automatically.`
            : "Ready to dispatch — assign a 3PL courier now or switch to Manual.";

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
              Dispatch locked until Ready to dispatch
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
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line/80" role="group" aria-label="Shipping method">
              {(
                [
                  ["auto_api", "Auto 3PL"],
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

            {effectiveMode === "auto_api" && dispatchUnlocked && (
              <Button
                type="button"
                size="sm"
                loading={assigningNow}
                onClick={() => void assign3plNow()}
                className="h-9 rounded-full px-4"
              >
                <Zap className="size-3.5" aria-hidden />
                Book Courier Now
              </Button>
            )}
          </div>
        )}
      </div>

      {autoDispatchState === "failed" && autoDispatchError && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-caption text-rose-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <span className="font-semibold">Auto-booking failed:</span> {autoDispatchError} — Fix credentials or switch to{" "}
            <button type="button" onClick={() => void switchMode("manual")} className="font-semibold underline">
              Manual
            </button>
            .
          </div>
        </div>
      )}
    </div>
  );
}
