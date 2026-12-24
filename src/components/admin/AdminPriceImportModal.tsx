"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { db, inr } from "@/lib/backend/admin";
import { GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
import { useToast } from "@/state/toast";

interface ProductUpdatePreview {
  productId: string;
  productSlug: string;
  productName: string;
  changedFields: string[];
}

interface VariantUpdatePreview {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  oldSku?: string;
  sku: string;
  oldVariantTitle?: string;
  variantTitle: string;
  newSize?: string | null;
  sheetRow: number;
  oldPriceInr: number | null;
  newPriceInr: number | null;
  oldMrpInr: number | null;
  newMrpInr: number | null;
  oldStock: number;
  newStock: number;
  oldAvailable?: boolean;
  newAvailable?: boolean;
  oldWeightG: number | null;
  newWeightG: number | null;
  oldLengthCm?: number | null;
  newLengthCm?: number | null;
  oldBreadthCm?: number | null;
  newBreadthCm?: number | null;
  oldHeightCm?: number | null;
  newHeightCm?: number | null;
}

interface NewVariantPreview {
  productSlug: string;
  productName: string;
  sku: string;
  size: string;
  priceInr: number | null;
  stock: number;
}

interface NewProductPreview {
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string | null;
  variantCount: number;
}

interface CatalogImportPreviewResponse {
  ok: boolean;
  format?: "full-catalog" | "pricing-only";
  sheetName?: string;
  totalRows?: number;
  productUpdateCount?: number;
  variantUpdateCount?: number;
  newVariantCount?: number;
  newProductCount?: number;
  unchangedCount?: number;
  skippedPackRows?: number;
  warningCount?: number;
  warningsPreview?: { row: number; reason: string; preview: string }[];
  productUpdates?: ProductUpdatePreview[];
  variantUpdates?: VariantUpdatePreview[];
  newVariants?: NewVariantPreview[];
  newProducts?: NewProductPreview[];
  error?: string;
}

export interface ExportSkuRow {
  sku: string;
  productSlug: string;
  productName: string;
  seriesId: string;
  size: string;
  priceInr: number | null;
  mrpInr: number | null;
}

export interface CatalogExportFilterParams {
  category?: string;
  status?: string;
  search?: string;
  template?: "blank";
}

function csvEscape(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function downloadArrangedCatalogXlsx(filters?: CatalogExportFilterParams): Promise<string> {
  const { data: sess } = await db().auth.getSession();
  const token = sess.session?.access_token;
  if (!token) throw new Error("Sign in as an administrator first.");

  const qs = new URLSearchParams();
  if (filters?.template === "blank") qs.set("template", "blank");
  if (filters?.category) qs.set("category", filters.category);
  if (filters?.status && filters.status !== "active" && filters.status !== "archived") {
    qs.set("status", filters.status);
  }
  if (filters?.search?.trim()) qs.set("q", filters.search.trim());

  const query = qs.toString();
  const res = await fetch(`/api/admin/export-catalog${query ? `?${query}` : ""}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error ?? "Could not export catalog Excel file.");
  }

  const blob = await res.blob();
  const disp = res.headers.get("Content-Disposition") ?? "";
  const match = /filename="([^"]+)"/i.exec(disp);
  const filename = match?.[1] ?? `plusmark-catalog-${new Date().toISOString().slice(0, 10)}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}

export function AdminPriceImportModal({
  open,
  onClose,
  onApplied,
  exportRows,
  activeFilters
}: {
  open: boolean;
  onClose: () => void;
  onApplied: () => void;
  exportRows: ExportSkuRow[];
  activeFilters?: CatalogExportFilterParams;
}) {
  const toast = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CatalogImportPreviewResponse | null>(null);
  const [busy, setBusy] = useState<"preview" | "apply" | "export" | null>(null);

  const hasFilter = Boolean(
    activeFilters?.category ||
      (activeFilters?.status && activeFilters.status !== "active") ||
      activeFilters?.search?.trim()
  );

  const resetAndClose = () => {
    if (busy) return;
    setSelectedFile(null);
    setPreview(null);
    onClose();
  };

  const handleExportXlsx = async (mode: "full" | "filtered" | "blank") => {
    setBusy("export");
    try {
      const params =
        mode === "blank"
          ? { template: "blank" as const }
          : mode === "filtered"
            ? activeFilters
            : undefined;
      const fname = await downloadArrangedCatalogXlsx(params);
      toast.push(`Downloaded ${fname}`, "success");
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const downloadTemplateCsv = () => {
    const header = ["sku", "product_slug", "product_name", "series", "size", "price_with_gst", "mrp"];
    const lines = [
      header.join(","),
      ...exportRows.map((r) =>
        [r.sku, r.productSlug, r.productName, r.seriesId, r.size, r.priceInr ?? "", r.mrpInr ?? ""]
          .map(csvEscape)
          .join(",")
      )
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `plusmark-sku-prices-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runImportRequest = async (file: File, mode: "preview" | "apply") => {
    setBusy(mode);
    try {
      const { data: sess } = await db().auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        toast.push("Sign in as an administrator first.", "error");
        return;
      }
      const fd = new FormData();
      fd.set("file", file);
      fd.set("mode", mode);
      const res = await fetch("/api/admin/import-catalog", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const json = (await res.json().catch(() => ({}))) as CatalogImportPreviewResponse;
      if (!res.ok || !json.ok) {
        toast.push(json.error ?? "Could not process spreadsheet.", "error");
        if (mode === "preview") setPreview(null);
        return;
      }
      setPreview(json);
      if (mode === "apply") {
        const appliedTotal =
          (json.productUpdateCount ?? 0) +
          (json.variantUpdateCount ?? 0) +
          (json.newVariantCount ?? 0) +
          (json.newProductCount ?? 0);
        toast.push(`Applied ${appliedTotal} catalog updates cleanly.`, "success");
        onApplied();
        resetAndClose();
      }
    } catch {
      toast.push("Network error reading spreadsheet.", "error");
    } finally {
      setBusy(null);
    }
  };

  const onFileChosen = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    void runImportRequest(file, "preview");
  };

  const totalPendingChanges = preview
    ? (preview.productUpdateCount ?? 0) +
      (preview.variantUpdateCount ?? 0) +
      (preview.newVariantCount ?? 0) +
      (preview.newProductCount ?? 0)
    : 0;

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Catalog & Pricing Excel Import / Export"
      description="Export your color-coded, filterable Catalog (.xlsx) grouped by Series -> Category -> Size -> Product & Attributes, edit anything in Excel, and upload to preview and apply changes."
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2.5 rounded-2xl bg-subtle/55 p-3.5">
          <div className="flex items-start gap-2.5 text-caption text-ink-soft">
            <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <div>
              <p className="font-semibold text-ink">
                Structured Catalog Workbook (.xlsx with AutoFilter, Unit Dropdowns &amp; Colour Bands)
              </p>
              <p className="text-muted">
                Grouped by Series &rarr; Category &rarr; Size &rarr; Product Name with Size Unit (ft/cm/mm/in), Weight &amp; Weight Unit (g/kg), Box L×B×H &amp; Box Unit (cm/mm/in/ft), filterable features, and Notice/Pin-Up Board colour rows.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <Button
              type="button"
              size="sm"
              loading={busy === "export"}
              disabled={Boolean(busy)}
              onClick={() => void handleExportXlsx("full")}
              className="rounded-full"
            >
              <Download className="size-3.5" aria-hidden />
              Download Full Catalog (.xlsx)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={Boolean(busy)}
              onClick={() => void handleExportXlsx("blank")}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-hair"
            >
              <Download className="size-3.5" aria-hidden />
              Blank Add-Product Template (.xlsx)
            </Button>
            {hasFilter && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={Boolean(busy)}
                onClick={() => void handleExportXlsx("filtered")}
                className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-hair"
              >
                <Download className="size-3.5" aria-hidden />
                Download Filtered View (.xlsx)
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={exportRows.length === 0 || Boolean(busy)}
              onClick={downloadTemplateCsv}
              className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair"
            >
              Simple SKU CSV
            </Button>
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-subtle/30 p-6 text-center transition-colors hover:bg-subtle/50">
          <UploadCloud className="size-6 text-primary" aria-hidden />
          <span className="text-body-sm font-semibold text-ink">
            {busy === "preview"
              ? "Analyzing spreadsheet…"
              : selectedFile
                ? selectedFile.name
                : "Choose edited Excel (.xlsx, .xlsm) or CSV file to import"}
          </span>
          <span className="text-caption text-muted">
            Supports exported Catalog workbooks, factory pricing sheets, and CSVs — everything is previewed before saving
          </span>
          <input
            type="file"
            accept=".xlsx,.xlsm,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12,text/csv"
            className="sr-only"
            onChange={(e) => onFileChosen(e.target.files?.[0] ?? null)}
          />
        </label>

        {preview && preview.ok && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2 text-caption">
              <span className="rounded-full bg-subtle px-3 py-1 font-medium text-ink-soft">
                {preview.format === "full-catalog" ? "Full Catalog Sheet" : "Pricing Sheet"} &middot;{" "}
                {preview.sheetName}
              </span>
              {Boolean(preview.productUpdateCount) && (
                <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-800">
                  {preview.productUpdateCount} product updates
                </span>
              )}
              {Boolean(preview.variantUpdateCount) && (
                <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">
                  {preview.variantUpdateCount} price / stock updates
                </span>
              )}
              {Boolean(preview.newVariantCount) && (
                <span className="rounded-full bg-violet-50 px-3 py-1 font-semibold text-violet-800">
                  +{preview.newVariantCount} new sizes
                </span>
              )}
              {Boolean(preview.newProductCount) && (
                <span className="rounded-full bg-indigo-50 px-3 py-1 font-semibold text-indigo-800">
                  +{preview.newProductCount} new products
                </span>
              )}
              {Boolean(preview.unchangedCount) && (
                <span className="rounded-full bg-subtle px-3 py-1 text-muted">
                  {preview.unchangedCount} matching already
                </span>
              )}
              {Boolean(preview.skippedPackRows) && (
                <span className="rounded-full bg-subtle px-3 py-1 text-muted">
                  {preview.skippedPackRows} multi-pack rows skipped
                </span>
              )}
              {Boolean(preview.warningCount) && (
                <span className="rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-900">
                  {preview.warningCount} notes / skipped
                </span>
              )}
            </div>

            {preview.productUpdates && preview.productUpdates.length > 0 && (
              <div className="max-h-48 overflow-auto rounded-2xl border border-line/60 bg-surface p-2">
                <p className="px-2 py-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">
                  Product Attribute / Series / Category / Feature Changes ({preview.productUpdateCount})
                </p>
                <table className="w-full min-w-[30rem] border-collapse text-caption">
                  <thead>
                    <tr className="text-left text-[0.6875rem] uppercase text-muted">
                      <th className="px-2 py-1 font-medium">Product</th>
                      <th className="px-2 py-1 font-medium">Updated Fields</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.productUpdates.map((p) => (
                      <tr key={p.productId} className="border-t border-line/40 hover:bg-subtle/40">
                        <td className="px-2 py-1.5 font-medium text-ink">{p.productName}</td>
                        <td className="px-2 py-1.5">
                          <div className="flex flex-wrap gap-1">
                            {p.changedFields.map((f) => (
                              <span
                                key={f}
                                className="rounded-full bg-blue-50 px-2 py-0.5 text-[0.6875rem] font-medium text-blue-800"
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {preview.variantUpdates && preview.variantUpdates.length > 0 && (
              <div className="max-h-56 overflow-auto rounded-2xl border border-line/60 bg-surface p-2">
                <p className="px-2 py-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">
                  Size / SKU Price, Stock &amp; Weight Updates ({preview.variantUpdateCount})
                </p>
                <table className="w-full min-w-[36rem] border-collapse text-caption">
                  <thead>
                    <tr className="text-left text-[0.6875rem] uppercase text-muted">
                      <th className="px-2 py-1 font-medium">Product &amp; Size</th>
                      <th className="px-2 py-1 font-medium">SKU</th>
                      <th className="px-2 py-1 font-medium">
                        Price ({PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"})
                      </th>
                      <th className="px-2 py-1 font-medium">MRP</th>
                      <th className="px-2 py-1 font-medium">Stock</th>
                      <th className="px-2 py-1 font-medium">Weight</th>
                      <th className="px-2 py-1 font-medium">Box (cm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.variantUpdates.map((c) => (
                      <tr key={c.variantId} className="border-t border-line/40 hover:bg-subtle/40">
                        <td className="px-2 py-1.5">
                          <p className="font-medium text-ink">{c.productName}</p>
                          <p className="text-[0.6875rem] text-muted">
                            {c.newSize && c.oldVariantTitle ? `${c.oldVariantTitle} → ${c.newSize}` : c.variantTitle}
                            {c.oldAvailable !== undefined && c.newAvailable !== undefined && c.oldAvailable !== c.newAvailable
                              ? ` · ${c.newAvailable ? "In stock" : "Unavailable"}`
                              : ""}
                          </p>
                        </td>
                        <td className="px-2 py-1.5 font-mono text-[0.6875rem] text-ink-soft">
                          {c.oldSku && c.oldSku !== c.sku ? `${c.oldSku} → ${c.sku}` : c.sku}
                        </td>
                        <td className="px-2 py-1.5 tabular-nums">
                          <span className="text-muted line-through">
                            {c.oldPriceInr !== null ? inr(c.oldPriceInr) : "On req"}
                          </span>{" "}
                          <span className="font-semibold text-ink">
                            &rarr; {c.newPriceInr !== null ? inr(c.newPriceInr) : "On req"}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 tabular-nums text-muted">
                          {c.newMrpInr !== null ? inr(c.newMrpInr) : "—"}
                        </td>
                        <td className="px-2 py-1.5 tabular-nums">
                          {c.oldStock !== c.newStock ? (
                            <span>
                              <span className="text-muted line-through">{c.oldStock}</span> &rarr;{" "}
                              <strong className="text-ink">{c.newStock}</strong>
                            </span>
                          ) : (
                            <span className="text-muted">{c.newStock}</span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 tabular-nums text-muted">
                          {c.newWeightG !== null
                            ? c.newWeightG >= 1000
                              ? `${c.newWeightG} g (${Math.round((c.newWeightG / 1000) * 100) / 100} kg)`
                              : `${c.newWeightG} g`
                            : "—"}
                        </td>
                        <td className="px-2 py-1.5 tabular-nums text-muted">
                          {c.newLengthCm || c.newBreadthCm || c.newHeightCm
                            ? `${c.newLengthCm ?? "—"}×${c.newBreadthCm ?? "—"}×${c.newHeightCm ?? "—"}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {((preview.newVariants && preview.newVariants.length > 0) ||
              (preview.newProducts && preview.newProducts.length > 0)) && (
              <div className="max-h-40 overflow-auto rounded-2xl border border-line/60 bg-surface p-3 text-caption">
                <p className="mb-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">
                  New Items to Create
                </p>
                <ul className="space-y-1 text-ink-soft">
                  {preview.newProducts?.map((np) => (
                    <li key={np.slug}>
                      <strong className="text-ink">New Product:</strong> {np.name} ({np.categoryId} &middot;{" "}
                      {np.variantCount} sizes)
                    </li>
                  ))}
                  {preview.newVariants?.map((nv) => (
                    <li key={nv.sku}>
                      <strong className="text-ink">New Size:</strong> {nv.productName} &mdash; {nv.size}{" "}
                      <span className="font-mono text-[0.6875rem]">({nv.sku})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {totalPendingChanges === 0 && (
              <p className="rounded-2xl bg-subtle/45 p-4 text-caption text-muted">
                All products and variants in &ldquo;{preview.sheetName}&rdquo; already match your live catalog.
              </p>
            )}

            {preview.warningsPreview && preview.warningsPreview.length > 0 && (
              <details className="rounded-xl bg-amber-50/70 p-3 text-caption text-amber-950">
                <summary className="cursor-pointer font-semibold">
                  View import notes / unmatched rows ({preview.warningCount})
                </summary>
                <ul className="mt-2 space-y-1 text-[0.6875rem]">
                  {preview.warningsPreview.map((u, idx) => (
                    <li key={`${u.row}-${idx}`}>
                      Row {u.row}: <strong>{u.preview}</strong> &mdash; {u.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" disabled={Boolean(busy)} onClick={resetAndClose}>
            Close
          </Button>
          {selectedFile && preview?.ok && totalPendingChanges > 0 && (
            <Button
              type="button"
              loading={busy === "apply"}
              disabled={Boolean(busy)}
              onClick={() => void runImportRequest(selectedFile, "apply")}
            >
              Apply {totalPendingChanges} catalog updates
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
