"use client";

import { useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { AdminTeamSection } from "@/components/admin/AdminTeamSection";
import { FulfilmentAutomationFields } from "@/components/admin/FulfilmentAutomationFields";
import { Check, ErrorLine, Input, Loading, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { db, revalidateStorefront, rpc, when, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { LOGISTICS_SETTINGS_KEY, normalizeLogisticsSettings, type LogisticsSettings } from "@/lib/logistics/types";
import {
  PREPAID_CANCEL_POLICY_KEY,
  STOREFRONT_CHECKOUT_GST_KEY,
  computePrepaidCancellationQuote,
  formatWindowDuration,
  normalizeCheckoutGstConfig,
  normalizePrepaidCancellationPolicy,
  type PrepaidCancellationPolicy
} from "@/lib/storefront-flags";
import { useToast } from "@/state/toast";

const RETURN_WINDOW_DAY_PRESETS: [string, number][] = [
  ["Returns off (0d)", 0],
  ["7 days", 7],
  ["14 days", 14],
  ["30 days", 30]
];

const ORDER_CANCEL_WINDOW_PRESETS: [string, number][] = [
  ["No limit (until packed)", 0],
  ["15 mins", 15],
  ["30 mins", 30],
  ["1 hour", 60],
  ["2 hours", 120],
  ["6 hours", 360],
  ["12 hours", 720],
  ["24 hours", 1440],
  ["48 hours", 2880]
];

const WINDOW_PRESETS: [string, number][] = [
  ["No free window", 0],
  ["30 mins", 30],
  ["1 hour", 60],
  ["2 hours", 120],
  ["6 hours", 360],
  ["24 hours", 1440]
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
  const [customFreeWindow, setCustomFreeWindow] = useState(false);
  const [logisticsSettings, setLogisticsSettings] = useState<LogisticsSettings>(() => normalizeLogisticsSettings(null));
  const [zone, setZone] = useState({ state: "", fee_inr: "", eta_min_days: "", eta_max_days: "" });

  useEffect(() => {
    if (q.data) {
      const p = q.data.cancelPolicy;
      setS(q.data.s);
      setAllowCustomerGstin(q.data.gstConfig.allowCustomerGstin);
      setCancelPolicy(p);
      setCustomFreeWindow(
        p.customerCancelEnabled && p.cancelWindowMinutes > 0 && p.freeWindowMinutes !== p.cancelWindowMinutes
      );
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

  const applyCancelWindowMinutes = (mins: number) => {
    const cleanMins = Math.max(0, Math.round(mins) || 0);
    setCancelPolicy((cur) => ({
      ...cur,
      cancelWindowMinutes: cleanMins,
      freeWindowMinutes: cleanMins > 0 && !customFreeWindow ? cleanMins : cur.freeWindowMinutes
    }));
  };

  const saveStoreAndPolicies = async () => {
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
          shipping_flat_inr: n(s.shipping_flat_inr) ?? 0,
          free_shipping_over_inr: n(s.free_shipping_over_inr),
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
    check(
      await db()
        .from("site_content")
        .upsert(
          [
            { key: STOREFRONT_CHECKOUT_GST_KEY, value: { allowCustomerGstin } as unknown as Json, updated_at: new Date().toISOString() },
            { key: PREPAID_CANCEL_POLICY_KEY, value: normalizePrepaidCancellationPolicy(cancelPolicy) as unknown as Json, updated_at: new Date().toISOString() },
            { key: LOGISTICS_SETTINGS_KEY, value: normalizeLogisticsSettings(logisticsSettings) as unknown as Json, updated_at: new Date().toISOString() }
          ],
          { onConflict: "key" }
        )
    );
    void revalidateStorefront("all");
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
        <Section title="Store details, GST & checkout defaults">
          <form
            className="grid gap-4 sm:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              void act("Store settings saved", saveStoreAndPolicies);
            }}
          >
            <Input label="Business name" value={s.seller_name ?? ""} onChange={(e) => f("seller_name", e.target.value)} />
            <Input label="GSTIN" value={s.seller_gstin ?? ""} onChange={(e) => f("seller_gstin", e.target.value)} />
            <Input label="Seller state" value={s.seller_state ?? ""} onChange={(e) => f("seller_state", e.target.value)} />
            <Input label="Address on invoices" value={s.seller_address ?? ""} onChange={(e) => f("seller_address", e.target.value)} className="sm:col-span-3" />
            <Input label="Phone" value={s.seller_phone ?? ""} onChange={(e) => f("seller_phone", e.target.value)} />
            <Input label="Order alert email" type="email" value={s.seller_email ?? ""} onChange={(e) => f("seller_email", e.target.value)} />
            <Input label="Invoice prefix" value={s.invoice_prefix ?? ""} onChange={(e) => f("invoice_prefix", e.target.value)} />

            <Input label="Flat delivery ₹" type="number" value={s.shipping_flat_inr ?? ""} onChange={(e) => f("shipping_flat_inr", e.target.value)} />
            <Input label="Free delivery above ₹" type="number" value={s.free_shipping_over_inr ?? ""} onChange={(e) => f("free_shipping_over_inr", e.target.value)} />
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
        <Section title="Customer cancellation window & prepaid fee policy">
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              void act("Cancellation policy saved", saveStoreAndPolicies);
            }}
          >
            <div className="flex flex-col gap-3 rounded-2xl bg-subtle/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Check
                  label="Allow customers to cancel orders online"
                  checked={cancelPolicy.customerCancelEnabled}
                  onChange={(v) =>
                    setCancelPolicy((cur) => ({
                      ...cur,
                      customerCancelEnabled: v,
                      freeWindowMinutes:
                        v && cur.cancelWindowMinutes > 0 && !customFreeWindow ? cur.cancelWindowMinutes : cur.freeWindowMinutes
                    }))
                  }
                />
                <span className="rounded-full bg-surface px-3 py-1 text-caption font-medium text-ink ring-1 ring-line/80">
                  {!cancelPolicy.customerCancelEnabled
                    ? "Self-cancel off"
                    : cancelPolicy.cancelWindowMinutes > 0
                      ? `Within ${formatWindowDuration(cancelPolicy.cancelWindowMinutes)}`
                      : "Until packed"}
                </span>
              </div>

              {cancelPolicy.customerCancelEnabled && (
                <>
                  <div className="max-w-sm">
                    <Input
                      label="Cancel time limit after order (minutes, 0 = until packed)"
                      type="number"
                      min="0"
                      step="5"
                      value={String(cancelPolicy.cancelWindowMinutes)}
                      onChange={(e) => applyCancelWindowMinutes(Number(e.target.value))}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ORDER_CANCEL_WINDOW_PRESETS.map(([lbl, mins]) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => applyCancelWindowMinutes(mins)}
                        className={
                          cancelPolicy.cancelWindowMinutes === mins
                            ? "rounded-full bg-ink px-3 py-1 text-caption font-medium text-surface"
                            : "rounded-full bg-surface px-3 py-1 text-caption text-ink-soft ring-1 ring-line/80 hover:text-ink"
                        }
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {(() => {
              const hasTopWindowLimit = cancelPolicy.customerCancelEnabled && cancelPolicy.cancelWindowMinutes > 0;
              const showSeparateFreeWindow = !hasTopWindowLimit || customFreeWindow;

              return (
                <div className="flex flex-col gap-3 rounded-2xl bg-subtle/40 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Check
                      label="Charge a fixed fee on prepaid orders cancelled after the free window"
                      checked={cancelPolicy.enabled}
                      onChange={(v) => setCancelPolicy((cur) => ({ ...cur, enabled: v }))}
                    />
                    <span className="rounded-full bg-surface px-3 py-1 text-caption font-medium text-ink ring-1 ring-line/80">
                      {cancelPolicy.enabled && cancelPolicy.chargeInr > 0
                        ? `₹${cancelPolicy.chargeInr} fee after ${formatWindowDuration(cancelPolicy.freeWindowMinutes)}`
                        : "Always 100% refund"}
                    </span>
                  </div>

                  {cancelPolicy.enabled && (
                    <>
                      <div className={classNames("grid gap-3", showSeparateFreeWindow ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
                        <Input
                          label="Charge label (bill & email)"
                          value={cancelPolicy.chargeName}
                          onChange={(e) => setCancelPolicy((cur) => ({ ...cur, chargeName: e.target.value }))}
                          placeholder="Cancellation & Handling Charge"
                        />
                        <Input
                          label="Fee amount (₹)"
                          type="number"
                          min="0"
                          step="1"
                          value={String(cancelPolicy.chargeInr)}
                          onChange={(e) => setCancelPolicy((cur) => ({ ...cur, chargeInr: Math.max(0, Number(e.target.value) || 0) }))}
                        />
                        {showSeparateFreeWindow && (
                          <Input
                            label="Free refund window (minutes)"
                            type="number"
                            min="0"
                            step="5"
                            value={String(cancelPolicy.freeWindowMinutes)}
                            onChange={(e) => setCancelPolicy((cur) => ({ ...cur, freeWindowMinutes: Math.max(0, Number(e.target.value) || 0) }))}
                          />
                        )}
                      </div>

                      {hasTopWindowLimit && (
                        <Check
                          label={
                            customFreeWindow
                              ? `Separate free-refund window active (uncheck to match ${formatWindowDuration(cancelPolicy.cancelWindowMinutes)} above)`
                              : `Uses the same ${formatWindowDuration(cancelPolicy.cancelWindowMinutes)} window above as the free window — check only if you want a different fee-free window`
                          }
                          checked={customFreeWindow}
                          onChange={(checked) => {
                            setCustomFreeWindow(checked);
                            if (!checked) {
                              setCancelPolicy((cur) => ({ ...cur, freeWindowMinutes: cur.cancelWindowMinutes }));
                            }
                          }}
                        />
                      )}

                      {showSeparateFreeWindow && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {WINDOW_PRESETS.map(([lbl, mins]) => (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => setCancelPolicy((cur) => ({ ...cur, freeWindowMinutes: mins }))}
                              className={
                                cancelPolicy.freeWindowMinutes === mins
                                  ? "rounded-full bg-ink px-3 py-1 text-caption font-medium text-surface"
                                  : "rounded-full bg-surface px-3 py-1 text-caption text-ink-soft ring-1 ring-line/80 hover:text-ink"
                              }
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

            <div className="flex flex-col gap-3 rounded-2xl bg-subtle/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Check
                  label="Allow customers to cancel orders even after Packed / Dispatched (triggers RTO)"
                  checked={cancelPolicy.allowCancelAfterDispatch}
                  onChange={(v) => setCancelPolicy((cur) => ({ ...cur, allowCancelAfterDispatch: v }))}
                />
                <span className="rounded-full bg-surface px-3 py-1 text-caption font-medium text-ink ring-1 ring-line/80">
                  {cancelPolicy.allowCancelAfterDispatch ? "Post-dispatch cancel ON (RTO)" : "Blocked once packed"}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Post-dispatch / RTO charge label"
                  value={cancelPolicy.postDispatchChargeName}
                  onChange={(e) => setCancelPolicy((cur) => ({ ...cur, postDispatchChargeName: e.target.value }))}
                  placeholder="RTO & Dispatch Cancellation Charge"
                />
                <Input
                  label="Cancellation charge after dispatch (₹)"
                  type="number"
                  min="0"
                  step="1"
                  value={String(cancelPolicy.postDispatchChargeInr)}
                  onChange={(e) =>
                    setCancelPolicy((cur) => ({ ...cur, postDispatchChargeInr: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  hint="0 = falls back to prepaid cancellation fee above when enabled."
                />
              </div>
              <Check
                label="Apply free cancellation window even after dispatch (leave unchecked to always charge RTO fee after dispatch)"
                checked={cancelPolicy.respectFreeWindowAfterDispatch}
                onChange={(v) => setCancelPolicy((cur) => ({ ...cur, respectFreeWindowAfterDispatch: v }))}
              />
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
              const nowMs = Date.now();
              const insideQuote = computePrepaidCancellationQuote(cancelPolicy, {
                placedAt: new Date(nowMs - 5 * 60_000).toISOString(),
                paidAt: new Date(nowMs - 5 * 60_000).toISOString(),
                nowMs,
                paidAmountInr: samplePaid,
                orderStatus: "ready_to_pack"
              });
              const lateMins = Math.max(15, cancelPolicy.freeWindowMinutes + 30);
              const outsideQuote = computePrepaidCancellationQuote(cancelPolicy, {
                placedAt: new Date(nowMs - lateMins * 60_000).toISOString(),
                paidAt: new Date(nowMs - lateMins * 60_000).toISOString(),
                nowMs,
                paidAmountInr: samplePaid,
                orderStatus: "ready_to_pack"
              });
              const postDispatchQuote = computePrepaidCancellationQuote(cancelPolicy, {
                placedAt: new Date(nowMs - 5 * 60_000).toISOString(),
                paidAt: new Date(nowMs - 5 * 60_000).toISOString(),
                nowMs,
                paidAmountInr: samplePaid,
                orderStatus: "dispatched"
              });
              return (
                <div className="rounded-2xl bg-[var(--pm-paper-soft)]/70 p-4 text-caption ring-1 ring-line/65">
                  <div className="font-semibold text-ink">Live Refund Rule Preview (on a ₹2,000 order)</div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl bg-surface p-3">
                      <div className="font-medium text-ink">Pre-dispatch ({formatWindowDuration(cancelPolicy.freeWindowMinutes)})</div>
                      <div className="mt-0.5 text-muted">
                        Deducted ₹{insideQuote.deductionInr.toFixed(2)} → <strong className="text-ink">₹{insideQuote.refundInr.toFixed(2)}</strong> queued
                      </div>
                    </div>
                    <div className="rounded-xl bg-surface p-3">
                      <div className="font-medium text-ink">Pre-dispatch after window</div>
                      <div className="mt-0.5 text-muted">
                        Deducted ₹{outsideQuote.deductionInr.toFixed(2)} → <strong className="text-ink">₹{outsideQuote.refundInr.toFixed(2)}</strong> queued
                      </div>
                    </div>
                    <div className="rounded-xl bg-surface p-3">
                      <div className="font-medium text-ink">After dispatch (RTO)</div>
                      <div className="mt-0.5 text-muted">
                        Deducted ₹{postDispatchQuote.deductionInr.toFixed(2)} → <strong className="text-ink">₹{postDispatchQuote.refundInr.toFixed(2)}</strong> + RTO signal
                      </div>
                    </div>
                    <div className="rounded-xl bg-surface p-3">
                      <div className="font-medium text-ink">COD Cancel / Returns</div>
                      <div className="mt-0.5 text-muted">
                        COD cancel = <strong className="text-ink">₹0</strong>; Returns open <strong className="text-ink">{Number(s.return_window_days ?? 7)}d</strong> post-delivery
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div>
              <Button type="submit" className="rounded-full px-6">Save cancel &amp; refund policy</Button>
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
    </>
  );
}
