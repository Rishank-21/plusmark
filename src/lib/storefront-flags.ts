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

export type CancellationChargeStage =
  | "all"
  | "placed"
  | "confirmed"
  | "ready_to_pack"
  | "packed"
  | "ready_to_dispatch"
  | "processing"
  | "dispatched";

export const CANCELLATION_STAGE_OPTIONS: { value: CancellationChargeStage; label: string }[] = [
  { value: "all", label: "Any stage (normal / all)" },
  { value: "placed", label: "Order placed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "ready_to_pack", label: "Ready to pack" },
  { value: "packed", label: "Packed" },
  { value: "ready_to_dispatch", label: "Ready to dispatch" },
  { value: "dispatched", label: "Dispatched / On the way (RTO)" }
];

export interface CancellationChargeRule {
  id: string;
  label: string;
  amountInr: number;
  stage: CancellationChargeStage;
  enabled: boolean;
}

export interface PrepaidCancellationPolicy {
  /** Whether shoppers can cancel orders online. */
  customerCancelEnabled: boolean;
  /** Whether shoppers can cancel orders even after packed / dispatched (triggers RTO notice). */
  allowCancelAfterDispatch: boolean;
  /** ON = auto-refund via Razorpay API when a paid order is cancelled; OFF = leave refund pending for manual admin action. */
  autoRefundOnCancel: boolean;
  /** Admin-decided cancellation charges (empty = 100% full refund). Multiple matching rules stack cleanly. */
  charges: CancellationChargeRule[];
}

export interface CustomerCancelWindowCheck {
  allowed: boolean;
  reason: "ok" | "disabled" | "dispatched";
  isPostDispatch: boolean;
}

export interface PrepaidCancellationQuote {
  isPostDispatch: boolean;
  stage: CancellationChargeStage;
  chargeApplied: boolean;
  chargeName: string;
  matchedCharges: CancellationChargeRule[];
  deductionInr: number;
  refundInr: number;
  paidAmountInr: number;
}

const DEFAULT_PREPAID_CANCEL_POLICY: PrepaidCancellationPolicy = {
  customerCancelEnabled: true,
  allowCancelAfterDispatch: true,
  autoRefundOnCancel: true,
  charges: []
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

const PACKING_GROUP_STAGES: readonly string[] = ["ready_to_pack", "packed", "ready_to_dispatch", "processing"];
const FORWARD_ORDER_STAGES: readonly string[] = [
  "placed",
  "payment_pending",
  "payment_failed",
  "confirmed",
  "ready_to_pack",
  "packed",
  "processing",
  "ready_to_dispatch",
  "dispatched",
  "delivered"
];

export function isPostDispatchCancelStatus(status?: string | null): boolean {
  return status === "packed" || status === "ready_to_dispatch" || status === "processing" || status === "dispatched";
}

export function canonicalCancelStage(status?: string | null): CancellationChargeStage {
  const s = (status ?? "").trim().toLowerCase();
  if (
    s === "placed" ||
    s === "confirmed" ||
    s === "ready_to_pack" ||
    s === "packed" ||
    s === "ready_to_dispatch" ||
    s === "processing" ||
    s === "dispatched"
  ) {
    return s;
  }
  return "placed";
}

export function resolveCancelledFromStatus(
  events?: { status?: string | null }[] | null
): string | null {
  if (!Array.isArray(events) || events.length === 0) return null;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const st = typeof events[i]?.status === "string" ? events[i].status!.trim().toLowerCase() : "";
    if (st && st !== "cancelled" && FORWARD_ORDER_STAGES.includes(st)) {
      return st;
    }
  }
  return null;
}

export function cancellationStageLabel(stage: CancellationChargeStage): string {
  if (stage === "processing") return "Packed / Processing";
  return CANCELLATION_STAGE_OPTIONS.find((opt) => opt.value === stage)?.label ?? "Any stage";
}

function normalizeChargeStage(raw: unknown): CancellationChargeStage {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "all";
  if (
    s === "placed" ||
    s === "confirmed" ||
    s === "ready_to_pack" ||
    s === "packed" ||
    s === "ready_to_dispatch" ||
    s === "processing" ||
    s === "dispatched"
  ) {
    return s;
  }
  return "all";
}

export function normalizePrepaidCancellationPolicy(raw: unknown): PrepaidCancellationPolicy {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_PREPAID_CANCEL_POLICY, charges: [] };
  }
  const obj = raw as Record<string, unknown>;
  const customerCancelEnabled =
    typeof obj.customerCancelEnabled === "boolean" ? obj.customerCancelEnabled : true;
  const allowCancelAfterDispatch =
    typeof obj.allowCancelAfterDispatch === "boolean" ? obj.allowCancelAfterDispatch : true;
  const autoRefundOnCancel =
    typeof obj.autoRefundOnCancel === "boolean" ? obj.autoRefundOnCancel : true;

  const rawCharges = Array.isArray(obj.charges) ? obj.charges : [];
  const charges: CancellationChargeRule[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < rawCharges.length; i += 1) {
    const item = rawCharges[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const rawAmt = Number(r.amountInr ?? 0);
    const amountInr = Number.isFinite(rawAmt) && rawAmt > 0 ? Math.round(rawAmt * 100) / 100 : 0;
    const label =
      typeof r.label === "string" && r.label.trim()
        ? r.label.trim().slice(0, 80)
        : "Cancellation Charge";
    const baseId =
      typeof r.id === "string" && r.id.trim()
        ? r.id.trim().slice(0, 48)
        : `chg-${i + 1}`;
    const id = seenIds.has(baseId) ? `${baseId}-${i + 1}` : baseId;
    seenIds.add(id);
    charges.push({
      id,
      label,
      amountInr,
      stage: normalizeChargeStage(r.stage),
      enabled: typeof r.enabled === "boolean" ? r.enabled : true
    });
  }

  return {
    customerCancelEnabled,
    allowCancelAfterDispatch,
    autoRefundOnCancel,
    charges
  };
}

export function evaluateCustomerCancelWindow(
  policy: PrepaidCancellationPolicy,
  input: { placedAt?: string; status?: string | null; nowMs?: number }
): CustomerCancelWindowCheck {
  const isPostDispatch = isPostDispatchCancelStatus(input.status);
  if (!policy.customerCancelEnabled) {
    return { allowed: false, reason: "disabled", isPostDispatch };
  }
  if (isPostDispatch && !policy.allowCancelAfterDispatch) {
    return { allowed: false, reason: "dispatched", isPostDispatch: true };
  }
  return { allowed: true, reason: "ok", isPostDispatch };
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
    return { eligible: false, windowDays, closesAtIso: null, remainingDays: null };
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
    placedAt?: string;
    cancelledAt?: string | null;
    nowMs?: number;
    paidAmountInr: number;
    orderStatus?: string | null;
  }
): PrepaidCancellationQuote {
  const paidAmountInr = Math.max(0, Math.round((Number(input.paidAmountInr) || 0) * 100) / 100);
  const stage = canonicalCancelStage(input.orderStatus);
  const isPostDispatch = isPostDispatchCancelStatus(input.orderStatus);

  const matchedCharges = (policy.charges ?? []).filter(
    (rule) =>
      rule.enabled &&
      rule.amountInr > 0 &&
      (rule.stage === "all" ||
        rule.stage === stage ||
        rule.stage === input.orderStatus ||
        (rule.stage === "processing" && PACKING_GROUP_STAGES.includes(stage)))
  );
  const rawFee = matchedCharges.reduce((sum, rule) => sum + rule.amountInr, 0);
  const chargeName =
    matchedCharges.length > 0
      ? matchedCharges.map((r) => r.label).join(" + ").slice(0, 180)
      : "Cancellation Charge";

  const deductionInr = Math.min(paidAmountInr, Math.max(0, Math.round(rawFee * 100) / 100));
  const refundInr = Math.max(0, Math.round((paidAmountInr - deductionInr) * 100) / 100);
  return {
    isPostDispatch,
    stage,
    chargeApplied: deductionInr > 0,
    chargeName,
    matchedCharges,
    deductionInr,
    refundInr,
    paidAmountInr
  };
}
