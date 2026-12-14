"use client";

import { Check, Input, Pick } from "@/components/admin/kit";
import { formatWindowDuration, normalizePrepaidCancellationPolicy, type PrepaidCancellationPolicy } from "@/lib/storefront-flags";
import {
  AUTO_COURIER_RULE_OPTIONS,
  type AutoCourierRule,
  type AutoDispatchAction,
  type AutoDispatchState,
  type DefaultFulfilmentMode,
  type LogisticsSettings,
  type OrderFulfilmentOverride
} from "@/lib/logistics/types";

export interface FulfilmentDisplay {
  effectiveMode: "manual" | "auto_api";
  label: string;
  tone: "green" | "amber" | "red" | "blue" | "grey";
  detail: string;
  remainingMs: number;
  countdownText: string | null;
}

export function formatCountdownMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

/**
 * Uniform display model shared across Admin Orders table, Order Detail page,
 * and the Logistics Control Center dispatch queue.
 */
export function describeFulfilmentStatus({
  fulfilmentMode,
  autoDispatchState,
  autoDispatchEligibleAt,
  orderStatus,
  hasShipment,
  hasPendingOrderSync = false,
  nowMs = Date.now()
}: {
  fulfilmentMode?: string | null;
  autoDispatchState?: string | null;
  autoDispatchEligibleAt?: string | null;
  orderStatus?: string | null;
  hasShipment?: boolean;
  hasPendingOrderSync?: boolean;
  nowMs?: number;
}): FulfilmentDisplay {
  const mode = (fulfilmentMode || "inherit") as OrderFulfilmentOverride;
  const state = (autoDispatchState || "none") as AutoDispatchState;
  const eligibleMs = autoDispatchEligibleAt ? new Date(autoDispatchEligibleAt).getTime() : NaN;
  const remainingMs = Number.isFinite(eligibleMs) ? Math.max(0, eligibleMs - nowMs) : 0;

  if (orderStatus === "cancelled") {
    return {
      effectiveMode: mode === "manual" ? "manual" : "auto_api",
      label: "Cancelled",
      tone: "grey",
      detail: "Auto-3PL dispatch cancelled",
      remainingMs: 0,
      countdownText: null
    };
  }

  if (hasPendingOrderSync) {
    return {
      effectiveMode: mode === "manual" ? "manual" : "auto_api",
      label: "In Shiprocket · No AWB",
      tone: "amber",
      detail: "Order pushed to Shiprocket Orders tab — assign AWB inside Shiprocket or in Plusmark",
      remainingMs: 0,
      countdownText: null
    };
  }

  if (hasShipment || state === "assigned") {
    return {
      effectiveMode: mode === "manual" ? "manual" : "auto_api",
      label: mode === "manual" ? "Manual · Shipped" : "Assigned",
      tone: "green",
      detail: "Courier / tracking recorded",
      remainingMs: 0,
      countdownText: null
    };
  }

  if (mode === "manual" || state === "skipped_manual") {
    return {
      effectiveMode: "manual",
      label: "Manual",
      tone: "blue",
      detail: "Admin processes and enters tracking manually",
      remainingMs: 0,
      countdownText: null
    };
  }

  if (state === "failed") {
    return {
      effectiveMode: "auto_api",
      label: "3PL Failed",
      tone: "red",
      detail: "Auto-booking failed — retry 3PL or switch to Manual",
      remainingMs: 0,
      countdownText: null
    };
  }

  if (state === "waiting_window" && remainingMs > 0) {
    const cd = formatCountdownMs(remainingMs);
    return {
      effectiveMode: "auto_api",
      label: `Hold · ${cd}`,
      tone: "amber",
      detail: "Waiting for customer cancellation window before assigning 3PL",
      remainingMs,
      countdownText: cd
    };
  }

  if (state === "ready" || (state === "waiting_window" && remainingMs === 0)) {
    return {
      effectiveMode: "auto_api",
      label: "Auto-3PL Ready",
      tone: "blue",
      detail: "Cancel window finished — due for automatic 3PL assignment",
      remainingMs: 0,
      countdownText: null
    };
  }

  return {
    effectiveMode: "auto_api",
    label: mode === "auto_api" ? "Auto-3PL" : "Global Default",
    tone: "grey",
    detail: "Awaiting payment / confirmation",
    remainingMs: 0,
    countdownText: null
  };
}

/**
 * Shared controls for Global Default Processing Mode (Manual vs Auto after Cancel Window),
 * Admin instant notifications, hold timing, and auto-courier selection rule.
 */
export function FulfilmentAutomationFields({
  settings,
  onChange,
  cancelPolicy,
  codEnabled,
  onCodChange
}: {
  settings: LogisticsSettings;
  onChange: (patch: Partial<LogisticsSettings>) => void;
  cancelPolicy?: PrepaidCancellationPolicy | null;
  codEnabled?: boolean;
  onCodChange?: (enabled: boolean) => void;
}) {
  const pol = cancelPolicy ? normalizePrepaidCancellationPolicy(cancelPolicy) : null;
  const linkedWindowMinutes = pol
    ? pol.customerCancelEnabled
      ? Math.max(pol.cancelWindowMinutes, pol.freeWindowMinutes)
      : pol.freeWindowMinutes
    : null;

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-subtle/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-3">
        <div>
          <h3 className="text-body-sm font-semibold text-ink">
            Order Processing &amp; Courier Timing
          </h3>
          <p className="mt-0.5 text-caption text-muted">
            Notify you first when an order arrives, wait for customer cancellation if active, then book 3PL automatically (or handle manually).
          </p>
        </div>
        {linkedWindowMinutes !== null && (
          <span className="rounded-full bg-surface px-3 py-1 text-caption font-medium text-ink ring-1 ring-line/80">
            Cancel window: {linkedWindowMinutes > 0 ? formatWindowDuration(linkedWindowMinutes) : "Off / Manual"}
          </span>
        )}
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {typeof codEnabled === "boolean" && onCodChange && (
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/70 bg-surface p-3.5">
            <div>
              <p className="text-body-sm font-semibold text-ink">
                {codEnabled ? "Cash on Delivery (COD) is Enabled" : "Prepaid Orders Only (COD Disabled Globally)"}
              </p>
              <p className="text-caption text-muted">
                {codEnabled
                  ? "Shoppers can pick either Online Payment or Cash on Delivery at checkout."
                  : "Cash on Delivery is hidden across checkout and blocked server-side for every user."}
              </p>
            </div>
            <Check
              label="Disable COD (Prepaid Only)"
              checked={!codEnabled}
              onChange={(prepaidOnly) => onCodChange(!prepaidOnly)}
            />
          </div>
        )}

        <Pick
          label="Auto-assign courier on Ready to Dispatch"
          value={settings.defaultFulfilmentMode}
          onChange={(v) => onChange({ defaultFulfilmentMode: v as DefaultFulfilmentMode })}
          options={[
            ["auto_immediate", "Auto-Assign ON (Books immediately on Ready to Dispatch)"],
            ["auto_after_cancel_window", "Auto-Assign After Cancel Window"],
            ["manual", "Manual (Auto-Assign OFF — choose/enter manually)"]
          ]}
          hint="Can still be flipped per order before booking."
        />

        <Pick
          label="Auto courier selection strategy"
          value={settings.autoCourierRule}
          onChange={(v) => onChange({ autoCourierRule: v as AutoCourierRule })}
          options={AUTO_COURIER_RULE_OPTIONS.map((opt) => [opt.value, opt.label])}
          hint={
            AUTO_COURIER_RULE_OPTIONS.find((opt) => opt.value === settings.autoCourierRule)?.description ||
            "Shiprocket API provides rates, ETD, ratings & recommendations dynamically."
          }
        />

        {settings.autoCourierRule === "preferred_courier" ? (
          <Input
            label="Preferred Courier Priority List"
            type="text"
            placeholder="Delhivery, Blue Dart, Xpressbees, DTDC"
            value={settings.preferredCourierNames}
            onChange={(e) => onChange({ preferredCourierNames: e.target.value })}
            hint="Comma-separated order; falls back to cheapest if none service the PIN."
          />
        ) : (
          <Input
            label="Cancel window hold delay (minutes)"
            type="number"
            min={0}
            value={String(settings.autoDispatchDelayMinutes)}
            onChange={(e) => onChange({ autoDispatchDelayMinutes: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
            hint={
              settings.useCancelWindowForAutoDispatch && linkedWindowMinutes && linkedWindowMinutes > 0
                ? `Synced to cancel window (${formatWindowDuration(linkedWindowMinutes)})`
                : "Used only when 'Auto-Assign After Cancel Window' is selected."
            }
          />
        )}

        <div className="sm:col-span-2 lg:col-span-3 grid gap-3 sm:grid-cols-2">
          {settings.defaultFulfilmentMode !== "manual" && (
            <div className="sm:col-span-2">
              <Pick
                label="When Auto-3PL runs (Fulfilment Workflow)"
                value={settings.autoDispatchAction}
                onChange={(v) => onChange({ autoDispatchAction: v as AutoDispatchAction })}
                options={[
                  ["book_awb", "Full Auto — Create Order + Assign AWB + Label + Pickup (Recommended)"],
                  ["push_order_only", "Amazon-Style Sync — Push Order Only to Shiprocket Orders Tab (AWB/Label inside Shiprocket)"]
                ]}
                hint={
                  settings.autoDispatchAction === "push_order_only"
                    ? "Orders appear in Shiprocket Orders tab without cutting courier charges; accept & generate AWB/label inside Shiprocket or assign later in Plusmark."
                    : "Fully automated: creates order in Shiprocket, picks courier, assigns AWB, schedules pickup, and fetches Label PDF."
                }
              />
            </div>
          )}
          <Check
            label="Hold 3PL booking until customer cancel window finishes"
            checked={settings.useCancelWindowForAutoDispatch}
            onChange={(v) => onChange({ useCancelWindowForAutoDispatch: v })}
            hint="Prevents wasted AWB bookings if a shopper cancels early."
          />
          <Check
            label="Request courier pickup automatically with AWB"
            checked={settings.autoSchedulePickup}
            onChange={(v) => onChange({ autoSchedulePickup: v })}
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-3 grid gap-3 border-t border-line/60 pt-3 sm:grid-cols-2">
          <Check
            label="Alert Admin immediately on every new order"
            checked={settings.notifyAdminOnNewOrder}
            onChange={(v) => onChange({ notifyAdminOnNewOrder: v })}
            hint="Shows in the Admin notification bell & emails Order Alert Email."
          />
          <Input
            label="Additional alert emails (optional)"
            type="text"
            placeholder="ops@company.com, dispatch@company.com"
            value={settings.adminNotifyEmails}
            onChange={(e) => onChange({ adminNotifyEmails: e.target.value })}
            hint="Comma-separated addresses."
          />
        </div>
      </div>
    </div>
  );
}
