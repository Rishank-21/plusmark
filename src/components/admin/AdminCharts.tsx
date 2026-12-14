"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { classNames } from "@/lib/format";
import { inr } from "@/lib/backend/admin";

export const CHART_PALETTE = [
  "#0f766e", // teal (primary)
  "#1d4ed8", // cobalt blue
  "#d97706", // warm amber
  "#7c3aed", // violet
  "#059669", // emerald
  "#db2777", // rose
  "#0284c7", // sky
  "#64748b" // slate
] as const;

export function ChartCard({
  title,
  subtitle,
  action,
  kpis,
  children,
  className
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  kpis?: { label: string; value: string; tone?: "default" | "good" | "warn" | "bad" }[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={classNames(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface shadow-[0_2px_8px_rgba(12,74,110,0.045)]",
        className
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2 bg-[var(--pm-paper-soft)]/50 px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h3 className="font-display text-body font-bold text-ink sm:text-[1.0625rem]">{title}</h3>
          {subtitle && <p className="mt-0.5 text-caption text-muted">{subtitle}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-1.5">{action}</div>}
      </header>
      <div className="pm-receipt-tear flex flex-1 flex-col p-4 sm:p-5">
        {kpis && kpis.length > 0 && (
          <dl className="mb-3 flex flex-wrap gap-2">
            {kpis.map((item) => (
              <div
                key={item.label}
                className={classNames(
                  "rounded-xl border border-dashed px-2.5 py-1.5 text-caption",
                  item.tone === "good"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : item.tone === "warn"
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : item.tone === "bad"
                        ? "border-red-200 bg-red-50 text-red-900"
                        : "border-[var(--pm-paper-border)] bg-[var(--pm-paper-soft)]/60 text-ink"
                )}
              >
                <dt className="inline text-muted">{item.label}: </dt>
                <dd className="tabular inline font-semibold">{item.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </section>
  );
}

export function ChartEmpty({ label = "No sales data in this period yet." }: { label?: string }) {
  return (
    <div className="flex min-h-[11rem] flex-col items-center justify-center rounded-xl border border-dashed border-line bg-subtle/25 px-4 py-8 text-center">
      <p className="text-body-sm font-medium text-muted">{label}</p>
      <p className="mt-1 text-caption text-muted/80">Charts populate automatically as orders, payments and stock movements arrive.</p>
    </div>
  );
}

export interface TrendPoint {
  label: string;
  revenueInr: number;
  netInr?: number;
  orders: number;
  units?: number;
  aovInr?: number;
  gstInr?: number;
  discountsInr?: number;
}

export function AreaTrendChart({
  data,
  mode = "revenue",
  emptyLabel
}: {
  data: TrendPoint[];
  mode?: "revenue" | "orders" | "aov";
  emptyLabel?: string;
}) {
  const gradId = useId().replace(/:/g, "");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const values = useMemo(
    () =>
      data.map((d) =>
        mode === "orders" ? d.orders : mode === "aov" ? d.aovInr ?? (d.orders > 0 ? d.revenueInr / d.orders : 0) : d.revenueInr
      ),
    [data, mode]
  );

  if (data.length === 0) {
    return <ChartEmpty label={emptyLabel} />;
  }

  const W = 680;
  const H = 220;
  const PAD_L = 56;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 30;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const maxVal = Math.max(1, ...values);
  const niceMax = niceCeiling(maxVal);

  const xFor = (i: number) =>
    data.length === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (data.length - 1)) * plotW;
  const yFor = (val: number) => PAD_T + plotH - (Math.max(0, val) / niceMax) * plotH;

  const points = values.map((v, i) => ({ x: xFor(i), y: yFor(v) }));
  const linePath =
    points.length === 1
      ? `M ${points[0].x - 16} ${points[0].y} L ${points[0].x + 16} ${points[0].y}`
      : points.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ");

  const areaPath =
    points.length === 1
      ? `M ${points[0].x - 16} ${PAD_T + plotH} L ${points[0].x - 16} ${points[0].y} L ${points[0].x + 16} ${points[0].y} L ${points[0].x + 16} ${PAD_T + plotH} Z`
      : `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${PAD_T + plotH} L ${points[0].x.toFixed(1)} ${PAD_T + plotH} Z`;

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const strokeColor = mode === "orders" ? "#1d4ed8" : mode === "aov" ? "#d97706" : "#0f766e";
  const activeIdx = hoverIdx !== null && data[hoverIdx] ? hoverIdx : data.length - 1;
  const active = data[activeIdx];
  const activeVal = values[activeIdx];

  const xStepLabel = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-subtle/50 px-3 py-2 text-caption">
        <span className="font-medium text-ink">
          {hoverIdx !== null ? active.label : `Latest (${active.label})`}
        </span>
        <div className="flex flex-wrap items-center gap-3 tabular">
          <span className="font-semibold text-ink">
            {mode === "orders" ? `${activeVal} order${activeVal === 1 ? "" : "s"}` : inr(activeVal)}
          </span>
          <span className="text-muted">{active.orders} orders</span>
          {active.units !== undefined && <span className="text-muted">{active.units} units</span>}
          {active.netInr !== undefined && mode === "revenue" && (
            <span className="text-emerald-800">Net {inr(active.netInr)}</span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label="Sales and orders trend chart"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {ticks.map((ratio) => {
          const val = niceMax * ratio;
          const y = yFor(val);
          return (
            <g key={ratio}>
              <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="currentColor" className="text-line/70" strokeDasharray={ratio === 0 ? undefined : "3 3"} />
              <text x={PAD_L - 8} y={y + 3.5} textAnchor="end" className="fill-muted text-[10px] tabular">
                {mode === "orders" ? Math.round(val) : compactInr(val)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradId})`} />
        <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

        {points.map((pt, i) => {
          const isActive = i === hoverIdx;
          const barW = data.length === 1 ? plotW : plotW / data.length;
          return (
            <g key={`${data[i].label}-${i}`} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
              <rect
                x={Math.max(PAD_L, pt.x - barW / 2)}
                y={PAD_T}
                width={barW}
                height={plotH}
                fill="transparent"
              />
              {isActive && (
                <line x1={pt.x} y1={PAD_T} x2={pt.x} y2={PAD_T + plotH} stroke={strokeColor} strokeOpacity="0.35" strokeDasharray="3 3" />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isActive ? 5 : data.length <= 20 ? 3.2 : 0}
                fill={isActive ? "#fff" : strokeColor}
                stroke={strokeColor}
                strokeWidth={isActive ? 2.5 : 1.5}
              />
              {(i % xStepLabel === 0 || i === data.length - 1) && (
                <text x={pt.x} y={H - 8} textAnchor="middle" className="fill-muted text-[10px] tabular">
                  {shortPeriod(data[i].label)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  sublabel?: string;
  color?: string;
}

export function DonutChart({
  slices,
  centerTitle,
  centerValue,
  valueFormatter = (n) => n.toLocaleString("en-IN"),
  emptyLabel
}: {
  slices: DonutSlice[];
  centerTitle: string;
  centerValue: string;
  valueFormatter?: (value: number) => string;
  emptyLabel?: string;
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const nonZero = slices.filter((s) => s.value > 0);
  const total = nonZero.reduce((sum, s) => sum + s.value, 0);

  if (total <= 0) {
    return <ChartEmpty label={emptyLabel} />;
  }

  const R = 54;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const active = nonZero.find((s) => s.id === hoverId) ?? null;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 140 140" className="size-full -rotate-90" role="img" aria-label={centerTitle}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="currentColor" strokeWidth="18" className="text-subtle" />
          {nonZero.map((s, i) => {
            const frac = s.value / total;
            const dash = Math.max(2, frac * C);
            const curOffset = offset;
            offset += frac * C;
            const color = s.color ?? CHART_PALETTE[i % CHART_PALETTE.length];
            const isHovered = s.id === hoverId;
            return (
              <circle
                key={s.id}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={color}
                strokeWidth={isHovered ? 22 : 18}
                strokeDasharray={`${dash} ${C}`}
                strokeDashoffset={-curOffset}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHoverId(s.id)}
                onMouseLeave={() => setHoverId(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="truncate text-[0.625rem] font-medium uppercase tracking-[0.08em] text-muted">
            {active ? active.label : centerTitle}
          </span>
          <span className="tabular mt-0.5 text-body-sm font-bold text-ink">
            {active ? valueFormatter(active.value) : centerValue}
          </span>
        </div>
      </div>

      <ul className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
        {nonZero.map((s, i) => {
          const pct = Math.round((s.value / total) * 100);
          const color = s.color ?? CHART_PALETTE[i % CHART_PALETTE.length];
          const isHovered = s.id === hoverId;
          return (
            <li
              key={s.id}
              onMouseEnter={() => setHoverId(s.id)}
              onMouseLeave={() => setHoverId(null)}
              className={classNames(
                "flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-caption transition-colors",
                isHovered ? "bg-subtle" : "hover:bg-subtle/60"
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                <span className="truncate font-medium text-ink">{s.label}</span>
                {s.sublabel && <span className="hidden truncate text-muted sm:inline">· {s.sublabel}</span>}
              </span>
              <span className="tabular shrink-0 font-semibold text-ink">
                {valueFormatter(s.value)} <span className="font-normal text-muted">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface BarItem {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  meta?: string;
  color?: string;
}

export function HorizontalBarsChart({
  items,
  emptyLabel
}: {
  items: BarItem[];
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return <ChartEmpty label={emptyLabel} />;
  }
  const max = Math.max(1, ...items.map((x) => x.value));

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item, idx) => {
        const widthPct = Math.max(3, Math.round((item.value / max) * 100));
        const color = item.color ?? CHART_PALETTE[idx % CHART_PALETTE.length];
        return (
          <li key={item.id} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-caption">
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="tabular w-4 shrink-0 text-[0.6875rem] font-semibold text-muted">{idx + 1}</span>
                <span className="truncate font-medium text-ink">{item.label}</span>
                {item.meta && <span className="hidden shrink-0 text-muted sm:inline">· {item.meta}</span>}
              </div>
              <span className="tabular shrink-0 font-semibold text-ink">{item.displayValue}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${widthPct}%`, backgroundColor: color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function FunnelChart({
  stages,
  footnotes
}: {
  stages: { label: string; count: number; color: string }[];
  footnotes?: { label: string; value: string; tone?: "default" | "warn" | "bad" }[];
}) {
  const top = Math.max(1, stages[0]?.count ?? 0);

  if (stages.every((s) => s.count === 0)) {
    return <ChartEmpty label="No order funnel activity in this date range." />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2.5">
        {stages.map((stage) => {
          const pct = Math.round((stage.count / top) * 100);
          return (
            <div key={stage.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-3">
              <span className="truncate text-caption font-medium text-ink">{stage.label}</span>
              <div className="h-6 w-full overflow-hidden rounded-lg bg-subtle/70">
                <div
                  className="flex h-full items-center rounded-lg px-2 text-[0.6875rem] font-semibold text-white transition-all duration-300"
                  style={{ width: `${Math.max(stage.count > 0 ? 12 : 0, pct)}%`, backgroundColor: stage.color }}
                >
                  {stage.count > 0 && `${pct}%`}
                </div>
              </div>
              <span className="tabular text-right text-caption font-semibold text-ink">
                {stage.count.toLocaleString("en-IN")}
              </span>
            </div>
          );
        })}
      </div>

      {footnotes && footnotes.length > 0 && (
        <dl className="grid grid-cols-2 gap-2 border-t border-line/70 pt-3 sm:grid-cols-4">
          {footnotes.map((note) => (
            <div
              key={note.label}
              className={classNames(
                "rounded-xl px-2.5 py-2",
                note.tone === "bad"
                  ? "bg-red-50 text-red-900"
                  : note.tone === "warn"
                    ? "bg-amber-50 text-amber-900"
                    : "bg-subtle/60 text-ink"
              )}
            >
              <dt className="text-[0.6875rem] text-muted">{note.label}</dt>
              <dd className="tabular mt-0.5 text-caption font-semibold">{note.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function TimePatternHeatmap({
  cells
}: {
  cells: { weekday_1_mon: number; hour_ist: number; orders: number; revenue_inr: number }[];
}) {
  const [active, setActive] = useState<{ day: string; hour: number; orders: number; rev: number } | null>(null);

  if (cells.length === 0) {
    return <ChartEmpty label="Order timing patterns will appear once orders come in." />;
  }

  const lookup = new Map<string, { orders: number; rev: number }>();
  let maxOrders = 1;
  for (const c of cells) {
    const key = `${c.weekday_1_mon}-${c.hour_ist}`;
    const orders = Number(c.orders ?? 0);
    const rev = Number(c.revenue_inr ?? 0);
    lookup.set(key, { orders, rev });
    if (orders > maxOrders) maxOrders = orders;
  }

  const hours = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-caption text-muted">
        <span>IST (Asia/Kolkata) order intensity</span>
        <span className="font-medium text-ink">
          {active ? `${active.day} ${String(active.hour).padStart(2, "0")}:00 — ${active.orders} orders (${inr(active.rev)})` : "Hover a square for details"}
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="min-w-[34rem]">
          <div className="mb-1 grid grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-1 text-[0.625rem] text-muted tabular">
            <span />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="text-center">
                {hours.includes(h) ? h : ""}
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-1">
            {WEEKDAYS.map((day, dIdx) => {
              const weekdayNum = dIdx + 1;
              return (
                <div key={day} className="grid grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] items-center gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">{day}</span>
                  {Array.from({ length: 24 }, (_, hour) => {
                    const cell = lookup.get(`${weekdayNum}-${hour}`);
                    const count = cell?.orders ?? 0;
                    const intensity = count === 0 ? 0 : Math.ceil((count / maxOrders) * 4);
                    const cls =
                      intensity === 0
                        ? "bg-subtle/75"
                        : intensity === 1
                          ? "bg-teal-200"
                          : intensity === 2
                            ? "bg-teal-400"
                            : intensity === 3
                              ? "bg-teal-600"
                              : "bg-teal-800";
                    return (
                      <button
                        key={hour}
                        type="button"
                        onMouseEnter={() => setActive({ day, hour, orders: count, rev: cell?.rev ?? 0 })}
                        onFocus={() => setActive({ day, hour, orders: count, rev: cell?.rev ?? 0 })}
                        aria-label={`${day} ${hour}:00 IST: ${count} orders`}
                        className={classNames("h-4 w-full rounded-[3px] transition-transform hover:scale-110 focus:outline-none focus:ring-1 focus:ring-primary", cls)}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 text-[0.6875rem] text-muted">
        <span>Less</span>
        <span className="size-3 rounded-[2px] bg-subtle/75" />
        <span className="size-3 rounded-[2px] bg-teal-200" />
        <span className="size-3 rounded-[2px] bg-teal-400" />
        <span className="size-3 rounded-[2px] bg-teal-600" />
        <span className="size-3 rounded-[2px] bg-teal-800" />
        <span>More</span>
      </div>
    </div>
  );
}

function niceCeiling(maxVal: number): number {
  const mag = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const norm = maxVal / mag;
  if (norm <= 1.2) return 1.2 * mag;
  if (norm <= 2) return 2 * mag;
  if (norm <= 5) return 5 * mag;
  return 10 * mag;
}

function compactInr(value: number): string {
  if (value === 0) return "₹0";
  if (value >= 100_000) return `₹${(value / 100_000).toFixed(1)}L`;
  if (value >= 1_000) return `₹${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  return `₹${Math.round(value)}`;
}

function shortPeriod(period: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(period)) {
    const [, m, d] = period.split("-");
    return `${d}/${m}`;
  }
  return period;
}
