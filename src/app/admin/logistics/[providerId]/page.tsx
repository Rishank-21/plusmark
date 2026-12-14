"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileText,
  Printer,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Warehouse
} from "lucide-react";
import {
  AreaTrendChart,
  CHART_PALETTE,
  ChartCard,
  DonutChart,
  type TrendPoint
} from "@/components/admin/AdminCharts";
import {
  LogisticsProviderLogo,
  LogisticsProviderSettingsDrawer,
  isRealBookingActive,
  providerDraftFromPublic,
  type ProviderDraftState,
  type PublicProviderView,
  type ShiprocketPickupLocation
} from "@/components/admin/LogisticsProviderUi";
import { AdminPageHeader, MetricsTable, StatStrip } from "@/components/admin/Metrics";
import { ErrorLine, Input, Loading, PaperCutDivider, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { adminFetchJson, openShipmentDocumentAsAdmin, type ShipmentDocType } from "@/components/admin/logistics-client";
import { type ShipmentRowLite } from "@/components/admin/Order3plDispatchPanel";
import { Button } from "@/components/ui/Button";
import { inr, when } from "@/lib/backend/admin";
import { normalizeLogisticsSettings, type LogisticsSettings, type ServiceabilityQuote } from "@/lib/logistics/types";
import { useToast } from "@/state/toast";

interface ProviderShipmentItem extends ShipmentRowLite {
  order_id: string;
  created_at: string;
  delivered_at?: string | null;
  eta_from?: string | null;
  provider_payload?: Record<string, unknown> | null;
  orders?: {
    id: string;
    order_number: string;
    status: string;
    payment_method: string;
    total_inr: number;
    placed_at: string;
    shipping_address?: {
      recipient_name?: string;
      recipientName?: string;
      city?: string;
      state?: string;
      pincode?: string;
    };
  };
}

interface WebhookEventRow {
  id: string;
  provider: string;
  event_type: string;
  tracking_number: string | null;
  processed: boolean;
  error: string | null;
  received_at: string;
}

type ShipmentFilter = "all" | "active" | "delivered" | "failed_rto" | "sandbox" | "live";

function isSandboxShipmentRow(s: ProviderShipmentItem): boolean {
  const payload = s.provider_payload;
  if (payload && typeof payload === "object" && (payload as { sandbox?: unknown }).sandbox === true) return true;
  return /\(sandbox\)/i.test(s.carrier_name ?? "");
}

export default function AdminLogisticsProviderPage() {
  const { providerId } = useParams<{ providerId: string }>();
  const router = useRouter();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<PublicProviderView | null>(null);
  const [draft, setDraft] = useState<ProviderDraftState | null>(null);
  const [settings, setSettings] = useState<LogisticsSettings>(() => normalizeLogisticsSettings(null));
  const [webhookBaseUrl, setWebhookBaseUrl] = useState("");
  const [shipments, setShipments] = useState<ProviderShipmentItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEventRow[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pickupLocations, setPickupLocations] = useState<ShiprocketPickupLocation[]>([]);
  const [connMessage, setConnMessage] = useState<string | null>(null);

  const [chartMetric, setChartMetric] = useState<"orders" | "revenue">("orders");
  const [filter, setFilter] = useState<ShipmentFilter>("all");
  const [search, setSearch] = useState("");
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [downloadingDoc, setDownloadingDoc] = useState<string | null>(null);

  // Scoped quick rate / serviceability check
  const [ratePin, setRatePin] = useState("400001");
  const [rateWeightKg, setRateWeightKg] = useState("4.0");
  const [rateIsCod, setRateIsCod] = useState(false);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateQuotes, setRateQuotes] = useState<ServiceabilityQuote[]>([]);
  const [ratePinCity, setRatePinCity] = useState<string | null>(null);
  const [rateError, setRateError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgRes, shipRes] = await Promise.all([
        adminFetchJson<{
          settings: LogisticsSettings;
          providers: PublicProviderView[];
          webhookBaseUrl: string;
        }>("/api/admin/logistics/config"),
        adminFetchJson<{
          shipments: ProviderShipmentItem[];
          webhooks: WebhookEventRow[];
        }>(`/api/admin/logistics/shipments?provider=${encodeURIComponent(providerId)}`)
      ]);

      const found = cfgRes.providers.find((p) => p.id === providerId) ?? null;
      if (!found) {
        throw new Error(`Shipping partner "${providerId}" was not found.`);
      }
      setProvider(found);
      setDraft(providerDraftFromPublic(found));
      setSettings(normalizeLogisticsSettings(cfgRes.settings));
      setWebhookBaseUrl(cfgRes.webhookBaseUrl);
      setShipments(shipRes.shipments ?? []);
      setWebhooks(shipRes.webhooks ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load partner telemetry.");
    } finally {
      setLoading(false);
    }
  }, [providerId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const testConnection = async (fromDraft = false) => {
    if (!provider || !draft) return;
    setTesting(true);
    try {
      const target = fromDraft ? draft : providerDraftFromPublic(provider);
      const res = await adminFetchJson<{ ok: boolean; message?: string; pickupLocations?: ShiprocketPickupLocation[] }>(
        "/api/admin/logistics/config",
        {
          method: "POST",
          body: JSON.stringify({
            action: "test_provider",
            provider: {
              id: provider.id,
              adapterType: target.adapterType,
              name: target.name.trim() || provider.name,
              tagline: target.tagline.trim() || undefined,
              enabled: target.enabled,
              mode: target.mode,
              priority: Number(target.priority) || provider.priority,
              credentials: target.credentials,
              webhookSecret: target.webhookSecret
            }
          })
        }
      );
      if (Array.isArray(res.pickupLocations)) {
        setPickupLocations(res.pickupLocations);
      }
      setConnMessage(res.message || `${provider.name} API verified.`);
      toast.push(res.message || `${provider.name} connected.`, "success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Connection failed.";
      setConnMessage(msg);
      toast.push(msg, "error");
    } finally {
      setTesting(false);
    }
  };

  const saveProviderSettings = async () => {
    if (!provider || !draft) return;
    setSaving(true);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({
          action: "save_provider",
          provider: {
            id: provider.id,
            adapterType: draft.adapterType,
            name: draft.name.trim() || undefined,
            tagline: draft.tagline.trim() || undefined,
            enabled: draft.enabled,
            mode: draft.mode,
            priority: Number(draft.priority) || 1,
            credentials: draft.credentials,
            webhookSecret: draft.webhookSecret
          }
        })
      });
      toast.push(`${draft.name.trim() || provider.name} settings saved.`, "success");
      await loadData();
      setDrawerOpen(false);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  };

  const deleteCustomProvider = async () => {
    if (!provider || !provider.isCustom) return;
    setDeleting(true);
    try {
      await adminFetchJson("/api/admin/logistics/config", {
        method: "POST",
        body: JSON.stringify({ action: "delete_provider", provider: { id: provider.id } })
      });
      toast.push(`${provider.name} removed.`, "success");
      router.push("/admin/logistics?tab=settings");
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not delete provider.", "error");
      setDeleting(false);
    }
  };

  const checkProviderRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provider) return;
    setRateLoading(true);
    setRateError(null);
    try {
      const res = await adminFetchJson<{
        pincodeInfo?: { city?: string | null; state?: string | null } | null;
        quotes: ServiceabilityQuote[];
        errors: { error: string }[];
      }>("/api/admin/logistics/rates", {
        method: "POST",
        body: JSON.stringify({
          deliveryPincode: ratePin.trim(),
          isCod: rateIsCod,
          parcel: {
            weightGrams: Math.max(500, Math.round((Number(rateWeightKg) || 4) * 1000)),
            lengthCm: settings.defaultLengthCm,
            breadthCm: settings.defaultBreadthCm,
            heightCm: settings.defaultHeightCm
          },
          providerIds: [provider.id]
        })
      });
      setRateQuotes(res.quotes ?? []);
      setRatePinCity(
        res.pincodeInfo?.city ? `${res.pincodeInfo.city}${res.pincodeInfo.state ? `, ${res.pincodeInfo.state}` : ""}` : null
      );
      if (res.errors?.[0]?.error && (res.quotes ?? []).length === 0) {
        setRateError(res.errors[0].error);
      }
    } catch (err) {
      setRateError(err instanceof Error ? err.message : "Rate lookup failed.");
    } finally {
      setRateLoading(false);
    }
  };

  const syncShipmentTracking = async (shipmentId: string) => {
    setSyncingId(shipmentId);
    try {
      await adminFetchJson("/api/admin/logistics/track", {
        method: "POST",
        body: JSON.stringify({ shipmentId })
      });
      toast.push("Tracking refreshed.", "success");
      await loadData();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Tracking sync failed.", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const downloadShipmentDoc = async (shipmentId: string, docType: ShipmentDocType) => {
    setDownloadingDoc(`${shipmentId}:${docType}`);
    try {
      const res = await openShipmentDocumentAsAdmin(shipmentId, docType);
      if (res.kind === "pdf" && res.filename) {
        toast.push(`Downloaded ${res.filename}`, "success");
      } else if (res.kind === "store_invoice") {
        toast.push("Opened Plusmark GST invoice (sandbox shipment).", "info");
      }
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not download document.", "error");
    } finally {
      setDownloadingDoc(null);
    }
  };

  const analytics = useMemo(() => {
    const total = shipments.length;
    let delivered = 0;
    let inTransit = 0;
    let outForDelivery = 0;
    let pendingOrDispatched = 0;
    let failedOrReturned = 0;
    let sandboxCount = 0;
    let liveCount = 0;
    let freightTotal = 0;
    let freightSamples = 0;
    let transitDaysSum = 0;
    let transitDaysCount = 0;

    const trendMap = new Map<string, { label: string; orders: number; revenueInr: number }>();

    for (const s of shipments) {
      if (isSandboxShipmentRow(s)) sandboxCount += 1;
      else liveCount += 1;

      const st = s.status;
      if (st === "delivered") delivered += 1;
      else if (st === "in_transit") inTransit += 1;
      else if (st === "out_for_delivery") outForDelivery += 1;
      else if (st === "failed" || st === "returned") failedOrReturned += 1;
      else pendingOrDispatched += 1;

      const cost = Number(s.shipping_cost_inr ?? 0);
      if (Number.isFinite(cost) && cost > 0) {
        freightTotal += cost;
        freightSamples += 1;
      }

      if (s.created_at && (s.delivered_at || s.eta_to)) {
        const startMs = Date.parse(s.created_at);
        const endMs = Date.parse(String(s.delivered_at || s.eta_to));
        if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
          const days = Math.max(1, Math.round((endMs - startMs) / 86_400_000));
          if (days <= 45) {
            transitDaysSum += days;
            transitDaysCount += 1;
          }
        }
      }

      const dt = new Date(s.created_at);
      if (!Number.isNaN(dt.getTime())) {
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        const label = dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
        const cur = trendMap.get(key) ?? { label, orders: 0, revenueInr: 0 };
        cur.orders += 1;
        cur.revenueInr += cost;
        trendMap.set(key, cur);
      }
    }

    const active = inTransit + outForDelivery + pendingOrDispatched;
    const deliveryRate = total > 0 ? Math.round((delivered / total) * 100) : 0;
    const rtoRate = total > 0 ? Math.round((failedOrReturned / total) * 100) : 0;
    const avgCost = freightSamples > 0 ? Math.round(freightTotal / freightSamples) : 0;
    const avgDays = transitDaysCount > 0 ? (transitDaysSum / transitDaysCount).toFixed(1) : "—";

    const trend: TrendPoint[] = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([, val]) => ({ label: val.label, orders: val.orders, revenueInr: Math.round(val.revenueInr) }));

    return {
      total,
      active,
      delivered,
      inTransit,
      outForDelivery,
      pendingOrDispatched,
      failedOrReturned,
      sandboxCount,
      liveCount,
      deliveryRate,
      rtoRate,
      freightTotal,
      avgCost,
      avgDays,
      trend
    };
  }, [shipments]);

  const filteredShipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments.filter((s) => {
      if (filter === "active" && !["pending", "dispatched", "in_transit", "out_for_delivery"].includes(s.status)) return false;
      if (filter === "delivered" && s.status !== "delivered") return false;
      if (filter === "failed_rto" && !["failed", "returned"].includes(s.status)) return false;
      if (filter === "sandbox" && !isSandboxShipmentRow(s)) return false;
      if (filter === "live" && isSandboxShipmentRow(s)) return false;
      if (!q) return true;
      const hay = `${s.orders?.order_number ?? ""} ${s.tracking_number ?? ""} ${s.carrier_name ?? ""} ${s.orders?.shipping_address?.city ?? ""} ${s.orders?.shipping_address?.pincode ?? ""}`;
      return hay.toLowerCase().includes(q);
    });
  }, [shipments, filter, search]);

  if (loading && !provider) return <Loading what="Loading carrier state & analytics..." />;
  if (error || !provider || !draft) {
    return (
      <div className="space-y-4">
        <ErrorLine message={error || "Provider not found."} onRetry={() => void loadData()} />
        <Link href="/admin/logistics?tab=settings" className="inline-flex items-center gap-1.5 text-body-sm text-ink underline">
          <ArrowLeft className="size-4" aria-hidden />
          Back to Couriers &amp; Settings
        </Link>
      </div>
    );
  }

  const realBooking = isRealBookingActive(provider.mode, provider.credentials);
  const webhookHealthy = webhooks.filter((w) => !w.error).length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={provider.name}
        lede={provider.tagline}
        crumbs={[
          { label: "Admin", href: "/admin" },
          { label: "Shipping", href: "/admin/logistics" },
          { label: "Couriers & Settings", href: "/admin/logistics?tab=settings" },
          { label: provider.name }
        ]}
        actions={
          <>
            <Link
              href="/admin/logistics?tab=settings"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-body-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              All Couriers
            </Link>
            <Button
              type="button"
              variant="secondary"
              loading={testing}
              disabled={testing}
              onClick={() => void testConnection(false)}
              className="rounded-full"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Test Connection
            </Button>
            <Button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-full px-4"
            >
              <Settings className="size-4" aria-hidden />
              Settings
            </Button>
          </>
        }
      />

      {/* Provider Identity & Live State Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface p-4 shadow-[0_2px_8px_rgba(12,74,110,0.04)] sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <LogisticsProviderLogo providerId={provider.id} adapterType={provider.adapterType} name={provider.name} size="lg" />
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone={provider.enabled ? "green" : "grey"}>{provider.enabled ? "Enabled" : "Disabled"}</Pill>
            <Pill tone={realBooking ? "amber" : "blue"}>
              {realBooking ? "LIVE Real Orders" : "SANDBOX Safe"}
            </Pill>
            <Pill tone="grey">Priority #{provider.priority}</Pill>
            <Pill tone={provider.liveReady ? "green" : "amber"}>
              {provider.liveReady ? "Credentials Configured" : "Keys Incomplete"}
            </Pill>
          </div>
        </div>

        <div
          className={
            realBooking
              ? "inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-caption text-amber-950"
              : "inline-flex items-center gap-2 rounded-xl bg-emerald-50/75 px-3 py-2 text-caption text-emerald-950"
          }
        >
          {realBooking ? <ShieldAlert className="size-4 shrink-0" aria-hidden /> : <ShieldCheck className="size-4 shrink-0" aria-hidden />}
          <span>
            {realBooking
              ? "Dispatch creates real AWB orders in partner account"
              : "Dispatch stays simulated (0 real orders); pincodes/rates stay live"}
          </span>
        </div>
      </div>

      {connMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-body-sm text-emerald-950">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-700" aria-hidden />
            {connMessage}
          </span>
          <button type="button" onClick={() => setConnMessage(null)} className="text-caption underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Key Performance Stats */}
      <StatStrip
        caption={`${provider.name} Dispatch & Delivery Telemetry`}
        items={[
          {
            label: "Total Shipments",
            value: String(analytics.total),
            note: `${analytics.liveCount} live · ${analytics.sandboxCount} sandbox`
          },
          {
            label: "Active In-Flight",
            value: String(analytics.active),
            note: `${analytics.inTransit} transit · ${analytics.outForDelivery} OFD`
          },
          {
            label: "Delivered",
            value: String(analytics.delivered),
            note: analytics.total > 0 ? `${analytics.deliveryRate}% delivery rate` : "No deliveries yet"
          },
          {
            label: "Failed / RTO",
            value: String(analytics.failedOrReturned),
            note: analytics.total > 0 ? `${analytics.rtoRate}% exception rate` : "Clean record"
          },
          {
            label: "Freight Spend",
            value: analytics.freightTotal > 0 ? inr(analytics.freightTotal) : "—",
            note: analytics.avgCost > 0 ? `Avg ${inr(analytics.avgCost)} / parcel` : "Awaiting cost logs"
          },
          {
            label: "Avg Transit",
            value: analytics.avgDays === "—" ? "—" : `${analytics.avgDays}d`,
            note: `${webhooks.length} webhook scans`
          }
        ]}
      />

      <PaperCutDivider variant="receipt" label="Analytics & Trends" />

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Dispatch Activity & Freight Spend"
          subtitle="Daily parcels routed and freight recorded for this carrier"
          kpis={[
            { label: "Live", value: String(analytics.liveCount), tone: "good" },
            { label: "Sandbox", value: String(analytics.sandboxCount) }
          ]}
          action={
            <div className="inline-flex rounded-full bg-subtle p-0.5 text-caption">
              {(
                [
                  ["orders", "Shipments"],
                  ["revenue", "Freight"]
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMetric(m)}
                  className={
                    chartMetric === m
                      ? "rounded-full bg-surface px-2.5 py-1 font-medium text-ink shadow-2xs"
                      : "rounded-full px-2.5 py-1 text-muted hover:text-ink"
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>
          }
        >
          <AreaTrendChart
            data={analytics.trend}
            mode={chartMetric}
            emptyLabel={`No ${provider.name} shipments recorded yet.`}
          />
        </ChartCard>

        <ChartCard
          title="Shipment Lifecycle Distribution"
          subtitle="Current breakdown across every parcel handled by this partner"
          kpis={[
            { label: "Webhook OK", value: `${webhookHealthy}/${webhooks.length}` }
          ]}
        >
          <DonutChart
            centerTitle="Parcels"
            centerValue={String(analytics.total)}
            emptyLabel="Dispatch orders with this partner to populate status mix."
            slices={[
              { id: "delivered", label: "Delivered", value: analytics.delivered, color: CHART_PALETTE[4] },
              { id: "in_transit", label: "In Transit", value: analytics.inTransit, color: CHART_PALETTE[1] },
              { id: "ofd", label: "Out for Delivery", value: analytics.outForDelivery, color: CHART_PALETTE[0] },
              { id: "pending", label: "Manifested / Pickup", value: analytics.pendingOrDispatched, color: CHART_PALETTE[3] },
              { id: "failed", label: "Failed / RTO", value: analytics.failedOrReturned, color: "#dc2626" }
            ]}
          />
        </ChartCard>
      </div>

      {/* State Diagnostics + Scoped Rate Tester */}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.35fr]">
        <Section
          title="Partner Configuration & Warehouses"
          aside={
            <button type="button" onClick={() => setDrawerOpen(true)} className="text-caption font-medium text-ink underline">
              Edit in Settings
            </button>
          }
        >
          <MetricsTable
            title="Active State"
            rows={[
              { label: "Adapter Engine", value: provider.adapterType },
              { label: "Mode", value: realBooking ? "Live Production Orders" : provider.mode === "sandbox" ? "Sandbox (Safe Bookings)" : "Live" },
              { label: "Origin PIN", value: settings.pincode },
              { label: "Pickup Nickname", value: provider.credentials.pickupLocation || settings.pickupName || "Auto-match" },
              { label: "Account / Email", value: provider.credentials.email || provider.credentials.clientName || provider.credentials.businessId || "—" },
              { label: "Last Updated", value: provider.updatedAt ? when(provider.updatedAt) : "Default config" }
            ]}
          />

          {pickupLocations.length > 0 && (
            <div className="mt-4 rounded-xl bg-subtle/50 p-3">
              <p className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
                <Warehouse className="size-3.5 text-muted" aria-hidden />
                Verified Pickup Warehouses ({pickupLocations.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {pickupLocations.map((loc) => (
                  <Pill key={`${loc.pickupLocation}-${loc.pinCode}`} tone="green">
                    {loc.pickupLocation} · {loc.pinCode} ({loc.city})
                  </Pill>
                ))}
              </div>
            </div>
          )}
        </Section>

        <Section
          title={`Quick ${provider.name} Serviceability & Rate Check`}
          aside={<span className="text-caption text-muted">Read-only · ₹0 cost</span>}
        >
          <form onSubmit={checkProviderRates} className="grid gap-3 sm:grid-cols-[1fr_7.5rem_auto]">
            <Input
              label="Destination PIN Code"
              value={ratePin}
              onChange={(e) => setRatePin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="400001"
              maxLength={6}
            />
            <Input
              label="Weight (kg)"
              type="number"
              step="0.5"
              min="0.5"
              value={rateWeightKg}
              onChange={(e) => setRateWeightKg(e.target.value)}
            />
            <div className="flex items-end gap-2">
              <Button type="submit" size="sm" loading={rateLoading} className="h-10 rounded-xl px-4">
                <Calculator className="size-3.5" aria-hidden />
                Check Rates
              </Button>
            </div>
          </form>

          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-caption text-muted">
            <label className="inline-flex items-center gap-1.5 text-ink">
              <input
                type="checkbox"
                checked={rateIsCod}
                onChange={(e) => setRateIsCod(e.target.checked)}
                className="size-3.5 accent-[rgb(var(--c-primary))]"
              />
              Check COD rates
            </label>
            {ratePinCity && <Pill tone="green">{ratePinCity}</Pill>}
            {rateError && <span className="text-danger">{rateError}</span>}
          </div>

          {rateQuotes.length > 0 && (
            <div className="mt-3">
              <SimpleTable
                head={["Courier Service", "Type", "COD", "Rating", "ETD", "Rate"]}
                rows={rateQuotes.map((q) => [
                  <span key="c" className="font-medium text-ink">
                    {q.courierName}
                    {q.recommended && (
                      <span className="ml-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[0.65rem] font-semibold text-emerald-900">
                        Recommended
                      </span>
                    )}
                  </span>,
                  q.serviceName,
                  <Pill key="cod" tone={q.codAvailable ? "green" : "grey"}>{q.codAvailable ? "Yes" : "Prepaid"}</Pill>,
                  q.rating ? `${q.rating}★` : "—",
                  q.estimatedDays ? `${q.estimatedDays}d` : q.etd || "—",
                  <span key="r" className="tabular font-semibold text-ink">{inr(q.rateInr)}</span>
                ])}
              />
            </div>
          )}
        </Section>
      </div>

      {/* Shipments Handled by This Partner */}
      <Section
        title={`${provider.name} Shipments (${filteredShipments.length})`}
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Order #, AWB, PIN..."
                className="h-8 w-44 rounded-full border border-line bg-page pl-8 pr-3 text-caption text-ink placeholder:text-muted focus:border-ink focus:outline-none"
              />
            </div>
            {(
              [
                ["all", "All"],
                ["active", "Active"],
                ["delivered", "Delivered"],
                ["failed_rto", "Failed / RTO"],
                ["sandbox", "Sandbox"],
                ["live", "Live"]
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={
                  filter === k
                    ? "h-8 rounded-full bg-ink px-3 text-caption font-medium text-surface"
                    : "h-8 rounded-full bg-subtle px-3 text-caption text-muted hover:text-ink"
                }
              >
                {lbl}
              </button>
            ))}
          </div>
        }
      >
        <SimpleTable
          head={["Order", "Customer & PIN", "Courier / Mode", "AWB", "Cost", "Status", "Created", "Action"]}
          empty={`No ${provider.name} shipments match this filter yet.`}
          rows={filteredShipments.slice(0, 60).map((s) => {
            const ord = s.orders;
            const addr = ord?.shipping_address;
            const recName = addr?.recipient_name || addr?.recipientName || "—";
            const sandbox = isSandboxShipmentRow(s);
            return [
              ord ? (
                <Link key="o" href={`/admin/orders/${ord.id}`} className="font-semibold text-ink underline decoration-line underline-offset-4">
                  #{ord.order_number}
                </Link>
              ) : (
                "—"
              ),
              <div key="c" className="text-caption">
                <p className="font-medium text-ink">{recName}</p>
                <p className="text-muted">
                  {[addr?.city, addr?.pincode].filter(Boolean).join(" · ") || "—"}
                </p>
              </div>,
              <div key="m" className="flex flex-wrap items-center gap-1.5">
                <span className="text-caption text-ink">{s.carrier_name || provider.name}</span>
                <Pill tone={sandbox ? "grey" : "blue"}>{sandbox ? "Sandbox" : "Live"}</Pill>
              </div>,
              s.tracking_number ? (
                s.tracking_url ? (
                  <a
                    key="a"
                    href={s.tracking_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-caption text-ink underline"
                  >
                    {s.tracking_number}
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                ) : (
                  <span key="a" className="font-mono text-caption text-ink">{s.tracking_number}</span>
                )
              ) : (
                "—"
              ),
              s.shipping_cost_inr ? inr(Number(s.shipping_cost_inr)) : "—",
              <Pill key="st" tone={statusTone(s.status)}>{s.status.replace(/_/g, " ")}</Pill>,
              when(s.created_at),
              <div key="act" className="flex flex-wrap items-center gap-1">
                {s.tracking_number && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={syncingId === s.id}
                    onClick={() => void syncShipmentTracking(s.id)}
                    className="h-7 rounded-full px-2.5 text-[0.7rem]"
                  >
                    Sync
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  loading={downloadingDoc === `${s.id}:label`}
                  disabled={Boolean(downloadingDoc)}
                  onClick={() => void downloadShipmentDoc(s.id, "label")}
                  className="h-7 rounded-full px-2.5 text-[0.7rem]"
                >
                  <Printer className="size-3" aria-hidden />
                  Label
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={downloadingDoc === `${s.id}:invoice`}
                  disabled={Boolean(downloadingDoc)}
                  onClick={() => void downloadShipmentDoc(s.id, "invoice")}
                  className="h-7 rounded-full px-2.5 text-[0.7rem]"
                >
                  <FileText className="size-3" aria-hidden />
                  Invoice
                </Button>
              </div>
            ];
          })}
        />
      </Section>

      {/* Inbound Webhooks for This Provider */}
      <Section
        title={`Recent Webhook Events (${webhooks.length})`}
        aside={
          <span className="inline-flex items-center gap-1.5 text-caption text-muted">
            <Activity className="size-3.5" aria-hidden />
            Live callbacks
          </span>
        }
      >
        <SimpleTable
          head={["Received", "Event", "AWB", "Result"]}
          empty={`No webhook scans received from ${provider.name} yet.`}
          rows={webhooks.slice(0, 25).map((w) => [
            when(w.received_at),
            w.event_type,
            <span key="awb" className="font-mono text-caption">{w.tracking_number || "—"}</span>,
            w.error ? <Pill key="err" tone="red">{w.error}</Pill> : <Pill key="ok" tone={w.processed ? "green" : "amber"}>{w.processed ? "Processed" : "Pending"}</Pill>
          ])}
        />
      </Section>

      {/* Upper-Corner Settings Button Opens Right-Side Drawer */}
      <LogisticsProviderSettingsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        provider={provider}
        draft={draft}
        onChangeDraft={(updater) => setDraft((cur) => (cur ? updater(cur) : cur))}
        webhookBaseUrl={webhookBaseUrl}
        pickupLocations={pickupLocations}
        saving={saving}
        testing={testing}
        deleting={deleting}
        onSave={saveProviderSettings}
        onTest={() => testConnection(true)}
        onDelete={provider.isCustom ? deleteCustomProvider : undefined}
      />
    </div>
  );
}
