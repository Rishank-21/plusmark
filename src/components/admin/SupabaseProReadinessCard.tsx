"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { adminFetchJson } from "@/components/admin/logistics-client";
import { classNames } from "@/lib/format";
import type { SupabaseCapacityReport } from "@/lib/system-capacity";

export function SupabaseProReadinessCard() {
  const [report, setReport] = useState<SupabaseCapacityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetchJson<SupabaseCapacityReport>("/api/admin/system/capacity");
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check capacity telemetry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const badgeTone =
    report?.status === "upgrade_now"
      ? "bg-rose-50 text-rose-800 border-rose-200"
      : report?.status === "upgrade_soon"
        ? "bg-amber-50 text-amber-900 border-amber-200"
        : "bg-emerald-50 text-emerald-800 border-emerald-200";

  return (
    <section
      aria-label="Supabase Pro Plan Readiness"
      className="rounded-2xl border border-line/70 bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={classNames(
              "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border",
              badgeTone
            )}
          >
            {report?.status === "upgrade_now" ? (
              <AlertTriangle className="size-4" aria-hidden />
            ) : report?.status === "upgrade_soon" ? (
              <Activity className="size-4" aria-hidden />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-body-sm font-semibold text-ink">
                Supabase Plan Monitor &amp; Traffic Capacity
              </h2>
              {report && (
                <span
                  className={classNames(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold",
                    badgeTone
                  )}
                >
                  {report.status === "stay_free"
                    ? "Free Plan OK"
                    : report.status === "upgrade_soon"
                      ? "Plan Pro Upgrade Soon"
                      : "Upgrade to Pro Now"}
                </span>
              )}
            </div>
            <p className="mt-1 text-caption font-medium text-ink-soft">
              {loading && !report
                ? "Checking live DB & order load..."
                : report?.headline ?? error ?? "Capacity metrics unavailable."}
            </p>
            {report?.recommendation && (
              <p className="mt-1 text-[0.75rem] leading-relaxed text-muted">{report.recommendation}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-subtle px-3 text-caption font-medium text-ink transition-colors hover:bg-hair disabled:opacity-50"
        >
          <RefreshCw className={classNames("size-3", loading && "animate-spin")} aria-hidden />
          Re-check
        </button>
      </div>

      {report && (
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {report.triggers.map((t) => {
            const tone =
              t.state === "critical"
                ? "border-rose-200 bg-rose-50/50"
                : t.state === "warn"
                  ? "border-amber-200 bg-amber-50/50"
                  : "border-line/70 bg-page/60";
            const dot =
              t.state === "critical"
                ? "bg-rose-600"
                : t.state === "warn"
                  ? "bg-amber-500"
                  : "bg-emerald-600";
            return (
              <div key={t.id} className={classNames("rounded-xl border p-3", tone)}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">
                    {t.label}
                  </span>
                  <span className={classNames("size-2 rounded-full", dot)} aria-hidden />
                </div>
                <p className="mt-1.5 font-display text-body font-bold text-ink">{t.current}</p>
                <p className="mt-0.5 text-[0.6875rem] text-muted">
                  Free cap: {t.freeLimit} · {t.upgradeRule}
                </p>
                {t.pctUsed !== null && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line/60">
                    <div
                      className={classNames(
                        "h-full rounded-full transition-all",
                        t.state === "critical"
                          ? "bg-rose-600"
                          : t.state === "warn"
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                      )}
                      style={{ width: `${Math.max(4, t.pctUsed)}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {report && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-2.5 text-[0.6875rem] text-muted">
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 font-medium text-ink-soft">
              <ShieldCheck className="size-3.5 text-primary" aria-hidden />
              Active Rate Limits:
            </span>
            <span>{report.checkoutRatePolicy.guestOrderLimit}</span>
            <span>· {report.checkoutRatePolicy.signedInOrderLimit}</span>
            <span>· {report.checkoutRatePolicy.cartQuoteLimit}</span>
          </span>
          {report.metrics.telemetryMode === "basic_tables" && (
            <span className="inline-flex items-center gap-1 text-amber-800">
              <Server className="size-3" aria-hidden />
              Apply migration 000031 in Supabase SQL Editor for exact MB size &amp; phone/email rate rules
            </span>
          )}
        </div>
      )}
    </section>
  );
}
