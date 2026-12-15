export type ProUpgradeState = "stay_free" | "upgrade_soon" | "upgrade_now";
export type CapacityMetricTone = "ok" | "warn" | "critical";

export interface CapacityTriggerItem {
  id: string;
  label: string;
  current: string;
  freeLimit: string;
  upgradeRule: string;
  state: CapacityMetricTone;
  pctUsed: number | null;
}

export interface RawCapacityMetrics {
  dbSizeBytes: number | null;
  ordersTotal: number;
  orders30d: number;
  orders24h: number;
  ordersPeakHour7d: number;
  lastOrderAt: string | null;
  emailOutboxPending: number;
  rateLimitBlocks24h: number | null;
  telemetryMode: "full_rpc" | "basic_tables";
}

export interface SupabaseCapacityReport {
  status: ProUpgradeState;
  headline: string;
  recommendation: string;
  metrics: RawCapacityMetrics & {
    dbSizeMb: number | null;
    dbLimitMb: number;
    estEdgeCallsMonth: number;
    edgeLimitMonth: number;
    daysSinceLastOrder: number | null;
  };
  triggers: CapacityTriggerItem[];
  checkoutRatePolicy: {
    guestOrderLimit: string;
    signedInOrderLimit: string;
    cartQuoteLimit: string;
  };
}

const FREE_DB_LIMIT_MB = 500;
const FREE_EDGE_LIMIT_MONTH = 500_000;

/**
 * Evaluates live DB size, order traffic, peak hourly bursts, and estimated Edge Function calls
 * against Supabase Free Tier ceilings so Admin sees clearly when upgrading to Pro ($25/mo) is actually needed.
 */
export function evaluateSupabaseProReadiness(raw: RawCapacityMetrics, nowMs = Date.now()): SupabaseCapacityReport {
  const dbSizeMb =
    raw.dbSizeBytes !== null && Number.isFinite(raw.dbSizeBytes)
      ? Math.round((raw.dbSizeBytes / (1024 * 1024)) * 10) / 10
      : null;

  // Each order lifecycle touches ~8 Edge/Auth/Webhook/Email/Pincode calls conservatively (plus baseline browse pincodes).
  const estEdgeCallsMonth = Math.max(0, Math.round(raw.orders30d * 8 + raw.orders24h * 25));

  const lastOrderMs = raw.lastOrderAt ? Date.parse(raw.lastOrderAt) : NaN;
  const daysSinceLastOrder = Number.isFinite(lastOrderMs)
    ? Math.max(0, Math.round(((nowMs - lastOrderMs) / 86_400_000) * 10) / 10)
    : null;

  const dbState: CapacityMetricTone =
    dbSizeMb === null ? "ok" : dbSizeMb >= 400 ? "critical" : dbSizeMb >= 300 ? "warn" : "ok";
  const edgeState: CapacityMetricTone =
    estEdgeCallsMonth >= 425_000 ? "critical" : estEdgeCallsMonth >= 275_000 ? "warn" : "ok";
  const volumeState: CapacityMetricTone =
    raw.orders24h >= 180 || raw.ordersPeakHour7d >= 40
      ? "critical"
      : raw.orders24h >= 60 || raw.ordersPeakHour7d >= 15 || raw.orders30d >= 800
        ? "warn"
        : "ok";
  const blockState: CapacityMetricTone =
    raw.rateLimitBlocks24h !== null && raw.rateLimitBlocks24h >= 40
      ? "critical"
      : raw.rateLimitBlocks24h !== null && raw.rateLimitBlocks24h >= 12
        ? "warn"
        : "ok";

  const triggers: CapacityTriggerItem[] = [
    {
      id: "db_storage",
      label: "Database Storage",
      current: dbSizeMb !== null ? `${dbSizeMb} MB` : "Enable SQL telemetry",
      freeLimit: `${FREE_DB_LIMIT_MB} MB`,
      upgradeRule: "Pro at >= 300 MB (60%)",
      state: dbState,
      pctUsed: dbSizeMb !== null ? Math.min(100, Math.round((dbSizeMb / FREE_DB_LIMIT_MB) * 100)) : null
    },
    {
      id: "daily_orders",
      label: "Daily / Peak Order Burst",
      current: `${raw.orders24h} today · peak ${raw.ordersPeakHour7d}/hr`,
      freeLimit: "200 pooled DB conns",
      upgradeRule: "Pro at >= 60 orders/day or >= 15/hr",
      state: volumeState,
      pctUsed: Math.min(100, Math.round((Math.max(raw.orders24h / 180, raw.ordersPeakHour7d / 40)) * 100))
    },
    {
      id: "edge_quota",
      label: "Est. Edge Calls (30d)",
      current: `~${estEdgeCallsMonth.toLocaleString("en-IN")} / mo`,
      freeLimit: `${(FREE_EDGE_LIMIT_MONTH / 1000).toFixed(0)}k / mo`,
      upgradeRule: "Pro at >= 275k calls/mo",
      state: edgeState,
      pctUsed: Math.min(100, Math.round((estEdgeCallsMonth / FREE_EDGE_LIMIT_MONTH) * 100))
    },
    {
      id: "auto_pause",
      label: "Commercial Uptime (No 7d Pause)",
      current:
        daysSinceLastOrder === null
          ? "No orders yet"
          : daysSinceLastOrder <= 1
            ? "Active today"
            : `Last order ${daysSinceLastOrder}d ago`,
      freeLimit: "Pauses after 7d idle",
      upgradeRule: "Pro when steady 15+/day sales start",
      state: raw.orders30d >= 450 ? "warn" : blockState,
      pctUsed: null
    }
  ];

  const anyCritical = triggers.some((t) => t.state === "critical");
  const anyWarn = triggers.some((t) => t.state === "warn");

  let status: ProUpgradeState = "stay_free";
  let headline = "Stay on Supabase Free Plan — Pro Not Needed Yet";
  let recommendation =
    "Traffic aur database usage abhi comfortable range me hai. Jab roz 50–60+ paid orders aane lagein, DB 300+ MB ho jaaye, ya steady live business me 7-day auto-pause bilkul nahi chahiye ho — tab Pro ($25/mo) par upgrade karein.";

  if (anyCritical) {
    status = "upgrade_now";
    headline = "Upgrade to Supabase Pro Recommended Now";
    recommendation =
      "Aapka database size, edge usage, ya hourly order burst Free plan ki safe limit ke kareeb pahunch chuka hai. Zero downtime aur 2M Edge Calls + 8 GB DB ke liye Supabase Pro activate karein.";
  } else if (anyWarn) {
    status = "upgrade_soon";
    headline = "Plan Supabase Pro Upgrade Soon";
    recommendation =
      "Consistent commercial volume badh raha hai. Agle growth phase me 7-day auto-pause hatane aur higher DB/Edge headroom ke liye Supabase Pro ($25/mo) lena sahi rahega.";
  }

  return {
    status,
    headline,
    recommendation,
    metrics: {
      ...raw,
      dbSizeMb,
      dbLimitMb: FREE_DB_LIMIT_MB,
      estEdgeCallsMonth,
      edgeLimitMonth: FREE_EDGE_LIMIT_MONTH,
      daysSinceLastOrder
    },
    triggers,
    checkoutRatePolicy: {
      guestOrderLimit: "Guest (without sign-in): 8 orders / 10 min per IP",
      signedInOrderLimit: "Signed-in users: 8 orders / 10 min per phone or email (no IP lock)",
      cartQuoteLimit: "Cart Quotes (all users): 300 req / min per IP"
    }
  };
}
