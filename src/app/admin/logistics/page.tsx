"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Calculator,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Hand,
  KeyRound,
  Printer,
  RefreshCw,
  Truck,
  Warehouse,
  XCircle,
  Zap
} from "lucide-react";
import { CHART_PALETTE, ChartCard, DonutChart, HorizontalBarsChart, type BarItem } from "@/components/admin/AdminCharts";
import { describeFulfilmentStatus, FulfilmentAutomationFields } from "@/components/admin/FulfilmentAutomationFields";
import { adminFetchJson, openShipmentLabelAsAdmin } from "@/components/admin/logistics-client";
import { AdminPageHeader, StatStrip } from "@/components/admin/Metrics";
import { Check as ToggleCheck, ErrorLine, Input, Loading, Pick, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { db, inr, rpc, when } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import {
  LOGISTICS_PROVIDER_CATALOG,
  normalizeLogisticsSettings,
  type LogisticsProviderId,
  type LogisticsSettings,
  type ProviderMode,
  type ProviderQuoteError,
  type ServiceabilityQuote
} from "@/lib/logistics/types";
import { PREPAID_CANCEL_POLICY_KEY, normalizePrepaidCancellationPolicy, type PrepaidCancellationPolicy } from "@/lib/storefront-flags";
import { useToast } from "@/state/toast";

interface PublicProviderView {
  id: LogisticsProviderId;
  name: string;
  tagline: string;
  enabled: boolean;
  mode: ProviderMode;
  priority: number;
  liveReady: boolean;
  credentials: Record<string, string>;
  hasSecretKeys: Record<string, boolean>;
  maskedWebhookSecret: string;
  updatedAt: string | null;
}

interface ConfigApiResponse {
  tableAvailable: boolean;
  settings: LogisticsSettings;
  providers: PublicProviderView[];
  webhookBaseUrl: string;
}

interface OverviewApiResponse {
  shipments: {
    id: string;
    order_id: string;
    provider?: string | null;
    carrier_id?: string | null;
    carrier_name?: string | null;
    service_name?: string | null;
    tracking_number?: string | null;
    tracking_url?: string | null;
    status: string;
    pickup_token?: string | null;
    shipping_cost_inr?: number | null;
    shipped_at?: string | null;
    eta_to?: string | null;
    created_at: string;
    orders?: {
      id: string;
      order_number: string;
      status: string;
      payment_method: string;
      total_inr: number;
      shipping_address?: { city?: string; state?: string; pincode?: string };
    };
  }[];
  webhooks: {
    id: string;
    provider: string;
    event_type: string;
    tracking_number: string | null;
    processed: boolean;
    error: string | null;
    received_at: string;
  }[];
  readyToShip: {
    id: string;
    order_number: string;
    status: string;
    payment_method: string;
    total_inr: number;
    placed_at: string;
    fulfilment_mode?: string;
    auto_dispatch_state?: string;
    auto_dispatch_eligible_at?: string | null;
    auto_dispatch_error?: string | null;
    shipping_address?: { city?: string; state?: string; pincode?: string };
  }[];
}

type HubTab = "overview" | "rates" | "providers" | "warehouse";

export default function AdminLogisticsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<HubTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [config, setConfig] = useState<ConfigApiResponse | null>(null);
  const [overview, setOverview] = useState<OverviewApiResponse | null>(null);

  // Provider draft edits keyed by provider ID
  const [provDrafts, setProvDrafts] = useState<
    Record<
      string,
      {
        enabled: boolean;
        mode: ProviderMode;
        priority: string;
        credentials: Record<string, string>;
        webhookSecret: string;
      }
    >
  >({});
  const [settingsDraft, setSettingsDraft] = useState<LogisticsSettings>(() => normalizeLogisticsSettings(null));
  const [savingProvId, setSavingProvId] = useState<string | null>(null);
  const [testingProvId, setTestingProvId] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Rate calculator state
  const [calcPin, setCalcPin] = useState("400001");
  const [calcWeightKg, setCalcWeightKg] = useState("4.0");
  const [calcLen, setCalcLen] = useState("95");
  const [calcBre, setCalcBre] = useState("65");
  const [calcHei, setCalcHei] = useState("8");
  const [calcVal, setCalcVal] = useState("2499");
  const [calcCod, setCalcCod] = useState(false);
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcResult, setCalcResult] = useState<{
    quotes: ServiceabilityQuote[];
    errors: ProviderQuoteError[];
  } | null>(null);

  // Shipment row actions
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [carrierSeedBusy, setCarrierSeedBusy] = useState(false);
  const [autoDispatchBusy, setAutoDispatchBusy] = useState(false);
  const [rowModeBusyId, setRowModeBusyId] = useState<string | null>(null);
  const [cancelPolicy, setCancelPolicy] = useState<PrepaidCancellationPolicy | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, ov, polRes] = await Promise.all([
        adminFetchJson<ConfigApiResponse>("/api/admin/logistics/config"),
        adminFetchJson<OverviewApiResponse>("/api/admin/logistics/shipments"),
        db().from("site_content").select("value").eq("key", PREPAID_CANCEL_POLICY_KEY).maybeSingle()
      ]);
      setConfig(cfg);
      setOverview(ov);
      setSettingsDraft(normalizeLogisticsSettings(cfg.settings));
      if (!polRes.error && polRes.data) {
        setCancelPolicy(normalizePrepaidCancellationPolicy(polRes.data.value));
      }
      const drafts: typeof provDrafts = {};
      for (const p of cfg.providers) {
        drafts[p.id] = {
          enabled: p.enabled,
          mode: p.mode,
          priority: String(p.priority),
          credentials: { ...p.credentials },
          webhookSecret: p.maskedWebhookSecret || ""
        };
      }
      setProvDrafts(drafts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load 3PL logistics settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const hasWaitingWindow = (overview?.readyToShip ?? []).some((o) => o.auto_dispatch_state === "waiting_window");
  useEffect(() => {
    if (!hasWaitingWindow) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasWaitingWindow]);

  const shipmentStats = useMemo(() => {
    const list = overview?.shipments ?? [];
    const inTransit = list.filter((s) => ["pending", "dispatched", "in_transit", "out_for_delivery"].includes(s.status)).length;
    const delivered = list.filter((s) => s.status === "delivered").length;
    const exceptions = list.filter((s) => ["failed", "returned"].includes(s.status)).length;
    const totalFreight = list.reduce((sum, s) => sum + Number(s.shipping_cost_inr || 0), 0);

    const byStatus = new Map<string, number>();
    const byProvider = new Map<string, { count: number; cost: number }>();
    for (const s of list) {
      byStatus.set(s.status, (byStatus.get(s.status) ?? 0) + 1);
      const provKey = (s.provider && s.provider !== "manual" ? s.provider : s.carrier_name || s.carrier_id || "Manual").trim();
      const cur = byProvider.get(provKey) ?? { count: 0, cost: 0 };
      cur.count += 1;
      cur.cost += Number(s.shipping_cost_inr || 0);
      byProvider.set(provKey, cur);
    }

    const statusSlices = Array.from(byStatus.entries()).map(([st, cnt], i) => ({
      id: st,
      label: st.replace(/_/g, " "),
      value: cnt,
      color:
        st === "delivered"
          ? "#059669"
          : st === "failed" || st === "returned"
            ? "#dc2626"
            : CHART_PALETTE[i % CHART_PALETTE.length]
    }));

    const providerBars: BarItem[] = Array.from(byProvider.entries())
      .map(([name, v]) => ({
        id: name,
        label: name.replace(/_/g, " ").toUpperCase(),
        value: v.count,
        displayValue: `${v.count} shipments`,
        meta: v.cost > 0 ? `${inr(v.cost)} freight` : undefined
      }))
      .sort((a, b) => b.value - a.value);

    return {
      total: list.length,
      inTransit,
      delivered,
      exceptions,
      totalFreight,
      statusSlices,
      providerBars
    };
  }, [overview?.shipments]);

  const copyWebhookUrl = async (provId: string) => {
    if (!config?.webhookBaseUrl) return;
    const url = `${config.webhookBaseUrl}?provider=${encodeURIComponent(provId)}`;
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedId(provId);
      toast.push("Webhook URL copied.", "success");
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.push("Copy failed; select URL manually.", "info");
    }
  };

  const saveProvider = async (provId: LogisticsProviderId) => {
    const draft = provDrafts[provId];
    if (!draft) return;
    setSavingProvId(provId);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "save_provider",
          provider: {
            id: provId,
            enabled: draft.enabled,
            mode: draft.mode,
            priority: Number(draft.priority) || 1,
            credentials: draft.credentials,
            webhookSecret: draft.webhookSecret
          }
        })
      });
      toast.push(`${LOGISTICS_PROVIDER_CATALOG[provId].name} settings saved.`, "success");
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Save failed.", "error");
    } finally {
      setSavingProvId(null);
    }
  };

  const testProvider = async (provId: LogisticsProviderId) => {
    const draft = provDrafts[provId];
    if (!draft) return;
    setTestingProvId(provId);
    try {
      const res = await adminFetchJson<{ ok: boolean; message: string }>("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "test_provider",
          provider: {
            id: provId,
            enabled: draft.enabled,
            mode: draft.mode,
            priority: Number(draft.priority) || 1,
            credentials: draft.credentials,
            webhookSecret: draft.webhookSecret
          }
        })
      });
      toast.push(res.message || "Connection verified.", "success");
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Test connection failed.", "error");
    } finally {
      setTestingProvId(null);
    }
  };

  const saveWarehouseSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({ action: "save_settings", settings: settingsDraft })
      });
      toast.push("Warehouse pickup & package defaults saved.", "success");
      await loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not save settings.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const runRateCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalcLoading(true);
    try {
      const res = await adminFetchJson<{ quotes: ServiceabilityQuote[]; errors: ProviderQuoteError[] }>(
        "/api/admin/logistics/rates",
        {
          method: "POST",
          body: JSON.stringify({
            deliveryPincode: calcPin.trim(),
            isCod: calcCod,
            declaredValueInr: Number(calcVal) || 1000,
            parcel: {
              weightGrams: Math.max(200, Math.round((Number(calcWeightKg) || 1) * 1000)),
              lengthCm: Math.max(10, Number(calcLen) || 40),
              breadthCm: Math.max(10, Number(calcBre) || 30),
              heightCm: Math.max(2, Number(calcHei) || 8)
            }
          })
        }
      );
      setCalcResult({ quotes: res.quotes ?? [], errors: res.errors ?? [] });
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Rate check failed.", "error");
    } finally {
      setCalcLoading(false);
    }
  };

  const syncTrackRow = async (shipmentId: string) => {
    setSyncingId(shipmentId);
    try {
      const res = await adminFetchJson<{ tracked: { status: string; activity: string } }>("/api/admin/logistics/track", {
        method: "POST",
        body: JSON.stringify({ shipmentId })
      });
      toast.push(`${res.tracked.status.replace(/_/g, " ")}: ${res.tracked.activity}`, "success");
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not sync tracking.", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const cancelAwbRow = async (shipmentId: string, awb?: string | null) => {
    if (!window.confirm(`Cancel AWB ${awb || ""}?`)) return;
    try {
      await adminFetchJson("/api/admin/logistics/cancel", {
        method: "POST",
        body: JSON.stringify({ shipmentId })
      });
      toast.push("Shipment cancelled.", "success");
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Cancel failed.", "error");
    }
  };

  const ensureCarriersSeeded = async () => {
    setCarrierSeedBusy(true);
    try {
      await db()
        .from("carriers")
        .upsert(
          [
            { id: "shiprocket", name: "Shiprocket", tracking_url_template: "https://shiprocket.co/tracking/{tracking}", active: true },
            { id: "amazon_shipping", name: "Amazon Shipping", tracking_url_template: "https://track.amazon.in/tracking/{tracking}", active: true },
            { id: "delhivery", name: "Delhivery", tracking_url_template: "https://www.delhivery.com/track/package/{tracking}", active: true },
            { id: "bluedart", name: "Blue Dart", tracking_url_template: "https://www.bluedart.com/tracking?trackFor=0&trackNo={tracking}", active: true },
            { id: "xpressbees", name: "Xpressbees", tracking_url_template: "https://www.xpressbees.com/track?awb={tracking}", active: true },
            { id: "shadowfax", name: "Shadowfax", tracking_url_template: "https://tracker.shadowfax.in/#/track/{tracking}", active: true }
          ],
          { onConflict: "id" }
        );
      toast.push("Courier carrier entries verified.", "success");
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not seed carriers.", "error");
    } finally {
      setCarrierSeedBusy(false);
    }
  };

  const runDueAutoDispatch = async (orderId?: string, forceImmediate = false) => {
    setAutoDispatchBusy(true);
    try {
      const res = await adminFetchJson<{
        processed: number;
        assigned: { orderNumber: string; awb: string; carrier: string }[];
        failed: { orderNumber: string; error: string }[];
      }>("/api/admin/logistics/auto-dispatch", {
        method: "POST",
        body: JSON.stringify(orderId ? { orderId, forceImmediate } : {})
      });
      if (res.assigned.length > 0) {
        toast.push(
          `Assigned 3PL for ${res.assigned.map((a) => `${a.orderNumber} (${a.carrier} · ${a.awb})`).join(", ")}`,
          "success"
        );
      } else if (res.failed.length > 0) {
        toast.push(`${res.failed[0].orderNumber}: ${res.failed[0].error}`, "error");
      } else {
        toast.push("No orders past their cancellation window are currently due for auto-dispatch.", "info");
      }
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Auto-dispatch run failed.", "error");
    } finally {
      setAutoDispatchBusy(false);
    }
  };

  const switchQueueFulfilment = async (orderId: string, mode: "manual" | "auto_api") => {
    setRowModeBusyId(orderId);
    try {
      await rpc("admin_set_order_fulfilment", { p_order_id: orderId, p_mode: mode, p_assign_now: false });
      toast.push(mode === "manual" ? "Switched order to Manual processing." : "Switched order to Auto 3PL API.", "success");
      await loadAll();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not change fulfilment mode.", "error");
    } finally {
      setRowModeBusyId(null);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Logistics & 3PL"
        lede="Manage Shiprocket, Delhivery & Amazon Shipping accounts, live rates, labels, and dispatch timing."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Logistics" }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={carrierSeedBusy}
              onClick={() => void ensureCarriersSeeded()}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              Sync Carrier List
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void loadAll()}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Refresh
            </Button>
          </div>
        }
      />

      {error && <ErrorLine message={error} onRetry={() => void loadAll()} />}

      {config && !config.tableAvailable && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-body-sm text-amber-950">
          Database migration <code>20270101000022_logistics_3pl_integration.sql</code> needs to be pushed before saving API keys into DB. Sandbox quotes and manual carriers remain active.
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mb-5 flex w-fit flex-wrap gap-1.5 rounded-full bg-surface p-1.5 ring-1 ring-line/80" role="tablist">
        {(
          [
            ["overview", "Overview", Truck],
            ["rates", "Rate Check", Calculator],
            ["providers", "3PL Accounts", KeyRound],
            ["warehouse", "Pickup & Automation", Warehouse]
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={classNames(
              "inline-flex h-9 items-center gap-2 rounded-full px-4 text-caption font-medium transition-colors",
              tab === id ? "bg-ink text-surface" : "text-ink-soft hover:bg-subtle hover:text-ink"
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {loading && !config ? (
        <Loading what="Loading 3PL logistics control center" />
      ) : (
        <>
          {tab === "overview" && (
            <div className="flex flex-col gap-5">
              <StatStrip
                items={[
                  { label: "Total shipments", value: String(shipmentStats.total), note: "AWBs & dispatches" },
                  { label: "In transit", value: String(shipmentStats.inTransit), note: "Active deliveries" },
                  { label: "Delivered", value: String(shipmentStats.delivered), note: "POD recorded" },
                  { label: "Exceptions / RTO", value: String(shipmentStats.exceptions), note: "Failed or returned" },
                  { label: "Ready to ship", value: String(overview?.readyToShip.length ?? 0), note: `${(overview?.readyToShip ?? []).filter((o) => o.auto_dispatch_state === "waiting_window").length} waiting cancel window` },
                  {
                    label: "Active 3PLs",
                    value: String((config?.providers ?? []).filter((p) => p.enabled).length),
                    note: `${(config?.providers ?? []).filter((p) => p.enabled && p.mode === "live").length} live · ${(config?.providers ?? []).filter((p) => p.enabled && p.mode === "sandbox").length} sandbox`
                  }
                ]}
              />

              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title="Shipment Status Breakdown" subtitle="Live tracking states across all dispatches">
                  <DonutChart
                    centerTitle="Shipments"
                    centerValue={String(shipmentStats.total)}
                    emptyLabel="No shipments dispatched yet."
                    slices={shipmentStats.statusSlices}
                  />
                </ChartCard>

                <ChartCard title="Volume by 3PL Partner" subtitle="Booked shipments & freight cost">
                  <HorizontalBarsChart
                    items={shipmentStats.providerBars}
                    emptyLabel="Book shipments via Amazon Shipping, Shiprocket, or Delhivery to see carrier breakdown."
                  />
                </ChartCard>
              </div>

              {(overview?.readyToShip.length ?? 0) > 0 && (
                <Section
                  title={`Waiting Dispatch (${overview?.readyToShip.length})`}
                  aside={
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={autoDispatchBusy}
                      onClick={() => void runDueAutoDispatch()}
                      className="h-8 rounded-full px-3.5 text-caption"
                    >
                      <Zap className="size-3.5" aria-hidden />
                      Process Due Auto-3PL
                    </Button>
                  }
                >
                  <SimpleTable
                    head={["Order", "City / PIN", "Dispatch Plan", "Total", "Actions"]}
                    rows={(overview?.readyToShip ?? []).map((o) => {
                      const fInfo = describeFulfilmentStatus({
                        fulfilmentMode: o.fulfilment_mode,
                        autoDispatchState: o.auto_dispatch_state,
                        autoDispatchEligibleAt: o.auto_dispatch_eligible_at,
                        orderStatus: o.status,
                        hasShipment: false,
                        nowMs
                      });
                      const isManual = fInfo.effectiveMode === "manual";
                      return [
                        <div key="o">
                          <Link href={`/admin/orders/${o.id}`} className="font-semibold text-ink underline underline-offset-4 hover:opacity-80">
                            {o.order_number}
                          </Link>
                          <div className="mt-0.5 text-caption text-muted">{o.payment_method.toUpperCase()} · {o.status}</div>
                        </div>,
                        `${o.shipping_address?.city ?? ""}, ${o.shipping_address?.pincode ?? ""}`,
                        <div key="fm" className="flex flex-col items-start gap-1">
                          <Pill tone={fInfo.tone}>{fInfo.label}</Pill>
                          {o.auto_dispatch_error && (
                            <span className="max-w-[14rem] truncate text-[0.6875rem] text-rose-700" title={o.auto_dispatch_error}>
                              {o.auto_dispatch_error}
                            </span>
                          )}
                        </div>,
                        <span key="t" className="tabular font-medium">{inr(o.total_inr)}</span>,
                        <div key="a" className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/admin/orders/${o.id}`}
                            className="inline-flex h-8 items-center rounded-full bg-ink px-3.5 text-caption font-medium text-surface hover:opacity-90"
                          >
                            Open
                          </Link>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={rowModeBusyId === o.id}
                            loading={rowModeBusyId === o.id}
                            onClick={() => void switchQueueFulfilment(o.id, isManual ? "auto_api" : "manual")}
                            className="h-8 rounded-full px-3 text-caption"
                          >
                            {isManual ? <Clock className="size-3" aria-hidden /> : <Hand className="size-3" aria-hidden />}
                            {isManual ? "Auto 3PL" : "Manual"}
                          </Button>
                          {!isManual && (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={autoDispatchBusy}
                              onClick={() => void runDueAutoDispatch(o.id, true)}
                              className="h-8 rounded-full px-3 text-caption"
                            >
                              <Zap className="size-3" aria-hidden />
                              Book Now
                            </Button>
                          )}
                        </div>
                      ];
                    })}
                    empty="All active orders are dispatched."
                  />
                </Section>
              )}

              <Section title="Booked Shipments & Live Tracking">
                <SimpleTable
                  head={["AWB / Courier", "Order", "Service / Weight", "Status", "Dates", "Actions"]}
                  empty="No shipments booked yet."
                  rows={(overview?.shipments ?? []).map((s) => [
                    <div key="c">
                      <div className="font-semibold text-ink">{s.carrier_name || s.provider || "Courier"}</div>
                      <div className="flex items-center gap-1.5 font-mono text-caption text-muted">
                        <span>{s.tracking_number || "No AWB"}</span>
                        {s.tracking_url && (
                          <a href={s.tracking_url} target="_blank" rel="noopener noreferrer" aria-label="Open carrier tracking" className="text-primary">
                            <ExternalLink className="size-3" aria-hidden />
                          </a>
                        )}
                      </div>
                    </div>,
                    s.orders ? (
                      <Link key="ord" href={`/admin/orders/${s.orders.id}`} className="font-semibold text-primary hover:underline">
                        {s.orders.order_number}
                      </Link>
                    ) : (
                      s.order_id.slice(0, 8)
                    ),
                    <div key="w" className="text-caption">
                      <div>{s.service_name || "Standard"}</div>
                      {s.shipping_cost_inr != null && <div className="tabular text-muted">{inr(s.shipping_cost_inr)}</div>}
                    </div>,
                    <Pill key="st" tone={statusTone(s.status)}>{s.status.replace(/_/g, " ")}</Pill>,
                    <div key="dt" className="text-caption text-muted">
                      {s.shipped_at ? `Shipped ${when(s.shipped_at)}` : when(s.created_at)}
                      {s.eta_to ? ` · ETA ${s.eta_to}` : ""}
                    </div>,
                    <div key="act" className="flex flex-wrap gap-1.5">
                      {s.tracking_number && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-8 rounded-full px-3 text-[0.6875rem]"
                          loading={syncingId === s.id}
                          onClick={() => void syncTrackRow(s.id)}
                        >
                          <RefreshCw className="size-3" aria-hidden />
                          Sync Track
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 rounded-full px-3 text-[0.6875rem]"
                        onClick={() => void openShipmentLabelAsAdmin(s.id).catch((e: Error) => toast.push(e.message, "error"))}
                      >
                        <Printer className="size-3" aria-hidden />
                        Label
                      </Button>
                      {s.tracking_number && !["delivered", "failed", "returned"].includes(s.status) && (
                        <Button
                          size="sm"
                          variant="quiet"
                          className="h-8 rounded-full px-2.5 text-[0.6875rem] text-danger"
                          onClick={() => void cancelAwbRow(s.id, s.tracking_number)}
                        >
                          <XCircle className="size-3" aria-hidden />
                          Cancel
                        </Button>
                      )}
                    </div>
                  ])}
                />
              </Section>

              <Section
                title="Carrier Webhook Audit Log"
                aside={
                  <span className="inline-flex items-center gap-1 text-caption text-muted">
                    <Activity className="size-3.5" aria-hidden />
                    Auto-syncs Delivery &amp; NDR scans
                  </span>
                }
              >
                <SimpleTable
                  head={["Received", "Provider", "Event", "AWB", "Status"]}
                  empty="No inbound webhook events received yet."
                  rows={(overview?.webhooks ?? []).map((w) => [
                    when(w.received_at),
                    <span key="p" className="font-semibold uppercase text-caption">{w.provider}</span>,
                    w.event_type,
                    <span key="a" className="font-mono text-caption">{w.tracking_number || "—"}</span>,
                    w.error ? <Pill key="s" tone="red">{w.error}</Pill> : <Pill key="s" tone={w.processed ? "green" : "amber"}>{w.processed ? "Processed" : "Pending"}</Pill>
                  ])}
                />
              </Section>
            </div>
          )}

          {tab === "rates" && (
            <Section
              title="Multi-Carrier Rate & Serviceability Calculator"
              aside={<span className="text-caption text-muted">Origin PIN: {settingsDraft.pincode}</span>}
            >
              <form onSubmit={runRateCalc} className="grid gap-3 sm:grid-cols-6">
                <Input label="Destination PIN *" value={calcPin} onChange={(e) => setCalcPin(e.target.value)} required placeholder="400001" />
                <Input label="Weight (kg)" type="number" step="0.1" value={calcWeightKg} onChange={(e) => setCalcWeightKg(e.target.value)} />
                <Input label="Length (cm)" type="number" value={calcLen} onChange={(e) => setCalcLen(e.target.value)} />
                <Input label="Breadth (cm)" type="number" value={calcBre} onChange={(e) => setCalcBre(e.target.value)} />
                <Input label="Height (cm)" type="number" value={calcHei} onChange={(e) => setCalcHei(e.target.value)} />
                <Input label="Order Value ₹" type="number" value={calcVal} onChange={(e) => setCalcVal(e.target.value)} />
                <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-6">
                  <ToggleCheck label="Cash on Delivery (COD)" checked={calcCod} onChange={setCalcCod} />
                  <Button type="submit" loading={calcLoading} className="rounded-full px-5">
                    <Calculator className="size-4" aria-hidden />
                    Compare All 3PL Rates
                  </Button>
                </div>
              </form>

              {calcResult && (
                <div className="mt-5 flex flex-col gap-3">
                  {calcResult.errors.length > 0 && (
                    <div className="rounded-xl bg-amber-50 p-3 text-caption text-amber-950">
                      {calcResult.errors.map((err) => (
                        <div key={err.provider}>
                          <strong>{err.providerName}:</strong> {err.error}
                        </div>
                      ))}
                    </div>
                  )}
                  <SimpleTable
                    head={["Provider", "Courier / Service", "Mode", "COD", "Est. Delivery", "Estimated Rate"]}
                    empty="No serviceable carriers found for this route."
                    rows={calcResult.quotes.map((q) => [
                      <span key="p" className="font-semibold text-ink">{q.providerName}</span>,
                      <div key="c">
                        <span className="font-medium text-ink">{q.courierName}</span>
                        <div className="text-[0.6875rem] text-muted">{q.serviceName}</div>
                      </div>,
                      <Pill key="m" tone={q.mode === "live" ? "green" : "amber"}>{q.mode}</Pill>,
                      <Pill key="cod" tone={q.codAvailable ? "green" : "neutral"}>{q.codAvailable ? "Yes" : "No"}</Pill>,
                      q.estimatedDays ? `${q.estimatedDays} days${q.etd ? ` (${q.etd})` : ""}` : "—",
                      <span key="r" className="tabular font-bold text-ink">{q.rateInr > 0 ? inr(q.rateInr) : "Account contract"}</span>
                    ])}
                  />
                </div>
              )}
            </Section>
          )}

          {tab === "providers" && (
            <div className="grid gap-4 lg:grid-cols-2">
              {(config?.providers ?? []).map((p) => {
                const meta = LOGISTICS_PROVIDER_CATALOG[p.id];
                const draft = provDrafts[p.id];
                if (!draft) return null;
                const webhookUrl = config?.webhookBaseUrl
                  ? `${config.webhookBaseUrl}?provider=${p.id}`
                  : "";

                return (
                  <Section
                    key={p.id}
                    title={meta.name}
                    aside={
                      <div className="flex items-center gap-1.5">
                        <Pill tone={draft.enabled ? "green" : "neutral"}>{draft.enabled ? "Enabled" : "Off"}</Pill>
                        <Pill tone={draft.mode === "live" ? "blue" : "amber"}>
                          {draft.mode === "live" ? "LIVE API" : "SANDBOX"}
                        </Pill>
                      </div>
                    }
                  >
                    <p className="mb-3 text-caption text-muted">{meta.tagline}</p>

                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-subtle/45 p-3">
                      <ToggleCheck
                        label="Enable provider"
                        checked={draft.enabled}
                        onChange={(enabled) =>
                          setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], enabled } }))
                        }
                      />
                      <div className="inline-flex rounded-full bg-surface p-0.5 text-caption">
                        {(["sandbox", "live"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], mode: m } }))
                            }
                            className={classNames(
                              "rounded-full px-3 py-1 font-semibold capitalize transition-colors",
                              draft.mode === m ? "bg-ink text-page" : "text-muted hover:text-ink"
                            )}
                          >
                            {m === "sandbox" ? "Sandbox Test" : "Live API"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      {meta.fields.map((field) => (
                        <Input
                          key={field.key}
                          label={`${field.label}${field.requiredInLive ? " *" : ""}`}
                          type={field.secret ? "password" : "text"}
                          value={draft.credentials[field.key] ?? ""}
                          onChange={(e) =>
                            setProvDrafts((cur) => ({
                              ...cur,
                              [p.id]: {
                                ...cur[p.id],
                                credentials: { ...cur[p.id].credentials, [field.key]: e.target.value }
                              }
                            }))
                          }
                          placeholder={field.placeholder}
                          hint={field.hint}
                        />
                      ))}

                      <Input
                        label="Webhook Secret (optional verification key)"
                        type="password"
                        value={draft.webhookSecret}
                        onChange={(e) =>
                          setProvDrafts((cur) => ({ ...cur, [p.id]: { ...cur[p.id], webhookSecret: e.target.value } }))
                        }
                        placeholder="Header x-api-key / x-webhook-secret"
                      />

                      {webhookUrl && (
                        <div className="rounded-xl border border-line bg-page/60 p-2.5">
                          <div className="flex items-center justify-between gap-2 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                            <span>Inbound Webhook URL</span>
                            <button
                              type="button"
                              onClick={() => void copyWebhookUrl(p.id)}
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                            >
                              {copiedId === p.id ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                              {copiedId === p.id ? "Copied" : "Copy URL"}
                            </button>
                          </div>
                          <p className="mt-1 break-all font-mono text-[0.6875rem] text-ink-soft">{webhookUrl}</p>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          size="sm"
                          loading={savingProvId === p.id}
                          disabled={savingProvId === p.id}
                          onClick={() => void saveProvider(p.id)}
                          className="rounded-full px-4"
                        >
                          Save {meta.name}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={testingProvId === p.id}
                          disabled={testingProvId === p.id}
                          onClick={() => void testProvider(p.id)}
                          className="rounded-full"
                        >
                          Test Connection
                        </Button>
                      </div>
                    </div>
                  </Section>
                );
              })}
            </div>
          )}

          {tab === "warehouse" && (
            <Section title="Origin Warehouse & Board Packaging Defaults">
              <form onSubmit={saveWarehouseSettings} className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Warehouse / Pickup Nickname *"
                  hint="Must match your Shiprocket & Delhivery warehouse name"
                  value={settingsDraft.pickupName}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, pickupName: e.target.value }))}
                  required
                />
                <Input
                  label="Contact Name"
                  value={settingsDraft.contactName}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, contactName: e.target.value }))}
                />
                <Input
                  label="Pickup Phone *"
                  value={settingsDraft.phone}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, phone: e.target.value }))}
                  required
                />
                <Input
                  label="Dispatch Email"
                  type="email"
                  value={settingsDraft.email}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, email: e.target.value }))}
                />
                <Input
                  label="Origin PIN Code *"
                  value={settingsDraft.pincode}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, pincode: e.target.value }))}
                  required
                />
                <Input
                  label="Seller GSTIN"
                  value={settingsDraft.gstin}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, gstin: e.target.value }))}
                />
                <Input
                  label="Address Line 1 *"
                  value={settingsDraft.addressLine1}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, addressLine1: e.target.value }))}
                  className="sm:col-span-2"
                  required
                />
                <Input
                  label="Address Line 2"
                  value={settingsDraft.addressLine2}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, addressLine2: e.target.value }))}
                />
                <Input
                  label="City *"
                  value={settingsDraft.city}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, city: e.target.value }))}
                  required
                />
                <Input
                  label="State *"
                  value={settingsDraft.state}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, state: e.target.value }))}
                  required
                />
                <Pick
                  label="Default Primary Provider"
                  value={settingsDraft.defaultProvider}
                  onChange={(v) =>
                    setSettingsDraft((s) => ({ ...s, defaultProvider: v as LogisticsProviderId }))
                  }
                  options={[
                    ["shiprocket", "Shiprocket"],
                    ["delhivery", "Delhivery"],
                    ["amazon_shipping", "Amazon Shipping"],
                    ["custom", "Custom 3PL"]
                  ]}
                />
                <Input
                  label="Fallback Weight (grams)"
                  type="number"
                  value={String(settingsDraft.defaultWeightGrams)}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, defaultWeightGrams: Number(e.target.value) || 1000 }))}
                />
                <Input
                  label="Board Packaging Padding (cm)"
                  type="number"
                  value={String(settingsDraft.packagePaddingCm)}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, packagePaddingCm: Number(e.target.value) || 0 }))}
                />
                <Input
                  label="Default Length × Breadth (cm)"
                  type="number"
                  value={String(settingsDraft.defaultLengthCm)}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, defaultLengthCm: Number(e.target.value) || 60 }))}
                />
                <div className="sm:col-span-3">
                  <FulfilmentAutomationFields
                    settings={settingsDraft}
                    cancelPolicy={cancelPolicy}
                    onChange={(patch) => setSettingsDraft((s) => ({ ...s, ...patch }))}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit" loading={savingSettings} className="rounded-full px-5">
                    Save Warehouse, Fulfilment &amp; Packaging Defaults
                  </Button>
                </div>
              </form>
            </Section>
          )}
        </>
      )}
    </>
  );
}
