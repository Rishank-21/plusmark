"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { AdminTeamSection } from "@/components/admin/AdminTeamSection";
import { FulfilmentAutomationFields } from "@/components/admin/FulfilmentAutomationFields";
import { Check, ErrorLine, Input, Loading, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { db, revalidateStorefront, rpc, when, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { LOGISTICS_SETTINGS_KEY, normalizeLogisticsSettings, type LogisticsSettings } from "@/lib/logistics/types";
import {
  describeShippingMode,
  isSameShippingConfig,
  normalizeShippingConfig,
  syncPoliciesForShipping
} from "@/lib/shipping-sync";
import { STOREFRONT_POLICIES_KEY } from "@/lib/storefront-policies";
import {
  CANCELLATION_STAGE_OPTIONS,
  PREPAID_CANCEL_POLICY_KEY,
  STOREFRONT_CHECKOUT_GST_KEY,
  computePrepaidCancellationQuote,
  normalizeCheckoutGstConfig,
  normalizePrepaidCancellationPolicy,
  type CancellationChargeStage,
  type PrepaidCancellationPolicy
} from "@/lib/storefront-flags";
import { useToast } from "@/state/toast";

const RETURN_WINDOW_DAY_PRESETS: [string, number][] = [
  ["Replacements off (0d)", 0],
  ["7 days", 7],
  ["14 days", 14],
  ["30 days", 30]
];

type SettingsTab = "general" | "cancel" | "fulfilment" | "shipping" | "team";

const SETTINGS_TABS: [SettingsTab, string][] = [
  ["general", "Store & Billing"],
  ["cancel", "Cancel & Refunds"],
  ["fulfilment", "Dispatch & Alerts"],
  ["shipping", "Delivery Charges"],
  ["team", "Emails & Team"]
];

export default function AdminSettingsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<SettingsTab>("general");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw === "general" || raw === "cancel" || raw === "fulfilment" || raw === "shipping" || raw === "team") {
      setTab(raw);
    }
  }, []);

  const switchTab = (next: SettingsTab) => {
    setTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url.toString());
    }
  };
  const q = useAdminQuery(async () => {
    const [s, z, m, contentRes] = await Promise.all([
      db().from("store_settings").select("*").single(),
      db().from("shipping_zones").select("*").order("state"),
      db().from("email_outbox").select("id,to_email,template,subject,status,attempts,error,created_at,sent_at").order("created_at", { ascending: false }).limit(40),
      db().from("site_content").select("key,value").in("key", [STOREFRONT_CHECKOUT_GST_KEY, PREPAID_CANCEL_POLICY_KEY, LOGISTICS_SETTINGS_KEY])
    ]);
    if (s.error) throw new Error(s.error.message);
    const contentMap = new Map<string, unknown>();
    for (const row of contentRes.data ?? []) contentMap.set(row.key, row.value);
    return {
      s: s.data as Json,
      zones: (z.data ?? []) as Json[],
      mails: (m.data ?? []) as Json[],
      gstConfig: normalizeCheckoutGstConfig(contentMap.get(STOREFRONT_CHECKOUT_GST_KEY)),
      cancelPolicy: normalizePrepaidCancellationPolicy(contentMap.get(PREPAID_CANCEL_POLICY_KEY)),
      logisticsSettings: normalizeLogisticsSettings(contentMap.get(LOGISTICS_SETTINGS_KEY))
    };
  });
  const [s, setS] = useState<Json | null>(null);
  const [allowCustomerGstin, setAllowCustomerGstin] = useState(true);
  const [cancelPolicy, setCancelPolicy] = useState<PrepaidCancellationPolicy>(() => normalizePrepaidCancellationPolicy(null));
  const [logisticsSettings, setLogisticsSettings] = useState<LogisticsSettings>(() => normalizeLogisticsSettings(null));
  const [zone, setZone] = useState({ state: "", fee_inr: "", eta_min_days: "", eta_max_days: "" });
  const [confirmShippingOpen, setConfirmShippingOpen] = useState(false);
  const [savingShipping, setSavingShipping] = useState(false);

  useEffect(() => {
    if (q.data) {
      setS(q.data.s);
      setAllowCustomerGstin(q.data.gstConfig.allowCustomerGstin);
      setCancelPolicy(q.data.cancelPolicy);
      setLogisticsSettings(q.data.logisticsSettings);
    }
  }, [q.data]);

  const act = async (label: string, work: () => Promise<unknown>) => {
    try { await work(); toast.push(label, "success"); q.reload(); } catch (e) { toast.push((e as Error).message, "error"); }
  };
  const check = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); };
  const f = (k: string, v: unknown) => setS((cur: Json | null) => ({ ...(cur ?? {}), [k]: v }));
  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;
  if (!q.data || !s) return <Loading what="Loading settings" />;
  const n = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));

  const addCancelCharge = () => {
    const id = `chg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    setCancelPolicy((cur) => ({
      ...cur,
      charges: [...cur.charges, { id, label: "", amountInr: 0, stage: "all", enabled: true }]
    }));
  };

  const updateCancelCharge = (id: string, patch: Partial<PrepaidCancellationPolicy["charges"][number]>) => {
    setCancelPolicy((cur) => ({
      ...cur,
      charges: cur.charges.map((c) => (c.id === id ? { ...c, ...patch } : c))
    }));
  };

  const removeCancelCharge = (id: string) => {
    setCancelPolicy((cur) => ({
      ...cur,
      charges: cur.charges.filter((c) => c.id !== id)
    }));
  };

  const savedShippingCfg = normalizeShippingConfig({
    shippingFlatInr: q.data.s.shipping_flat_inr === null ? 0 : Number(q.data.s.shipping_flat_inr ?? 0),
    freeShippingOverInr:
      q.data.s.free_shipping_over_inr === null || q.data.s.free_shipping_over_inr === undefined
        ? null
        : Number(q.data.s.free_shipping_over_inr)
  });
  const draftShippingCfg = normalizeShippingConfig({
    shippingFlatInr: n(s.shipping_flat_inr) ?? 0,
    freeShippingOverInr: n(s.free_shipping_over_inr)
  });
  const shippingChanged = !isSameShippingConfig(savedShippingCfg, draftShippingCfg);
  const savedShippingDesc = describeShippingMode(savedShippingCfg);
  const draftShippingDesc = describeShippingMode(draftShippingCfg);

  const saveStoreAndPolicies = async (syncShippingPolicy = false) => {
    check(
      await db()
        .from("store_settings")
        .update({
          seller_name: s.seller_name,
          seller_gstin: s.seller_gstin || null,
          seller_state: s.seller_state,
          seller_address: s.seller_address || null,
          seller_phone: s.seller_phone || null,
          seller_email: s.seller_email || null,
          price_includes_gst: s.price_includes_gst,
          shipping_flat_inr: draftShippingCfg.shippingFlatInr,
          free_shipping_over_inr: draftShippingCfg.freeShippingOverInr,
          shipping_gst_rate: n(s.shipping_gst_rate) ?? 18,
          cod_enabled: s.cod_enabled,
          cod_fee_inr: n(s.cod_fee_inr) ?? 0,
          return_window_days: n(s.return_window_days) ?? 7,
          unpaid_order_expiry_minutes: n(s.unpaid_order_expiry_minutes) ?? 60,
          low_stock_default: n(s.low_stock_default) ?? 5,
          invoice_prefix: s.invoice_prefix
        })
        .eq("id", true)
    );
    const upserts: { key: string; value: Json; updated_at: string }[] = [
      { key: STOREFRONT_CHECKOUT_GST_KEY, value: { allowCustomerGstin } as unknown as Json, updated_at: new Date().toISOString() },
      { key: PREPAID_CANCEL_POLICY_KEY, value: normalizePrepaidCancellationPolicy(cancelPolicy) as unknown as Json, updated_at: new Date().toISOString() },
      { key: LOGISTICS_SETTINGS_KEY, value: normalizeLogisticsSettings(logisticsSettings) as unknown as Json, updated_at: new Date().toISOString() }
    ];
    if (syncShippingPolicy) {
      const { data: polRow } = await db()
        .from("site_content")
        .select("value")
        .eq("key", STOREFRONT_POLICIES_KEY)
        .maybeSingle();
      const synced = syncPoliciesForShipping(polRow?.value, draftShippingCfg);
      upserts.push({
        key: STOREFRONT_POLICIES_KEY,
        value: synced as unknown as Json,
        updated_at: new Date().toISOString()
      });
    }
    check(await db().from("site_content").upsert(upserts, { onConflict: "key" }));
    void revalidateStorefront("all");
  };

  const handleGeneralSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (shippingChanged) {
      setConfirmShippingOpen(true);
      return;
    }
    void act("Store settings saved", () => saveStoreAndPolicies(false));
  };

  const confirmShippingSyncSave = async () => {
    setSavingShipping(true);
    try {
      await saveStoreAndPolicies(true);
      setConfirmShippingOpen(false);
      toast.push(
        `Shipping updated to ${draftShippingDesc.badgeLabel}. Ticker & Shipping Policy synced!`,
        "success"
      );
      q.reload();
    } catch (err) {
      toast.push((err as Error).message || "Could not update shipping settings.", "error");
    } finally {
      setSavingShipping(false);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Settings"
        lede="Manage billing details, cancellation windows, courier automation, and team access."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Settings" }]}
        actions={
          <ButtonLink href="/admin/theme" size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle">
            Storefront theme
          </ButtonLink>
        }
      />

      <div className="mb-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            { title: "Payments & Keys", desc: "Swap Razorpay keys (TOTP), refunds", href: "/admin/payments?tab=keys" },
            { title: "Delivery & Shiprocket", desc: "Credentials, Auto / Pick / Send modes", href: "/admin/logistics" },
            { title: "Website Design & SEO", desc: "Hero banners, menus, theme, Merchant feed", href: "/admin/hero" },
            { title: "Website Products", desc: "Products, Excel rates, categories, stock", href: "/admin/products" }
          ] as const
        ).map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="rounded-2xl border border-line/75 bg-surface px-4 py-3 transition-colors hover:bg-subtle/60"
          >
            <span className="block text-body-sm font-semibold text-ink">{card.title}</span>
            <span className="mt-0.5 block text-caption text-muted">{card.desc}</span>
          </Link>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap gap-1.5 rounded-full bg-surface p-1.5 ring-1 ring-line/80 w-fit" role="tablist">
        {SETTINGS_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => switchTab(id)}
            className={classNames(
              "h-9 rounded-full px-4 text-caption font-medium transition-colors",
              tab === id ? "bg-ink text-surface" : "text-ink-soft hover:bg-subtle hover:text-ink"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "general" && (
        <Section
          title="Store details, GST & checkout defaults"
          aside={<Pill tone={savedShippingDesc.mode === "free" ? "ok" : "warn"}>{savedShippingDesc.badgeLabel}</Pill>}
        >
          <form
            className="grid gap-4 sm:grid-cols-3"
            onSubmit={handleGeneralSubmit}
          >
            <Input label="Business name" value={s.seller_name ?? ""} onChange={(e) => f("seller_name", e.target.value)} />
            <Input label="GSTIN" value={s.seller_gstin ?? ""} onChange={(e) => f("seller_gstin", e.target.value)} />
            <Input label="Seller state" value={s.seller_state ?? ""} onChange={(e) => f("seller_state", e.target.value)} />
            <Input label="Address on invoices" value={s.seller_address ?? ""} onChange={(e) => f("seller_address", e.target.value)} className="sm:col-span-3" />
            <Input label="Phone" value={s.seller_phone ?? ""} onChange={(e) => f("seller_phone", e.target.value)} />
            <Input label="Order alert email" type="email" value={s.seller_email ?? ""} onChange={(e) => f("seller_email", e.target.value)} />
            <Input label="Invoice prefix" value={s.invoice_prefix ?? ""} onChange={(e) => f("invoice_prefix", e.target.value)} />

            <Input label="Flat delivery ₹" type="number" min="0" value={s.shipping_flat_inr ?? ""} onChange={(e) => f("shipping_flat_inr", e.target.value)} hint="0 = Free delivery everywhere" />
            <Input label="Free delivery above ₹" type="number" min="0" value={s.free_shipping_over_inr ?? ""} onChange={(e) => f("free_shipping_over_inr", e.target.value)} hint="0 = Free on all orders (blank = flat/state rate)" />
            <Input label="Delivery GST %" type="number" value={s.shipping_gst_rate ?? ""} onChange={(e) => f("shipping_gst_rate", e.target.value)} />

            <Input label="COD fee ₹" type="number" value={s.cod_fee_inr ?? ""} onChange={(e) => f("cod_fee_inr", e.target.value)} />
            <Input label="Return window (days)" type="number" value={s.return_window_days ?? ""} onChange={(e) => f("return_window_days", e.target.value)} />
            <Input label="Low stock alert at" type="number" value={s.low_stock_default ?? ""} onChange={(e) => f("low_stock_default", e.target.value)} />
            <Input label="Unpaid expiry (min)" type="number" value={s.unpaid_order_expiry_minutes ?? ""} onChange={(e) => f("unpaid_order_expiry_minutes", e.target.value)} />

            <div className="sm:col-span-3 flex flex-col gap-3 rounded-2xl bg-subtle/40 p-4">
              <Check label="Enable Cash on Delivery (COD)" checked={Boolean(s.cod_enabled)} onChange={(v) => f("cod_enabled", v)} />
              <Check label="Catalog & Excel SKU prices include GST" checked={Boolean(s.price_includes_gst)} onChange={(v) => f("price_includes_gst", v)} />
              <Check
                label="Allow business buyers to enter GSTIN at checkout (B2B Invoice)"
                checked={allowCustomerGstin}
                onChange={setAllowCustomerGstin}
              />
            </div>

            <div className="sm:col-span-3">
              <Button type="submit" className="rounded-full px-6">Save store settings</Button>
            </div>
          </form>
        </Section>
      )}

      {tab === "cancel" && (
        <Section title="Cancellation, Charges & Auto-Refund">
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              void act("Cancellation & refund rules saved", saveStoreAndPolicies);
            }}
          >
            <div className="grid gap-3 rounded-2xl bg-subtle/40 p-4 sm:grid-cols-3 sm:p-5">
              <div className="flex flex-col gap-2 rounded-xl bg-surface p-3.5 ring-1 ring-line/60">
                <Check
                  label="Auto-refund via Razorpay on cancel"
                  checked={cancelPolicy.autoRefundOnCancel}
                  onChange={(v) => setCancelPolicy((cur) => ({ ...cur, autoRefundOnCancel: v }))}
                />
                <p className="text-caption text-muted">
                  {cancelPolicy.autoRefundOnCancel
                    ? "ON — Refunds trigger automatically through Razorpay when a paid order is cancelled."
                    : "OFF (Manual) — Refund stays in pending queue until Admin clicks Process Refund."}
                </p>
              </div>

              <div className="flex flex-col gap-2 rounded-xl bg-surface p-3.5 ring-1 ring-line/60">
                <Check
                  label="Allow customers to cancel orders online"
                  checked={cancelPolicy.customerCancelEnabled}
                  onChange={(v) => setCancelPolicy((cur) => ({ ...cur, customerCancelEnabled: v }))}
                />
                <p className="text-caption text-muted">
                  {cancelPolicy.customerCancelEnabled
                    ? "ON — Shoppers can cancel directly from their order page."
                    : "OFF — Only Admin can cancel orders."}
                </p>
              </div>

              <div className="flex flex-col gap-2 rounded-xl bg-surface p-3.5 ring-1 ring-line/60">
                <Check
                  label="Allow cancel after Packed / Dispatched (RTO)"
                  checked={cancelPolicy.allowCancelAfterDispatch}
                  onChange={(v) => setCancelPolicy((cur) => ({ ...cur, allowCancelAfterDispatch: v }))}
                />
                <p className="text-caption text-muted">
                  {cancelPolicy.allowCancelAfterDispatch
                    ? "ON — Cancelling on the way sends courier RTO signal."
                    : "OFF — Blocked once order is packed or dispatched."}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl bg-subtle/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-body-sm font-bold text-ink">Cancellation Charges (Admin-Decided)</h3>
                  <p className="text-caption text-muted">
                    Add 0, 1, or multiple charges. Matching charges are deducted automatically on cancel; no matching charge = 100% full refund.
                  </p>
                </div>
                <Button type="button" size="sm" variant="secondary" className="rounded-full" onClick={addCancelCharge}>
                  <Plus className="size-3.5" aria-hidden />
                  Add charge
                </Button>
              </div>

              {cancelPolicy.charges.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-surface px-4 py-5 text-center text-caption text-muted">
                  No cancellation charges configured — every cancelled paid order receives a <strong>100% full refund</strong>.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {cancelPolicy.charges.map((rule) => (
                    <div
                      key={rule.id}
                      className="grid items-end gap-2.5 rounded-xl bg-surface p-3 ring-1 ring-line/65 sm:grid-cols-[auto_minmax(0,1.4fr)_8.5rem_minmax(0,1.2fr)_auto]"
                    >
                      <div className="pb-2">
                        <Check
                          label=""
                          checked={rule.enabled}
                          onChange={(checked) => updateCancelCharge(rule.id, { enabled: checked })}
                        />
                      </div>
                      <Input
                        label="Charge label"
                        value={rule.label}
                        placeholder="e.g. Packing Charge / RTO Fee"
                        onChange={(e) => updateCancelCharge(rule.id, { label: e.target.value })}
                      />
                      <Input
                        label="Amount (₹)"
                        type="number"
                        min="0"
                        step="1"
                        value={String(rule.amountInr)}
                        onChange={(e) =>
                          updateCancelCharge(rule.id, { amountInr: Math.max(0, Number(e.target.value) || 0) })
                        }
                      />
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className="text-caption font-medium text-ink">Apply at stage</span>
                        <select
                          value={rule.stage}
                          onChange={(e) =>
                            updateCancelCharge(rule.id, { stage: e.target.value as CancellationChargeStage })
                          }
                          className="h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-body-sm text-ink focus:border-primary focus:outline-none"
                        >
                          {CANCELLATION_STAGE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        aria-label={`Remove ${rule.label || "charge"}`}
                        onClick={() => removeCancelCharge(rule.id)}
                        className="mb-1 inline-flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 rounded-2xl bg-subtle/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-body-sm font-semibold text-ink">Post-delivery return &amp; refund window</span>
                <span className="rounded-full bg-surface px-3 py-1 text-caption font-medium text-ink ring-1 ring-line/80">
                  {Number(s.return_window_days ?? 7) > 0 ? `${Number(s.return_window_days ?? 7)} days post-delivery` : "Returns disabled"}
                </span>
              </div>
              <div className="max-w-sm">
                <Input
                  label="Return & refund eligibility window after delivery (days)"
                  type="number"
                  min="0"
                  max="90"
                  value={String(s.return_window_days ?? 7)}
                  onChange={(e) => f("return_window_days", Math.max(0, Number(e.target.value) || 0))}
                  hint="Prorated refund per returned item once admin marks the return received."
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {RETURN_WINDOW_DAY_PRESETS.map(([lbl, days]) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => f("return_window_days", days)}
                    className={
                      Number(s.return_window_days ?? 7) === days
                        ? "rounded-full bg-ink px-3 py-1 text-caption font-medium text-surface"
                        : "rounded-full bg-surface px-3 py-1 text-caption text-ink-soft ring-1 ring-line/80 hover:text-ink"
                    }
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const samplePaid = 2000;
              const stages: { key: CancellationChargeStage; label: string }[] = [
                { key: "placed", label: "Placed" },
                { key: "confirmed", label: "Confirmed" },
                { key: "processing", label: "Packed / Processing" },
                { key: "dispatched", label: "Dispatched (RTO)" }
              ];
              return (
                <div className="rounded-2xl bg-[var(--pm-paper-soft)]/70 p-4 text-caption ring-1 ring-line/65">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">Live Refund Preview (₹2,000 paid order)</span>
                    <span className="rounded-full bg-surface px-2.5 py-0.5 font-medium text-ink ring-1 ring-line/70">
                      {cancelPolicy.autoRefundOnCancel ? "Auto-refund ON (Razorpay)" : "Manual refund review"}
                    </span>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {stages.map((st) => {
                      const qte = computePrepaidCancellationQuote(cancelPolicy, {
                        paidAmountInr: samplePaid,
                        orderStatus: st.key
                      });
                      return (
                        <div key={st.key} className="rounded-xl bg-surface p-3">
                          <div className="font-medium text-ink">{st.label}</div>
                          <div className="mt-0.5 text-muted">
                            {qte.deductionInr > 0
                              ? `− ₹${qte.deductionInr.toFixed(0)} (${qte.chargeName}) → `
                              : "No charge → "}
                            <strong className="text-ink">₹{qte.refundInr.toFixed(0)}</strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div>
              <Button type="submit" className="rounded-full px-6">Save cancel &amp; refund rules</Button>
            </div>
          </form>
        </Section>
      )}

      {tab === "fulfilment" && (
        <Section
          title="Order Alerts & Auto-3PL Dispatch"
          aside={
            <ButtonLink href="/admin/logistics" size="sm" variant="secondary" className="rounded-full">
              3PL Control Center →
            </ButtonLink>
          }
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void act("Dispatch & alert rules saved", saveStoreAndPolicies);
            }}
          >
            <FulfilmentAutomationFields
              settings={logisticsSettings}
              cancelPolicy={cancelPolicy}
              codEnabled={Boolean(s.cod_enabled)}
              onCodChange={(v) => f("cod_enabled", v)}
              onChange={(patch) => setLogisticsSettings((cur) => ({ ...cur, ...patch }))}
            />
            <div>
              <Button type="submit" className="rounded-full px-6">Save dispatch rules</Button>
            </div>
          </form>
        </Section>
      )}

      {tab === "shipping" && (
        <div className="flex flex-col gap-4">
          <Section
            title="Live delivery mode (synced across Store, Ticker & Policy)"
            aside={<Pill tone={savedShippingDesc.mode === "free" ? "ok" : "warn"}>{savedShippingDesc.badgeLabel}</Pill>}
          >
            <form className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={handleGeneralSubmit}>
              <Input
                label="Flat delivery ₹"
                type="number"
                min="0"
                value={s.shipping_flat_inr ?? ""}
                onChange={(e) => f("shipping_flat_inr", e.target.value)}
                hint="Set 0 for free delivery"
              />
              <Input
                label="Free delivery above ₹"
                type="number"
                min="0"
                value={s.free_shipping_over_inr ?? ""}
                onChange={(e) => f("free_shipping_over_inr", e.target.value)}
                hint="0 = Free on all orders (overrides state rates below)"
              />
              <Button type="submit" className="rounded-full px-5">
                {shippingChanged ? "Review & Update" : "Save"}
              </Button>
            </form>
            <p className="mt-3 text-caption text-muted">
              Header ticker currently displays: <strong className="text-ink">&ldquo;{savedShippingDesc.tickerLabel}&rdquo;</strong>. Changing these values prompts a confirmation before updating checkout, header ticker, and Shipping Policy together.
            </p>
          </Section>

          <Section
            title="Delivery charge by state"
            aside={
              <ButtonLink href="/admin/logistics" size="sm" variant="secondary" className="rounded-full">
                Couriers &amp; Tracking Links →
              </ButtonLink>
            }
          >
            <SimpleTable
              head={["State", "Charge ₹", "ETA (Days)", ""]}
              empty="Standard charge applies everywhere."
              rows={q.data.zones.map((z) => [
                z.state,
                Number(z.fee_inr),
                z.eta_min_days ? `${z.eta_min_days}–${z.eta_max_days ?? z.eta_min_days}` : "—",
                <Button key="d" size="sm" variant="quiet" onClick={() => void act("Removed", async () => check(await db().from("shipping_zones").delete().eq("state", z.state)))}>
                  Remove
                </Button>
              ])}
            />
            <form
              className="mt-4 grid gap-3 rounded-2xl bg-subtle/40 p-4 sm:grid-cols-[1fr_8rem_6rem_6rem_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                void act("Zone saved", async () => {
                  check(await db().from("shipping_zones").upsert({ state: zone.state.trim(), fee_inr: Number(zone.fee_inr), eta_min_days: n(zone.eta_min_days), eta_max_days: n(zone.eta_max_days) }));
                  setZone({ state: "", fee_inr: "", eta_min_days: "", eta_max_days: "" });
                });
              }}
            >
              <Input label="State" value={zone.state} onChange={(e) => setZone({ ...zone, state: e.target.value })} required />
              <Input label="Charge ₹" type="number" min="0" value={zone.fee_inr} onChange={(e) => setZone({ ...zone, fee_inr: e.target.value })} required />
              <Input label="Min days" type="number" value={zone.eta_min_days} onChange={(e) => setZone({ ...zone, eta_min_days: e.target.value })} />
              <Input label="Max days" type="number" value={zone.eta_max_days} onChange={(e) => setZone({ ...zone, eta_max_days: e.target.value })} />
              <div className="flex items-end"><Button type="submit" variant="secondary" className="rounded-full">Add / Save</Button></div>
            </form>
          </Section>
        </div>
      )}

      {tab === "team" && (
        <div className="flex flex-col gap-4">
          <Section title="Email log" aside={<Button size="sm" variant="secondary" className="rounded-full" onClick={q.reload}>Refresh</Button>}>
            <SimpleTable
              head={["When", "To", "Subject", "Status", ""]}
              empty="No emails yet."
              rows={q.data.mails.map((m) => [
                when(m.created_at),
                m.to_email,
                m.subject,
                <div key="s"><Pill tone={statusTone(m.status)}>{m.status}</Pill>{m.error && <div className="max-w-xs text-caption text-danger">{m.error}</div>}</div>,
                ["failed", "skipped"].includes(m.status) ? <Button key="r" size="sm" variant="secondary" className="rounded-full" onClick={() => void act("Queued again", () => rpc("admin_retry_email", { p_id: m.id }))}>Retry</Button> : null
              ])}
            />
          </Section>

          <AdminTeamSection />
        </div>
      )}

      <Modal
        open={confirmShippingOpen}
        onClose={() => {
          if (!savingShipping) setConfirmShippingOpen(false);
        }}
        title="Confirm delivery charge change & sync"
        description="Changing delivery charges automatically updates storefront messaging to prevent Google Merchant Center misrepresentation."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={savingShipping}
              onClick={() => setConfirmShippingOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="md"
              loading={savingShipping}
              onClick={() => void confirmShippingSyncSave()}
            >
              OK, Update &amp; Sync Everywhere
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-body-sm">
          <div className="rounded-xl border border-line bg-subtle/40 p-3.5">
            <p className="text-caption font-semibold text-muted">Before → After</p>
            <p className="mt-1 font-medium text-ink">
              {savedShippingDesc.badgeLabel} → <span className="underline underline-offset-4">{draftShippingDesc.badgeLabel}</span>
            </p>
            <p className="mt-2 text-caption text-muted">
              New Header Ticker: <strong className="text-ink">&ldquo;{draftShippingDesc.tickerLabel}&rdquo;</strong>
            </p>
          </div>
          <ul className="flex flex-col gap-1.5 text-caption text-muted">
            <li>• <strong className="text-ink">Checkout &amp; cart billing</strong> switches immediately.</li>
            <li>• <strong className="text-ink">Header Offer Ticker</strong> updates automatically (removes &ldquo;Free Delivery&rdquo; if paid).</li>
            <li>• <strong className="text-ink">Shipping Policy</strong> (<code>/policies/shipping</code>) fee text &amp; Last Updated timestamp auto-sync.</li>
            <li>• <strong className="text-ink">Google Merchant Feed</strong> (<code>merchant-feed.xml</code> <code>&lt;g:shipping&gt;</code>) uses the new rate on the next storefront rebuild.</li>
            {draftShippingDesc.mode !== "free" && q.data.zones.length > 0 && (
              <li className="text-warning">
                • Note: {q.data.zones.length} state-wise zone rate(s) exist below and will apply on orders under the free-delivery threshold.
              </li>
            )}
          </ul>
        </div>
      </Modal>
    </>
  );
}
