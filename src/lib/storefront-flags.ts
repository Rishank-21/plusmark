/**
 * Lightweight storefront feature & display flags stored in Supabase `site_content`
 * so Admin controls take effect cleanly on the storefront without rigid migrations.
 */

export const PRODUCT_REVIEW_SETTINGS_KEY = "product_review_settings";
export const STOREFRONT_CHECKOUT_GST_KEY = "storefront_checkout_gst";
export const PREPAID_CANCEL_POLICY_KEY = "prepaid_cancellation_policy";

export interface ProductReviewSettings {
  /** Slugs whose customer reviews section is hidden on the storefront PDP. Default empty = shown on all products. */
  hiddenSlugs: string[];
}

export interface StorefrontCheckoutGstConfig {
  /** Whether shoppers can enter their GSTIN + Business Name at checkout for a B2B GST Tax Invoice (ITC). */
  allowCustomerGstin: boolean;
}

export interface PrepaidCancellationPolicy {
  /** Whether shoppers can cancel orders online themselves before packing/dispatch. */
  customerCancelEnabled: boolean;
  /** Time limit in minutes after placing order during which customer can cancel (0 = no time limit until dispatch). */
  cancelWindowMinutes: number;
  /** When false, prepaid cancellations always qualify for a full refund (₹0 charge). */
  enabled: boolean;
  /** Admin-defined label printed on refund/cancellation notices (e.g. "Payment Gateway & Handling Charge"). */
  chargeName: string;
  /** Fixed INR charge deducted when cancelled after freeWindowMinutes (0 = full refund). */
  chargeInr: number;
  /** Time window in minutes from payment/order placement during which cancellation gets a 100% full refund. */
  freeWindowMinutes: number;
}

export interface CustomerCancelWindowCheck {
  allowed: boolean;
  reason: "ok" | "disabled" | "expired";
  windowMinutes: number;
  remainingMinutes: number | null;
  closesAtIso: string | null;
}

export interface PrepaidCancellationQuote {
  withinFreeWindow: boolean;
  elapsedMinutes: number;
  freeWindowMinutes: number;
  chargeApplied: boolean;
  chargeName: string;
  deductionInr: number;
  refundInr: number;
  paidAmountInr: number;
}

const DEFAULT_PREPAID_CANCEL_POLICY: PrepaidCancellationPolicy = {
  customerCancelEnabled: true,
  cancelWindowMinutes: 0,
  enabled: false,
  chargeName: "Cancellation & Handling Charge",
  chargeInr: 0,
  freeWindowMinutes: 60
};

let liveReviewSettings: ProductReviewSettings = { hiddenSlugs: [] };
let liveCheckoutGstConfig: StorefrontCheckoutGstConfig = { allowCustomerGstin: true };
let livePrepaidCancelPolicy: PrepaidCancellationPolicy = { ...DEFAULT_PREPAID_CANCEL_POLICY };

export function setLiveProductReviewSettings(next: ProductReviewSettings | null | undefined): void {
  liveReviewSettings = next ?? { hiddenSlugs: [] };
}

export function getLiveProductReviewSettings(): ProductReviewSettings {
  return liveReviewSettings;
}

export function isProductReviewsVisible(slug: string, settings: ProductReviewSettings = liveReviewSettings): boolean {
  const clean = slug.trim().toLowerCase();
  if (!clean) return true;
  return !settings.hiddenSlugs.some((s) => s.trim().toLowerCase() === clean);
}

export function normalizeProductReviewSettings(raw: unknown): ProductReviewSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { hiddenSlugs: [] };
  }
  const obj = raw as Record<string, unknown>;
  const rawList = Array.isArray(obj.hiddenSlugs) ? obj.hiddenSlugs : [];
  const hiddenSlugs = Array.from(
    new Set(
      rawList
        .map((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""))
        .filter(Boolean)
    )
  );
  return { hiddenSlugs };
}

export function toggleSlugInReviewSettings(
  current: ProductReviewSettings,
  slug: string,
  visible: boolean
): ProductReviewSettings {
  const clean = slug.trim().toLowerCase();
  const next = current.hiddenSlugs.filter((s) => s.trim().toLowerCase() !== clean);
  if (!visible && clean) next.push(clean);
  return { hiddenSlugs: next };
}

export function setLiveCheckoutGstConfig(next: StorefrontCheckoutGstConfig | null | undefined): void {
  liveCheckoutGstConfig = next ?? { allowCustomerGstin: true };
}

export function getLiveCheckoutGstConfig(): StorefrontCheckoutGstConfig {
  return liveCheckoutGstConfig;
}

export function normalizeCheckoutGstConfig(raw: unknown): StorefrontCheckoutGstConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { allowCustomerGstin: true };
  }
  const obj = raw as Record<string, unknown>;
  return {
    allowCustomerGstin: typeof obj.allowCustomerGstin === "boolean" ? obj.allowCustomerGstin : true
  };
}

export function setLivePrepaidCancelPolicy(next: PrepaidCancellationPolicy | null | undefined): void {
  livePrepaidCancelPolicy = next ? normalizePrepaidCancellationPolicy(next) : { ...DEFAULT_PREPAID_CANCEL_POLICY };
}

export function getLivePrepaidCancelPolicy(): PrepaidCancellationPolicy {
  return livePrepaidCancelPolicy;
}

export function normalizePrepaidCancellationPolicy(raw: unknown): PrepaidCancellationPolicy {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_PREPAID_CANCEL_POLICY };
  }
  const obj = raw as Record<string, unknown>;
  const customerCancelEnabled =
    typeof obj.customerCancelEnabled === "boolean" ? obj.customerCancelEnabled : true;
  const rawCancelWin = Number(obj.cancelWindowMinutes ?? 0);
  const cancelWindowMinutes =
    Number.isFinite(rawCancelWin) && rawCancelWin >= 0 ? Math.min(43200, Math.round(rawCancelWin)) : 0;
  const chargeName =
    typeof obj.chargeName === "string" && obj.chargeName.trim()
      ? obj.chargeName.trim().slice(0, 80)
      : DEFAULT_PREPAID_CANCEL_POLICY.chargeName;
  const rawCharge = Number(obj.chargeInr ?? 0);
  const chargeInr = Number.isFinite(rawCharge) && rawCharge > 0 ? Math.round(rawCharge * 100) / 100 : 0;
  const rawWin = Number(obj.freeWindowMinutes ?? DEFAULT_PREPAID_CANCEL_POLICY.freeWindowMinutes);
  const freeWindowMinutes = Number.isFinite(rawWin) && rawWin >= 0 ? Math.min(43200, Math.round(rawWin)) : 60;
  return {
    customerCancelEnabled,
    cancelWindowMinutes,
    enabled: Boolean(obj.enabled),
    chargeName,
    chargeInr,
    freeWindowMinutes
  };
}

export function evaluateCustomerCancelWindow(
  policy: PrepaidCancellationPolicy,
  input: { placedAt: string; nowMs?: number }
): CustomerCancelWindowCheck {
  if (!policy.customerCancelEnabled) {
    return {
      allowed: false,
      reason: "disabled",
      windowMinutes: policy.cancelWindowMinutes,
      remainingMinutes: 0,
      closesAtIso: null
    };
  }
  const win = policy.cancelWindowMinutes;
  if (!win || win <= 0) {
    return {
      allowed: true,
      reason: "ok",
      windowMinutes: 0,
      remainingMinutes: null,
      closesAtIso: null
    };
  }
  const placedMs = Date.parse(input.placedAt);
  const nowMs = input.nowMs ?? Date.now();
  if (!Number.isFinite(placedMs)) {
    return { allowed: true, reason: "ok", windowMinutes: win, remainingMinutes: null, closesAtIso: null };
  }
  const closesMs = placedMs + win * 60_000;
  const remainingMinutes = Math.max(0, Math.ceil((closesMs - nowMs) / 60_000));
  const allowed = nowMs <= closesMs;
  return {
    allowed,
    reason: allowed ? "ok" : "expired",
    windowMinutes: win,
    remainingMinutes,
    closesAtIso: new Date(closesMs).toISOString()
  };
}

export function formatWindowDuration(minutes: number): string {
  const mins = Math.max(0, Math.round(minutes));
  if (mins === 0) return "0 mins";
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"}`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (rem === 0) return `${hrs} hr${hrs === 1 ? "" : "s"}`;
  return `${hrs}h ${rem}m`;
}

export function computePrepaidCancellationQuote(
  policy: PrepaidCancellationPolicy,
  input: {
    paidAt?: string | null;
    placedAt: string;
    cancelledAt?: string | null;
    nowMs?: number;
    paidAmountInr: number;
  }
): PrepaidCancellationQuote {
  const paidAmountInr = Math.max(0, Math.round((Number(input.paidAmountInr) || 0) * 100) / 100);
  const anchorMs = Date.parse(input.paidAt || input.placedAt);
  const endMs = input.cancelledAt ? Date.parse(input.cancelledAt) : (input.nowMs ?? Date.now());
  const elapsedMinutes =
    Number.isFinite(anchorMs) && Number.isFinite(endMs) ? Math.max(0, Math.round((endMs - anchorMs) / 60000)) : 0;
  const withinFreeWindow = policy.freeWindowMinutes > 0 && elapsedMinutes <= policy.freeWindowMinutes;
  const policyActive = policy.enabled && policy.chargeInr > 0;
  const rawFee = policyActive && !withinFreeWindow ? policy.chargeInr : 0;
  const deductionInr = Math.min(paidAmountInr, Math.max(0, Math.round(rawFee * 100) / 100));
  const refundInr = Math.max(0, Math.round((paidAmountInr - deductionInr) * 100) / 100);
  return {
    withinFreeWindow,
    elapsedMinutes,
    freeWindowMinutes: policy.freeWindowMinutes,
    chargeApplied: deductionInr > 0,
    chargeName: policy.chargeName || DEFAULT_PREPAID_CANCEL_POLICY.chargeName,
    deductionInr,
    refundInr,
    paidAmountInr
  };
}
