"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Zap } from "lucide-react";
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
  paymentMethod?: string | null;
  fulfilmentMode?: string | null;
  autoDispatchState?: string | null;
  autoDispatchEligibleAt?: string | null;
  autoDispatchError?: string | null;
  effectiveMode: "manual" | "auto_api";
  hasActiveShipment: boolean;
  onReload: () => void;
}

/**
 * Clean 2-choice shipping mode selector (Auto 3PL vs Manual) with live
 * cancel-window countdown and plain-language dispatch status.
 */
export function OrderFulfilmentModeCard({
  orderId,
  orderStatus,
  paymentMethod,
  fulfilmentMode,
  autoDispatchState,
  autoDispatchEligibleAt,
  autoDispatchError,
  effectiveMode,
  hasActiveShipment,
  onReload
}: OrderFulfilmentModeCardProps) {
  const toast = useToast();
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [assigningNow, setAssigningNow] = useState(false);
  const [confirmingCod, setConfirmingCod] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const isClosed = ["cancelled", "delivered", "return_requested", "returned"].includes(orderStatus);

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
    nowMs
  });

  const currentOverride = (fulfilmentMode || "inherit") as OrderFulfilmentOverride;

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
        toast.push(`Booked ${hit.carrier} · AWB ${hit.awb}`, "success");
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

  const confirmPlacedCod = async () => {
    setConfirmingCod(true);
    try {
      await rpc("admin_set_order_status", {
        p_order_id: orderId,
        p_status: "confirmed",
        p_note: "Confirmed for manual shipping",
        p_notify: false
      });
      toast.push("Order confirmed.", "success");
      onReload();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not confirm order.", "error");
    } finally {
      setConfirmingCod(false);
    }
  };

  const headlineCopy = hasActiveShipment
    ? "Shipment details are recorded below."
    : orderStatus === "cancelled"
      ? "Order was cancelled — no courier will be booked."
      : effectiveMode === "manual"
        ? "Enter courier name and tracking number manually below."
        : autoDispatchState === "waiting_window" && autoDispatchEligibleAt
          ? statusInfo.countdownText
            ? `Waiting for customer cancel window. Auto-assigns at ${when(autoDispatchEligibleAt)} IST (${statusInfo.countdownText} left).`
            : `Cancel window finished at ${when(autoDispatchEligibleAt)} IST — ready to book courier.`
          : "Ready to assign via connected 3PL courier API.";

  return (
    <div className="mb-4 rounded-2xl bg-subtle/45 p-4">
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

        {!isClosed && !hasActiveShipment && (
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

            {effectiveMode === "manual" && orderStatus === "placed" && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={confirmingCod}
                onClick={() => void confirmPlacedCod()}
                className="h-9 rounded-full"
              >
                Confirm {paymentMethod === "cod" ? "COD" : ""} Order
              </Button>
            )}

            {effectiveMode === "auto_api" && (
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
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-caption text-rose-900">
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
