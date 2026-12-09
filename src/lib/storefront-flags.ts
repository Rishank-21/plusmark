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
  /** Time limit in minutes after placing order during which customer can cancel (0 = no time limit until packed). */
  cancelWindowMinutes: number;
  /** Whether shoppers can also cancel orders after packing / dispatch (triggers RTO notice). */
  allowCancelAfterDispatch: boolean;
  /** When false, pre-dispatch prepaid cancellations always qualify for a full refund (₹0 charge). */
  enabled: boolean;
  /** Admin-defined label printed on refund/cancellation notices (e.g. "Payment Gateway & Handling Charge"). */
  chargeName: string;
  /** Fixed INR charge deducted when cancelled after freeWindowMinutes (0 = full refund). */
  chargeInr: number;
  /** Time window in minutes from payment/order placement during which cancellation gets a 100% full refund. */
  freeWindowMinutes: number;
  /** Fixed INR charge deducted when cancelled after packed / dispatched (RTO). 0 falls back to chargeInr when enabled. */
  postDispatchChargeInr: number;
  /** Label shown on bills & emails when a post-dispatch / RTO fee applies. */
  postDispatchChargeName: string;
  /** When true, the freeWindowMinutes grace window still waives fees even after dispatch; when false, post-dispatch cancels incur the charge. */
  respectFreeWindowAfterDispatch: boolean;
}

export interface CustomerCancelWindowCheck {
  allowed: boolean;
  reason: "ok" | "disabled" | "expired" | "dispatched";
  isPostDispatch: boolean;
  windowMinutes: number;
  remainingMinutes: number | null;
  closesAtIso: string | null;
}

export interface PrepaidCancellationQuote {
  withinFreeWindow: boolean;
  isPostDispatch: boolean;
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
  allowCancelAfterDispatch: true,
  enabled: false,
  chargeName: "Cancellation & Handling Charge",
  chargeInr: 0,
  freeWindowMinutes: 60,
  postDispatchChargeInr: 0,
  postDispatchChargeName: "RTO & Dispatch Cancellation Charge",
  respectFreeWindowAfterDispatch: false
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

export function isPostDispatchCancelStatus(status?: string | null): boolean {
  return status === "packed" || status === "ready_to_dispatch" || status === "processing" || status === "dispatched";
}

export function normalizePrepaidCancellationPolicy(raw: unknown): PrepaidCancellationPolicy {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_PREPAID_CANCEL_POLICY };
  }
  const obj = raw as Record<string, unknown>;
  const customerCancelEnabled =
    typeof obj.customerCancelEnabled === "boolean" ? obj.customerCancelEnabled : true;
  const allowCancelAfterDispatch =
    typeof obj.allowCancelAfterDispatch === "boolean" ? obj.allowCancelAfterDispatch : true;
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
  const rawPostCharge = Number(obj.postDispatchChargeInr ?? 0);
  const postDispatchChargeInr =
    Number.isFinite(rawPostCharge) && rawPostCharge > 0 ? Math.round(rawPostCharge * 100) / 100 : 0;
  const postDispatchChargeName =
    typeof obj.postDispatchChargeName === "string" && obj.postDispatchChargeName.trim()
      ? obj.postDispatchChargeName.trim().slice(0, 80)
      : DEFAULT_PREPAID_CANCEL_POLICY.postDispatchChargeName;
  const respectFreeWindowAfterDispatch = Boolean(obj.respectFreeWindowAfterDispatch);
  return {
    customerCancelEnabled,
    cancelWindowMinutes,
    allowCancelAfterDispatch,
    enabled: Boolean(obj.enabled),
    chargeName,
    chargeInr,
    freeWindowMinutes,
    postDispatchChargeInr,
    postDispatchChargeName,
    respectFreeWindowAfterDispatch
  };
}

export function evaluateCustomerCancelWindow(
  policy: PrepaidCancellationPolicy,
  input: { placedAt: string; status?: string | null; nowMs?: number }
): CustomerCancelWindowCheck {
  const isPostDispatch = isPostDispatchCancelStatus(input.status);
  if (!policy.customerCancelEnabled) {
    return {
      allowed: false,
      reason: "disabled",
      isPostDispatch,
      windowMinutes: policy.cancelWindowMinutes,
      remainingMinutes: 0,
      closesAtIso: null
    };
  }
  if (isPostDispatch) {
    if (!policy.allowCancelAfterDispatch) {
      return {
        allowed: false,
        reason: "dispatched",
        isPostDispatch: true,
        windowMinutes: policy.cancelWindowMinutes,
        remainingMinutes: 0,
        closesAtIso: null
      };
    }
    return {
      allowed: true,
      reason: "ok",
      isPostDispatch: true,
      windowMinutes: policy.cancelWindowMinutes,
      remainingMinutes: null,
      closesAtIso: null
    };
  }
  const win = policy.cancelWindowMinutes;
  if (!win || win <= 0) {
    return {
      allowed: true,
      reason: "ok",
      isPostDispatch: false,
      windowMinutes: 0,
      remainingMinutes: null,
      closesAtIso: null
    };
  }
  const placedMs = Date.parse(input.placedAt);
  const nowMs = input.nowMs ?? Date.now();
  if (!Number.isFinite(placedMs)) {
    return { allowed: true, reason: "ok", isPostDispatch: false, windowMinutes: win, remainingMinutes: null, closesAtIso: null };
  }
  const closesMs = placedMs + win * 60_000;
  const remainingMinutes = Math.max(0, Math.ceil((closesMs - nowMs) / 60_000));
  const allowed = nowMs <= closesMs;
  return {
    allowed,
    reason: allowed ? "ok" : "expired",
    isPostDispatch: false,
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

export interface ReturnWindowCheck {
  eligible: boolean;
  windowDays: number;
  closesAtIso: string | null;
  remainingDays: number | null;
}

export function computeReturnWindowStatus(
  deliveredAt: string | null | undefined,
  returnWindowDays: number,
  nowMs: number = Date.now()
): ReturnWindowCheck {
  const windowDays = Math.max(0, Math.round(Number(returnWindowDays) || 0));
  if (windowDays <= 0 || !deliveredAt) {
    return {
      eligible: false,
      windowDays,
      closesAtIso: null,
      remainingDays: null
    };
  }
  const deliveredMs = Date.parse(deliveredAt);
  if (!Number.isFinite(deliveredMs)) {
    return { eligible: false, windowDays, closesAtIso: null, remainingDays: null };
  }
  const closesMs = deliveredMs + windowDays * 86_400_000;
  const remainingMs = closesMs - nowMs;
  return {
    eligible: remainingMs >= 0,
    windowDays,
    closesAtIso: new Date(closesMs).toISOString(),
    remainingDays: remainingMs >= 0 ? Math.max(0, Math.ceil(remainingMs / 86_400_000)) : 0
  };
}

export function computePrepaidCancellationQuote(
  policy: PrepaidCancellationPolicy,
  input: {
    paidAt?: string | null;
    placedAt: string;
    cancelledAt?: string | null;
    nowMs?: number;
    paidAmountInr: number;
    orderStatus?: string | null;
  }
): PrepaidCancellationQuote {
  const paidAmountInr = Math.max(0, Math.round((Number(input.paidAmountInr) || 0) * 100) / 100);
  const anchorMs = Date.parse(input.paidAt || input.placedAt);
  const endMs = input.cancelledAt ? Date.parse(input.cancelledAt) : (input.nowMs ?? Date.now());
  const rawElapsedMinutes =
    Number.isFinite(anchorMs) && Number.isFinite(endMs) ? Math.max(0, (endMs - anchorMs) / 60000) : 0;
  const elapsedMinutes = Math.round(rawElapsedMinutes);
  const isPostDispatch = isPostDispatchCancelStatus(input.orderStatus);
  // Compare exact floating minutes against freeWindowMinutes so JS and SQL boundary math stay aligned.
  const withinFreeWindow = policy.freeWindowMinutes > 0 && rawElapsedMinutes <= policy.freeWindowMinutes;

  let rawFee = 0;
  let chargeName = policy.chargeName || DEFAULT_PREPAID_CANCEL_POLICY.chargeName;

  if (isPostDispatch) {
    const hasDedicatedPostFee = policy.postDispatchChargeInr > 0;
    const effectivePostFee = hasDedicatedPostFee
      ? policy.postDispatchChargeInr
      : (policy.enabled && policy.chargeInr > 0 ? policy.chargeInr : 0);
    chargeName = hasDedicatedPostFee
      ? policy.postDispatchChargeName || DEFAULT_PREPAID_CANCEL_POLICY.postDispatchChargeName
      : chargeName;
    if (effectivePostFee > 0 && (!policy.respectFreeWindowAfterDispatch || !withinFreeWindow)) {
      rawFee = effectivePostFee;
    }
  } else {
    const policyActive = policy.enabled && policy.chargeInr > 0;
    rawFee = policyActive && !withinFreeWindow ? policy.chargeInr : 0;
  }

  const deductionInr = Math.min(paidAmountInr, Math.max(0, Math.round(rawFee * 100) / 100));
  const refundInr = Math.max(0, Math.round((paidAmountInr - deductionInr) * 100) / 100);
  return {
    withinFreeWindow,
    isPostDispatch,
    elapsedMinutes,
    freeWindowMinutes: policy.freeWindowMinutes,
    chargeApplied: deductionInr > 0,
    chargeName,
    deductionInr,
    refundInr,
    paidAmountInr
  };
}
