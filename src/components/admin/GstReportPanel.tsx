"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, FileSpreadsheet, RotateCcw, Search } from "lucide-react";
import { ErrorLine, Loading, Pill, SimpleTable } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { downloadText, inr, rpc } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import {
  b2bGstr1Csv,
  buildB2bGstr1,
  buildGstExcelWorkbook,
  buildHsnSkuSummary,
  buildStateSummary,
  computeGstTotals,
  creditNotesCsv,
  enrichCreditNotes,
  enrichGstLines,
  filterCreditNotes,
  filterGstLines,
  hsnSkuSummaryCsv,
  salesRegisterCsv,
  stateSummaryCsv,
  type GstDetailedRpcPayload,
  type GstFilters
} from "@/lib/gst-report";

type GstTab = "register" | "state" | "sku" | "b2b" | "credit_notes";

const TABS: { id: GstTab; label: string }[] = [
  { id: "register", label: "Sales Register (Line Items)" },
  { id: "state", label: "State-wise (Table 7 B2CS)" },
  { id: "sku", label: "SKU & HSN (Table 12)" },
  { id: "b2b", label: "B2B Invoices (Table 4A)" },
  { id: "credit_notes", label: "Credit Notes / Cancelled" }
];

const DEFAULT_FILTERS: GstFilters = {
  state: "",
  sku: "",
  skuSearch: "",
  supplyType: "all",
  taxType: "all",
  gstRate: "",
  includeShipping: true
};

export function GstReportPanel({ from, to, reloadNonce = 0 }: { from: string; to: string; reloadNonce?: number }) {
  const [payload, setPayload] = useState<GstDetailedRpcPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<GstTab>("register");
  const [includePlaced, setIncludePlaced] = useState(false);
  const [filters, setFilters] = useState<GstFilters>(DEFAULT_FILTERS);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const p_from = new Date(`${from}T00:00:00+05:30`).toISOString();
      const p_to = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();
      const res = await rpc<GstDetailedRpcPayload>("report_gst_detailed", {
        p_from,
        p_to,
        p_include_placed: includePlaced
      });
      setPayload(res);
    } catch (e) {
      setError((e as Error).message || "Could not load GST report.");
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [from, to, includePlaced]);

  useEffect(() => {
    void load();
  }, [load, reloadNonce]);

  const enrichedLines = useMemo(() => (payload ? enrichGstLines(payload) : []), [payload]);
  const enrichedCredits = useMemo(() => (payload ? enrichCreditNotes(payload) : []), [payload]);

  // Options built from full period so State & SKU dropdowns always remain selectable
  const stateOptions = useMemo(() => {
    const counts = new Map<string, { pos: string; name: string; code: string; orders: Set<string> }>();
    for (const l of enrichedLines) {
      let entry = counts.get(l.place_of_supply);
      if (!entry) {
        entry = { pos: l.place_of_supply, name: l.state_name, code: l.state_code, orders: new Set() };
        counts.set(l.place_of_supply, entry);
      }
      entry.orders.add(l.order_id);
    }
    for (const n of enrichedCredits) {
      if (!counts.has(n.place_of_supply)) {
        counts.set(n.place_of_supply, { pos: n.place_of_supply, name: n.state_name, code: n.state_code, orders: new Set() });
      }
    }
    return [...counts.values()]
      .map((e) => ({ pos: e.pos, label: e.pos, orderCount: e.orders.size }))
      .sort((a, b) => a.pos.localeCompare(b.pos));
  }, [enrichedLines, enrichedCredits]);

  const skuOptions = useMemo(() => {
    const map = new Map<string, { sku: string; label: string; qty: number }>();
    for (const l of enrichedLines) {
      let entry = map.get(l.sku);
      if (!entry) {
        const shortName = l.item_name.length > 36 ? `${l.item_name.slice(0, 36)}…` : l.item_name;
        entry = { sku: l.sku, label: `${l.sku} — ${shortName}`, qty: 0 };
        map.set(l.sku, entry);
      }
      entry.qty += l.quantity;
    }
    return [...map.values()].sort((a, b) => b.qty - a.qty || a.sku.localeCompare(b.sku));
  }, [enrichedLines]);

  const rateOptions = useMemo(() => {
    const rates = new Set<number>();
    for (const l of enrichedLines) rates.add(l.gst_rate);
    return [...rates].sort((a, b) => a - b);
  }, [enrichedLines]);

  const filteredLines = useMemo(() => filterGstLines(enrichedLines, filters), [enrichedLines, filters]);
  const filteredCredits = useMemo(() => filterCreditNotes(enrichedCredits, filters), [enrichedCredits, filters]);
  const stateSummary = useMemo(() => buildStateSummary(filteredLines), [filteredLines]);
  const hsnSkuSummary = useMemo(() => buildHsnSkuSummary(filteredLines), [filteredLines]);
  const b2bRows = useMemo(() => buildB2bGstr1(filteredLines), [filteredLines]);
  const totals = useMemo(() => computeGstTotals(filteredLines), [filteredLines]);

  const filterSlug = useMemo(() => {
    const parts = [`${from}-to-${to}`];
    if (filters.state) parts.push(filters.state.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
    if (filters.sku) parts.push(filters.sku.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
    if (filters.supplyType !== "all") parts.push(filters.supplyType.toLowerCase());
    if (filters.taxType !== "all") parts.push(filters.taxType.toLowerCase());
    if (filters.gstRate !== "") parts.push(`gst${filters.gstRate}`);
    return parts.join("_");
  }, [from, to, filters]);

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (filters.state) parts.push(`State=${filters.state}`);
    if (filters.sku) parts.push(`SKU=${filters.sku}`);
    if (filters.skuSearch.trim()) parts.push(`Search=${filters.skuSearch.trim()}`);
    if (filters.supplyType !== "all") parts.push(`Supply=${filters.supplyType}`);
    if (filters.taxType !== "all") parts.push(`Tax=${filters.taxType}`);
    if (filters.gstRate !== "") parts.push(`Rate=${filters.gstRate}%`);
    if (!filters.includeShipping) parts.push("ExclShipping");
    if (includePlaced) parts.push("InclPlaced");
    return parts.length > 0 ? parts.join(", ") : "None (All eligible orders)";
  }, [filters, includePlaced]);

  const hasActiveFilter =
    Boolean(filters.state) ||
    Boolean(filters.sku) ||
    Boolean(filters.skuSearch.trim()) ||
    filters.supplyType !== "all" ||
    filters.taxType !== "all" ||
    filters.gstRate !== "" ||
    !filters.includeShipping ||
    includePlaced;

  const downloadCsv = (which: GstTab) => {
    if (which === "register") downloadText(`gst-sales-register_${filterSlug}.csv`, salesRegisterCsv(filteredLines), "text/csv;charset=utf-8");
    if (which === "state") downloadText(`gst-state-summary-b2cs_${filterSlug}.csv`, stateSummaryCsv(stateSummary), "text/csv;charset=utf-8");
    if (which === "sku") downloadText(`gst-hsn-sku-summary-t12_${filterSlug}.csv`, hsnSkuSummaryCsv(hsnSkuSummary), "text/csv;charset=utf-8");
    if (which === "b2b") downloadText(`gst-b2b-gstr1-t4a_${filterSlug}.csv`, b2bGstr1Csv(b2bRows), "text/csv;charset=utf-8");
    if (which === "credit_notes") downloadText(`gst-credit-notes-cancelled_${filterSlug}.csv`, creditNotesCsv(filteredCredits), "text/csv;charset=utf-8");
  };

  const downloadExcelPack = () => {
    if (!payload) return;
    const xml = buildGstExcelWorkbook({
      seller: payload.seller,
      from,
      to,
      filterSummary: filterSummaryText,
      lines: filteredLines,
      stateSummary,
      hsnSkuSummary,
      b2bRows,
      creditNotes: filteredCredits
    });
    downloadText(`plusmark-gst-gstr1-report_${filterSlug}.xls`, xml, "application/vnd.ms-excel;charset=utf-8");
  };

  if (error) return <ErrorLine message={error} onRetry={load} />;
  if (loading && !payload) return <Loading what="Building GST report (State, SKU & HSN)" />;

  const seller = payload?.seller;

  return (
    <div className="flex flex-col gap-4">
      {seller && !seller.gstin && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-caption text-amber-900">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            Seller GSTIN is not set yet (currently showing <strong>{seller.state}</strong> as seller state). Add your GSTIN for complete GSTR-1 headers.
          </span>
          <Link href="/admin/settings?tab=general" className="font-semibold underline underline-offset-4">
            Open Store &amp; Billing Settings →
          </Link>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-line/70 bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-body-sm font-bold text-ink">GST Filters &amp; Format Downloads</h2>
            <p className="text-caption text-muted">
              Seller: <strong className="text-ink">{seller?.name ?? "Plusmark"}</strong> ({seller?.state ?? "Gujarat"}) ·{" "}
              {seller?.gstin ? `GSTIN ${seller.gstin}` : "GSTIN unset"} · Filtered lines: <strong className="text-ink">{filteredLines.length}</strong>
            </p>
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setFilters(DEFAULT_FILTERS);
                setIncludePlaced(false);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-subtle px-3 py-1 text-caption font-medium text-ink hover:bg-hair"
            >
              <RotateCcw className="size-3" aria-hidden />
              Reset filters
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-caption font-medium text-ink-soft">State (Place of Supply)</span>
            <select
              value={filters.state}
              onChange={(e) => setFilters((c) => ({ ...c, state: e.target.value }))}
              className="h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-body-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All states ({stateOptions.length})</option>
              {stateOptions.map((st) => (
                <option key={st.pos} value={st.pos}>
                  {st.label} ({st.orderCount})
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-caption font-medium text-ink-soft">SKU</span>
            <select
              value={filters.sku}
              onChange={(e) => setFilters((c) => ({ ...c, sku: e.target.value }))}
              className="h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-body-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All SKUs ({skuOptions.length})</option>
              {skuOptions.map((s) => (
                <option key={s.sku} value={s.sku}>
                  {s.label} ({s.qty})
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-caption font-medium text-ink-soft">Supply Type</span>
            <select
              value={filters.supplyType}
              onChange={(e) => setFilters((c) => ({ ...c, supplyType: e.target.value as GstFilters["supplyType"] }))}
              className="h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-body-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="all">All (B2B + B2C)</option>
              <option value="B2B">B2B (With GSTIN)</option>
              <option value="B2C">B2C (Consumers)</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-caption font-medium text-ink-soft">Tax Split</span>
            <select
              value={filters.taxType}
              onChange={(e) => setFilters((c) => ({ ...c, taxType: e.target.value as GstFilters["taxType"] }))}
              className="h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-body-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="all">All (Intra + Inter)</option>
              <option value="INTRA">Intra-state (CGST + SGST)</option>
              <option value="INTER">Inter-state (IGST)</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-caption font-medium text-ink-soft">GST Rate</span>
            <select
              value={filters.gstRate}
              onChange={(e) => setFilters((c) => ({ ...c, gstRate: e.target.value }))}
              className="h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-body-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All rates</option>
              {rateOptions.map((rt) => (
                <option key={rt} value={String(rt)}>
                  {rt}%
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="text"
                value={filters.skuSearch}
                onChange={(e) => setFilters((c) => ({ ...c, skuSearch: e.target.value }))}
                placeholder="Search SKU, HSN, product, invoice..."
                className="h-9 w-64 rounded-full border border-line-strong bg-surface pl-8 pr-3 text-caption text-ink placeholder:text-muted focus:border-primary focus:outline-none"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-caption text-ink-soft">
              <input
                type="checkbox"
                checked={filters.includeShipping}
                onChange={(e) => setFilters((c) => ({ ...c, includeShipping: e.target.checked }))}
                className="size-3.5 rounded border-line-strong accent-ink"
              />
              Include freight (HSN 9965)
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-caption text-ink-soft">
              <input
                type="checkbox"
                checked={includePlaced}
                onChange={(e) => setIncludePlaced(e.target.checked)}
                className="size-3.5 rounded border-line-strong accent-ink"
              />
              Include &ldquo;placed&rdquo; orders
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              className="rounded-full"
              disabled={!payload || (filteredLines.length === 0 && filteredCredits.length === 0)}
              onClick={downloadExcelPack}
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              Download All 5 GST Tabs (.xls)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
              disabled={tab === "credit_notes" ? filteredCredits.length === 0 : filteredLines.length === 0}
              onClick={() => downloadCsv(tab)}
            >
              <Download className="size-3.5" aria-hidden />
              Current Tab (.csv)
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiMini label="Taxable Value" value={inr(totals.taxable_inr)} sub={`${totals.orders} orders`} />
        <KpiMini label="CGST" value={inr(totals.cgst_inr)} sub="Intra-state" />
        <KpiMini label="SGST / UTGST" value={inr(totals.sgst_inr)} sub="Intra-state" />
        <KpiMini label="IGST" value={inr(totals.igst_inr)} sub="Inter-state" />
        <KpiMini label="Total GST" value={inr(totals.total_gst_inr)} sub={`${totals.states} states · ${totals.skus} SKUs`} />
        <KpiMini label="Invoice Total" value={inr(totals.total_value_inr)} sub={`${totals.qty} units`} />
      </div>

      {/* Quick Direct Format CSV Strip */}
      <div className="flex flex-wrap items-center gap-2 text-caption">
        <span className="font-medium text-muted">Quick CA CSVs:</span>
        <button
          type="button"
          disabled={stateSummary.length === 0}
          onClick={() => downloadCsv("state")}
          className="rounded-full bg-surface px-3 py-1 font-medium text-ink ring-1 ring-line transition-colors hover:bg-subtle disabled:opacity-40"
        >
          State-wise B2CS ({stateSummary.length})
        </button>
        <button
          type="button"
          disabled={hsnSkuSummary.length === 0}
          onClick={() => downloadCsv("sku")}
          className="rounded-full bg-surface px-3 py-1 font-medium text-ink ring-1 ring-line transition-colors hover:bg-subtle disabled:opacity-40"
        >
          SKU &amp; HSN T12 ({hsnSkuSummary.length})
        </button>
        <button
          type="button"
          disabled={b2bRows.length === 0}
          onClick={() => downloadCsv("b2b")}
          className="rounded-full bg-surface px-3 py-1 font-medium text-ink ring-1 ring-line transition-colors hover:bg-subtle disabled:opacity-40"
        >
          B2B GSTR-1 T4A ({b2bRows.length})
        </button>
        <button
          type="button"
          disabled={filteredCredits.length === 0}
          onClick={() => downloadCsv("credit_notes")}
          className="rounded-full bg-surface px-3 py-1 font-medium text-ink ring-1 ring-line transition-colors hover:bg-subtle disabled:opacity-40"
        >
          Credit Notes ({filteredCredits.length})
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="rounded-2xl border border-line/70 bg-surface p-3">
        <div className="mb-3 flex flex-wrap gap-1.5 border-b border-line/60 pb-3" role="tablist" aria-label="GST report tables">
          {TABS.map((t) => {
            const count =
              t.id === "register"
                ? filteredLines.length
                : t.id === "state"
                  ? stateSummary.length
                  : t.id === "sku"
                    ? hsnSkuSummary.length
                    : t.id === "b2b"
                      ? b2bRows.length
                      : filteredCredits.length;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={classNames(
                  "h-8 rounded-full px-3.5 text-caption font-medium transition-colors",
                  tab === t.id ? "bg-ink text-page" : "bg-subtle/60 text-ink-soft hover:bg-subtle hover:text-ink"
                )}
              >
                {t.label} <span className="ml-1 opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {tab === "register" && (
          <SimpleTable
            head={[
              "Invoice No.", "Date", "Type", "Buyer / GSTIN", "Place of Supply",
              "SKU", "HSN", "Qty", "Taxable", "GST %", "IGST", "CGST", "SGST", "Total"
            ]}
            empty="No GST records match these filters."
            rows={filteredLines.map((l) => [
              <span key="inv" className="whitespace-nowrap font-mono text-caption font-semibold">{l.invoice_number}</span>,
              <span key="dt" className="tabular whitespace-nowrap text-caption">{l.invoice_date}</span>,
              <Pill key="tp" tone={l.supply_type === "B2B" ? "blue" : "grey"}>{l.supply_type}</Pill>,
              <div key="by" className="min-w-[9rem]">
                <div className="truncate text-caption font-medium text-ink">{l.recipient_name}</div>
                {l.buyer_gstin && <div className="font-mono text-[0.6875rem] text-muted">{l.buyer_gstin}</div>}
              </div>,
              <span key="pos" className="whitespace-nowrap text-caption">{l.place_of_supply}</span>,
              <span key="sku" className="whitespace-nowrap font-mono text-caption">{l.sku}</span>,
              <span key="hsn" className="whitespace-nowrap font-mono text-caption text-muted">{l.hsn_code || "—"}</span>,
              <span key="qty" className="tabular">{l.quantity}</span>,
              <span key="tx" className="tabular whitespace-nowrap">{inr(l.taxable_inr)}</span>,
              <span key="rt" className="tabular whitespace-nowrap">{l.gst_rate}%</span>,
              <span key="ig" className="tabular whitespace-nowrap">{l.igst_inr > 0 ? inr(l.igst_inr) : "—"}</span>,
              <span key="cg" className="tabular whitespace-nowrap">{l.cgst_inr > 0 ? inr(l.cgst_inr) : "—"}</span>,
              <span key="sg" className="tabular whitespace-nowrap">{l.sgst_inr > 0 ? inr(l.sgst_inr) : "—"}</span>,
              <span key="tot" className="tabular whitespace-nowrap font-semibold">{inr(l.line_total_inr)}</span>
            ])}
          />
        )}

        {tab === "state" && (
          <SimpleTable
            head={[
              "Place of Supply", "Tax Type", "GST %", "Orders", "Qty",
              "Taxable Value", "IGST", "CGST", "SGST/UTGST", "Total GST", "Total Value"
            ]}
            empty="No state summary rows match these filters."
            rows={stateSummary.map((r) => [
              <span key="pos" className="whitespace-nowrap font-medium">{r.place_of_supply}</span>,
              <Pill key="tt" tone={r.tax_type === "IGST" ? "amber" : "green"}>{r.tax_type}</Pill>,
              <span key="rt" className="tabular">{r.gst_rate}%</span>,
              <span key="ord" className="tabular">{r.orders}</span>,
              <span key="qty" className="tabular">{r.qty}</span>,
              <span key="tx" className="tabular whitespace-nowrap">{inr(r.taxable_inr)}</span>,
              <span key="ig" className="tabular whitespace-nowrap">{r.igst_inr > 0 ? inr(r.igst_inr) : "—"}</span>,
              <span key="cg" className="tabular whitespace-nowrap">{r.cgst_inr > 0 ? inr(r.cgst_inr) : "—"}</span>,
              <span key="sg" className="tabular whitespace-nowrap">{r.sgst_inr > 0 ? inr(r.sgst_inr) : "—"}</span>,
              <span key="tg" className="tabular whitespace-nowrap font-medium">{inr(r.total_gst_inr)}</span>,
              <span key="tv" className="tabular whitespace-nowrap font-semibold">{inr(r.total_value_inr)}</span>
            ])}
          />
        )}

        {tab === "sku" && (
          <SimpleTable
            head={[
              "SKU", "HSN/SAC", "Description", "UQC", "GST %", "Qty", "Orders", "States",
              "Taxable Value", "IGST", "CGST", "SGST", "Total GST", "Total Value"
            ]}
            empty="No SKU / HSN rows match these filters."
            rows={hsnSkuSummary.map((r) => [
              <span key="sku" className="whitespace-nowrap font-mono text-caption font-semibold">{r.sku}</span>,
              <span key="hsn" className="whitespace-nowrap font-mono text-caption text-muted">{r.hsn_code || "—"}</span>,
              <span key="ds" className="max-w-[14rem] truncate text-caption">{r.description}</span>,
              <span key="uq" className="text-caption text-muted">{r.uqc}</span>,
              <span key="rt" className="tabular">{r.gst_rate}%</span>,
              <span key="qty" className="tabular">{r.qty}</span>,
              <span key="ord" className="tabular">{r.orders}</span>,
              <span key="st" className="tabular">{r.states_count}</span>,
              <span key="tx" className="tabular whitespace-nowrap">{inr(r.taxable_inr)}</span>,
              <span key="ig" className="tabular whitespace-nowrap">{r.igst_inr > 0 ? inr(r.igst_inr) : "—"}</span>,
              <span key="cg" className="tabular whitespace-nowrap">{r.cgst_inr > 0 ? inr(r.cgst_inr) : "—"}</span>,
              <span key="sg" className="tabular whitespace-nowrap">{r.sgst_inr > 0 ? inr(r.sgst_inr) : "—"}</span>,
              <span key="tg" className="tabular whitespace-nowrap font-medium">{inr(r.total_gst_inr)}</span>,
              <span key="tv" className="tabular whitespace-nowrap font-semibold">{inr(r.total_value_inr)}</span>
            ])}
          />
        )}

        {tab === "b2b" && (
          <SimpleTable
            head={[
              "GSTIN/UIN", "Receiver Name", "Invoice No.", "Invoice Date",
              "Place of Supply", "Rate %", "Taxable Value", "Invoice Value"
            ]}
            empty="No B2B invoices (with buyer GSTIN) match these filters."
            rows={b2bRows.map((r) => [
              <span key="g" className="whitespace-nowrap font-mono text-caption font-semibold">{r.gstin}</span>,
              <span key="rn" className="text-caption">{r.receiver_name}</span>,
              <span key="in" className="whitespace-nowrap font-mono text-caption">{r.invoice_number}</span>,
              <span key="id" className="whitespace-nowrap text-caption">{r.invoice_date_gstr}</span>,
              <span key="ps" className="whitespace-nowrap text-caption">{r.place_of_supply}</span>,
              <span key="rt" className="tabular">{r.rate}%</span>,
              <span key="tv" className="tabular whitespace-nowrap">{inr(r.taxable_value)}</span>,
              <span key="iv" className="tabular whitespace-nowrap font-semibold">{inr(r.invoice_value)}</span>
            ])}
          />
        )}

        {tab === "credit_notes" && (
          <SimpleTable
            head={[
              "Type", "Date", "Invoice / Order", "Recipient", "Place of Supply",
              "SKUs", "Taxable", "GST", "Order Value", "Refunded"
            ]}
            empty="No cancelled or refunded orders match these filters."
            rows={filteredCredits.map((n) => [
              <Pill key="nt" tone={n.refunded_inr > 0 ? "amber" : "red"}>{n.note_type}</Pill>,
              <span key="dt" className="tabular whitespace-nowrap text-caption">{n.note_date}</span>,
              <span key="in" className="whitespace-nowrap font-mono text-caption">{n.invoice_number}</span>,
              <span key="rn" className="text-caption">{n.recipient_name}</span>,
              <span key="ps" className="whitespace-nowrap text-caption">{n.place_of_supply}</span>,
              <span key="sk" className="max-w-[10rem] truncate font-mono text-[0.6875rem] text-muted">{n.skus || "—"}</span>,
              <span key="tx" className="tabular whitespace-nowrap">{inr(n.taxable_inr)}</span>,
              <span key="gs" className="tabular whitespace-nowrap">{inr(n.gst_inr)}</span>,
              <span key="ov" className="tabular whitespace-nowrap text-muted line-through">{inr(n.total_inr)}</span>,
              <span key="rf" className="tabular whitespace-nowrap font-semibold">{inr(n.refunded_inr)}</span>
            ])}
          />
        )}
      </div>
    </div>
  );
}

function KpiMini({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-line/70 bg-surface px-3.5 py-3">
      <div className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">{label}</div>
      <div className="tabular mt-1 text-body font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-[0.6875rem] text-muted">{sub}</div>
    </div>
  );
}
