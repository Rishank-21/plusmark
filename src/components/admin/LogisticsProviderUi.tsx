"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ShieldAlert, ShieldCheck, Trash2, X } from "lucide-react";
import { Check as ToggleCheck, Input, Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { classNames } from "@/lib/format";
import {
  getProviderCatalogMeta,
  resolveAdapterType,
  type BuiltinAdapterId,
  type LogisticsProviderId,
  type ProviderMode
} from "@/lib/logistics/types";
import { useFocusTrap } from "@/lib/useFocusTrap";

export interface PublicProviderView {
  id: LogisticsProviderId;
  adapterType: BuiltinAdapterId;
  isCustom: boolean;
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

export interface ProviderDraftState {
  name: string;
  tagline: string;
  adapterType: BuiltinAdapterId;
  isCustom: boolean;
  enabled: boolean;
  mode: ProviderMode;
  priority: string;
  credentials: Record<string, string>;
  webhookSecret: string;
}

export interface ShiprocketPickupLocation {
  id?: number;
  pickupLocation: string;
  pinCode: string;
  city: string;
  state: string;
  address: string;
  phone: string;
  status?: number;
}

export function providerDraftFromPublic(p: PublicProviderView): ProviderDraftState {
  return {
    name: p.name,
    tagline: p.tagline,
    adapterType: p.adapterType,
    isCustom: p.isCustom,
    enabled: p.enabled,
    mode: p.mode,
    priority: String(p.priority),
    credentials: { ...p.credentials },
    webhookSecret: p.maskedWebhookSecret || ""
  };
}

export function isRealBookingActive(mode: ProviderMode, credentials: Record<string, string>): boolean {
  if (mode === "live") return true;
  const allow = String(credentials.allowRealBookingInSandbox ?? "").trim().toLowerCase();
  return allow === "true" || allow === "1" || allow === "yes";
}

/**
 * Brand logo mark / lockup for courier & 3PL partners.
 * Uses crisp self-contained SVGs so admin cards work reliably without external CDN icons.
 */
export function LogisticsProviderLogo({
  providerId,
  adapterType,
  name,
  variant = "lockup",
  size = "md"
}: {
  providerId: string;
  adapterType?: string | null;
  name: string;
  variant?: "icon" | "lockup";
  size?: "sm" | "md" | "lg";
}) {
  const adapter = resolveAdapterType(providerId, adapterType);
  const iconBoxCls =
    size === "lg" ? "h-12 w-12 rounded-2xl" : size === "sm" ? "h-8 w-8 rounded-xl" : "h-10 w-10 rounded-xl";

  const renderMark = () => {
    if (adapter === "shiprocket") {
      return (
        <span
          className={classNames(
            "inline-flex shrink-0 items-center justify-center bg-[#6D28D9] text-white shadow-2xs",
            iconBoxCls
          )}
          aria-hidden
        >
          <svg viewBox="0 0 32 32" className={size === "lg" ? "size-7" : size === "sm" ? "size-4" : "size-5"} fill="none">
            <path
              d="M23.8 8.2c-4.7-.1-9.2 1.8-12.4 5.2l-3.9 1.1-2.5 2.5 4.2 1.7 3.7 3.7 1.7 4.2 2.5-2.5 1.1-3.9c3.4-3.2 5.3-7.7 5.6-12Z"
              fill="currentColor"
            />
            <circle cx="19.2" cy="12.8" r="2.2" fill="#34D399" />
            <path d="M8.5 20.5 6 26l5.5-2.5-3-3Z" fill="#A7F3D0" />
          </svg>
        </span>
      );
    }
    if (adapter === "delhivery") {
      return (
        <span
          className={classNames(
            "inline-flex shrink-0 items-center justify-center bg-[#111827] text-white shadow-2xs",
            iconBoxCls
          )}
          aria-hidden
        >
          <svg viewBox="0 0 32 32" className={size === "lg" ? "size-7" : size === "sm" ? "size-4" : "size-5"} fill="none">
            <rect x="4" y="6" width="5" height="20" rx="1.5" fill="#EF4444" />
            <path d="M12 6h6.5c5 0 8.5 3.9 8.5 10s-3.5 10-8.5 10H12V6Zm5 4.5v11h1.5c2.2 0 3.6-2 3.6-5.5s-1.4-5.5-3.6-5.5H17Z" fill="currentColor" />
          </svg>
        </span>
      );
    }
    if (adapter === "amazon_shipping") {
      return (
        <span
          className={classNames(
            "inline-flex shrink-0 items-center justify-center bg-[#232F3E] text-white shadow-2xs",
            iconBoxCls
          )}
          aria-hidden
        >
          <svg viewBox="0 0 32 32" className={size === "lg" ? "size-7" : size === "sm" ? "size-4" : "size-5"} fill="none">
            <path d="M8 9.5 16 6l8 3.5v8.5L16 21.5 8 18V9.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M6.5 23.2c5.4 3.4 12.6 3.5 18.2.4" stroke="#FF9900" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M22.5 22.3 25.7 23.4 24.4 26.5" stroke="#FF9900" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      );
    }
    const initials =
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || "")
        .join("") || "3P";
    return (
      <span
        className={classNames(
          "inline-flex shrink-0 items-center justify-center bg-ink font-display font-bold tracking-tight text-surface shadow-2xs",
          size === "lg" ? "text-body" : size === "sm" ? "text-caption" : "text-body-sm",
          iconBoxCls
        )}
        aria-hidden
      >
        {initials}
      </span>
    );
  };

  if (variant === "icon") {
    return renderMark();
  }

  return (
    <div className="inline-flex min-w-0 items-center gap-3">
      {renderMark()}
      <div className="min-w-0">
        {adapter === "shiprocket" ? (
          <div className="flex items-baseline gap-0.5 leading-none">
            <span className={classNames("font-display font-extrabold tracking-tight text-[#4C1D95]", size === "lg" ? "text-h3" : "text-[1.0625rem]")}>
              Ship
            </span>
            <span className={classNames("font-display font-bold tracking-tight text-[#059669]", size === "lg" ? "text-h3" : "text-[1.0625rem]")}>
              rocket
            </span>
          </div>
        ) : adapter === "delhivery" ? (
          <div className="flex items-center gap-1 leading-none">
            <span className={classNames("font-display font-black uppercase tracking-[0.06em] text-[#111827]", size === "lg" ? "text-h4" : "text-body")}>
              DELH<span className="text-[#DC2626]">I</span>VERY
            </span>
          </div>
        ) : adapter === "amazon_shipping" ? (
          <div className="flex flex-col leading-none">
            <span className={classNames("font-display font-extrabold tracking-tight text-[#232F3E]", size === "lg" ? "text-h4" : "text-body")}>
              amazon <span className="font-semibold text-[#D97706]">shipping</span>
            </span>
          </div>
        ) : (
          <span className={classNames("truncate font-display font-bold tracking-tight text-ink", size === "lg" ? "text-h3" : "text-body")}>
            {name}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Clean brand mark for individual sub-couriers & shipping partners
 * (India Post, Delhivery, Blue Dart, Xpressbees, DTDC, Amazon Shipping, Shiprocket, etc.).
 */
export function CourierPartnerLogo({
  courierName,
  providerId,
  size = "md"
}: {
  courierName: string;
  providerId?: string;
  size?: "sm" | "md";
}) {
  const hay = `${courierName} ${providerId ?? ""}`.toLowerCase();
  const boxCls = size === "sm" ? "size-8 rounded-lg" : "size-10 rounded-xl";
  const svgCls = size === "sm" ? "size-4" : "size-5";

  if (/india\s*post/.test(hay)) {
    return (
      <span
        className={classNames("inline-flex shrink-0 items-center justify-center bg-[#B91C1C] text-[#FDE047] shadow-2xs", boxCls)}
        aria-hidden
      >
        <svg viewBox="0 0 32 32" className={svgCls} fill="none">
          <rect x="4" y="8" width="24" height="16" rx="2.5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M5.5 10 16 17.5 26.5 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 20h6" stroke="#FEF08A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (/delhivery/.test(hay)) {
    return <LogisticsProviderLogo providerId="delhivery" adapterType="delhivery" name="Delhivery" variant="icon" size="sm" />;
  }

  if (/amazon/.test(hay)) {
    return <LogisticsProviderLogo providerId="amazon_shipping" adapterType="amazon_shipping" name="Amazon Shipping" variant="icon" size="sm" />;
  }

  if (/blue\s*dart/.test(hay)) {
    return (
      <span
        className={classNames("inline-flex shrink-0 items-center justify-center bg-[#0F4C81] text-white shadow-2xs", boxCls)}
        aria-hidden
      >
        <svg viewBox="0 0 32 32" className={svgCls} fill="none">
          <path d="M5 17 26 7l-6.5 18-4-6-10.5-2Z" fill="currentColor" />
          <path d="M15.5 19 26 7" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (/xpressbees/.test(hay)) {
    return (
      <span
        className={classNames("inline-flex shrink-0 items-center justify-center bg-[#0F172A] text-[#F59E0B] shadow-2xs", boxCls)}
        aria-hidden
      >
        <svg viewBox="0 0 32 32" className={svgCls} fill="none">
          <path d="M7 9 16 16 7 23M15 9l10 7-10 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }

  if (/dtdc/.test(hay)) {
    return (
      <span
        className={classNames("inline-flex shrink-0 items-center justify-center bg-[#1E3A8A] text-white shadow-2xs", boxCls)}
        aria-hidden
      >
        <svg viewBox="0 0 32 32" className={svgCls} fill="none">
          <path d="M7 8h8a8 8 0 0 1 0 16H7V8Z" stroke="currentColor" strokeWidth="2.4" />
          <path d="M18 12l5 4-5 4" stroke="#EF4444" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }

  if (/shadowfax/.test(hay)) {
    return (
      <span
        className={classNames("inline-flex shrink-0 items-center justify-center bg-[#0284C7] text-white shadow-2xs", boxCls)}
        aria-hidden
      >
        <svg viewBox="0 0 32 32" className={svgCls} fill="none">
          <path d="M6 21c4-7 10-11 20-12-3 5-7 9-12 11l3 3-11-2Z" fill="currentColor" />
        </svg>
      </span>
    );
  }

  if (/ecom\s*express|ekart/.test(hay)) {
    return (
      <span
        className={classNames(
          "inline-flex shrink-0 items-center justify-center shadow-2xs font-display text-caption font-extrabold",
          /ekart/.test(hay) ? "bg-[#1D4ED8] text-[#FDE047]" : "bg-[#DC2626] text-white",
          boxCls
        )}
        aria-hidden
      >
        {/ekart/.test(hay) ? "EK" : "EE"}
      </span>
    );
  }

  return (
    <LogisticsProviderLogo
      providerId={providerId || "shiprocket"}
      name={courierName}
      variant="icon"
      size="sm"
    />
  );
}

/**
 * Right-side slide-over sidebar opened from the upper corner of a provider's stats page.
 */
export function LogisticsProviderSettingsDrawer({
  open,
  onClose,
  provider,
  draft,
  onChangeDraft,
  webhookBaseUrl,
  pickupLocations,
  saving,
  testing,
  deleting,
  onSave,
  onTest,
  onDelete
}: {
  open: boolean;
  onClose: () => void;
  provider: PublicProviderView;
  draft: ProviderDraftState;
  onChangeDraft: (updater: (cur: ProviderDraftState) => ProviderDraftState) => void;
  webhookBaseUrl: string;
  pickupLocations: ShiprocketPickupLocation[];
  saving: boolean;
  testing: boolean;
  deleting: boolean;
  onSave: () => Promise<void>;
  onTest: () => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useFocusTrap(open, panelRef, onClose);

  useEffect(() => {
    if (!open) {
      setConfirmDelete(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const meta = getProviderCatalogMeta(provider.id, draft.adapterType, draft.name, draft.tagline);
  const webhookUrl = webhookBaseUrl ? `${webhookBaseUrl}?provider=${encodeURIComponent(provider.id)}` : "";
  const liveBookingEnabled = isRealBookingActive(draft.mode, draft.credentials);

  const copyUrl = async () => {
    if (!webhookUrl) return;
    try {
      await navigator.clipboard?.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="fixed inset-0 z-[85]">
      <div className="absolute inset-0 bg-scrim/45 backdrop-blur-[1px]" onClick={onClose} aria-hidden />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${meta.name} settings`}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-full max-w-[33rem] flex-col border-l border-line bg-surface shadow-drawer"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <LogisticsProviderLogo providerId={provider.id} adapterType={draft.adapterType} name={meta.name} size="sm" />
            <p className="mt-1.5 text-caption text-muted">API credentials, Sandbox/Live mode, and webhook settings</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close provider settings"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-page text-ink transition-colors hover:bg-subtle"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          {/* Honest Booking Safety Banner */}
          <div
            className={classNames(
              "rounded-2xl border p-3.5 text-caption leading-relaxed",
              liveBookingEnabled
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-emerald-200 bg-emerald-50/75 text-emerald-950"
            )}
          >
            <div className="flex items-start gap-2.5">
              {liveBookingEnabled ? (
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
              ) : (
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              )}
              <div>
                <p className="font-semibold">
                  {liveBookingEnabled
                    ? "Real Order Creation Active"
                    : "Sandbox Safe Mode — No Real Shiprocket Orders Created"}
                </p>
                <p className="mt-0.5 text-[0.75rem] opacity-90">
                  {liveBookingEnabled
                    ? `Clicking Dispatch / Auto-Assign with ${meta.name} will create a REAL shipment & AWB in your account and deduct courier wallet charges.`
                    : `Live pincode lookup & rate quotes can run safely with your real ${meta.name} keys (₹0 cost), while Dispatch / AWB creation stays inside the Safe Simulator.`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-subtle/45 p-3">
            <ToggleCheck
              label="Enable partner"
              checked={draft.enabled}
              onChange={(enabled) => onChangeDraft((cur) => ({ ...cur, enabled }))}
            />
            <div className="inline-flex rounded-full bg-surface p-0.5 text-caption ring-1 ring-line/80">
              {(["sandbox", "live"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeDraft((cur) => ({ ...cur, mode: m }))}
                  className={classNames(
                    "rounded-full px-3 py-1 font-medium capitalize transition-colors",
                    draft.mode === m ? "bg-ink text-surface" : "text-muted hover:text-ink"
                  )}
                >
                  {m === "sandbox" ? "Sandbox" : "Live API"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_5.5rem]">
            <Input
              label="Provider Display Name"
              value={draft.name}
              onChange={(e) => onChangeDraft((cur) => ({ ...cur, name: e.target.value }))}
            />
            <Input
              label="Priority"
              type="number"
              value={draft.priority}
              onChange={(e) => onChangeDraft((cur) => ({ ...cur, priority: e.target.value }))}
            />
          </div>

          <Input
            label="Short Tagline"
            value={draft.tagline}
            onChange={(e) => onChangeDraft((cur) => ({ ...cur, tagline: e.target.value }))}
          />

          <div className="grid gap-3">
            {meta.fields.map((field) => (
              <Input
                key={field.key}
                label={`${field.label}${field.requiredInLive ? " *" : ""}`}
                type={field.secret ? "password" : "text"}
                value={draft.credentials[field.key] ?? ""}
                onChange={(e) =>
                  onChangeDraft((cur) => ({
                    ...cur,
                    credentials: { ...cur.credentials, [field.key]: e.target.value }
                  }))
                }
                placeholder={field.placeholder}
                hint={field.hint}
              />
            ))}

            {pickupLocations.length > 0 && (
              <div className="rounded-xl bg-emerald-50/75 p-3 text-caption text-emerald-950">
                <p className="font-semibold">Verified Shiprocket Pickup Warehouses (click to apply):</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pickupLocations.map((loc) => (
                    <button
                      key={`${loc.pickupLocation}-${loc.pinCode}`}
                      type="button"
                      onClick={() =>
                        onChangeDraft((cur) => ({
                          ...cur,
                          credentials: { ...cur.credentials, pickupLocation: loc.pickupLocation }
                        }))
                      }
                      className={classNames(
                        "rounded-full px-3 py-1 text-[0.6875rem] font-medium transition-colors",
                        draft.credentials.pickupLocation === loc.pickupLocation
                          ? "bg-emerald-700 text-white"
                          : "bg-surface text-ink ring-1 ring-emerald-300 hover:bg-emerald-100"
                      )}
                    >
                      {loc.pickupLocation} ({loc.pinCode} · {loc.city})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <Input
              label="Webhook Secret (Required)"
              type="password"
              value={draft.webhookSecret}
              onChange={(e) => onChangeDraft((cur) => ({ ...cur, webhookSecret: e.target.value }))}
              placeholder="Required secret for x-api-key / x-webhook-secret"
            />
          </div>

          {webhookUrl && (
            <div className="rounded-xl bg-subtle/40 p-3">
              <div className="flex items-center justify-between gap-2 text-[0.6875rem] font-medium text-muted">
                <span>Inbound Webhook URL</span>
                <button
                  type="button"
                  onClick={() => void copyUrl()}
                  className="inline-flex items-center gap-1 text-ink underline"
                >
                  {copiedWebhook ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                  {copiedWebhook ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-[0.6875rem] text-ink-soft">{webhookUrl}</p>
              <p className="mt-1.5 text-[0.6875rem] text-muted">
                Authentication required: set a Webhook Secret above and configure your courier to send it via the{" "}
                <span className="font-mono text-ink-soft">x-api-key</span> or{" "}
                <span className="font-mono text-ink-soft">x-webhook-secret</span> header.
              </p>
            </div>
          )}

          {provider.isCustom && onDelete && (
            <div className="rounded-xl border border-line/70 bg-page/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-caption">
                  <p className="font-medium text-ink">Remove Custom Provider</p>
                  <p className="text-muted">Deletes this custom 3PL integration from Shipping.</p>
                </div>
                {confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="danger"
                      loading={deleting}
                      onClick={() => void onDelete()}
                      className="h-8 rounded-full px-3 text-caption"
                    >
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setConfirmDelete(false)}
                      className="h-8 rounded-full px-3 text-caption"
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="quiet"
                    onClick={() => setConfirmDelete(true)}
                    className="text-danger hover:bg-danger/10"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Delete
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-page/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Pill tone={draft.enabled ? "green" : "grey"}>{draft.enabled ? "Enabled" : "Off"}</Pill>
            <Pill tone={liveBookingEnabled ? "amber" : "blue"}>{liveBookingEnabled ? "LIVE" : "SANDBOX SAFE"}</Pill>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={testing}
              disabled={testing}
              onClick={() => void onTest()}
              className="rounded-full"
            >
              Test API
            </Button>
            <Button
              size="sm"
              loading={saving}
              disabled={saving}
              onClick={() => void onSave()}
              className="rounded-full px-4"
            >
              Save Settings
            </Button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
