"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { db, inr } from "@/lib/backend/admin";
import { GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
import { useToast } from "@/state/toast";

interface DiffPreviewRow {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  sku: string;
  variantTitle: string;
  sheetRow: number;
  matchedBy: "sku" | "frame+board+size";
  oldPriceInr: number | null;
  newPriceInr: number | null;
  oldMrpInr: number | null;
  newMrpInr: number | null;
  oldWeightG: number | null;
  newWeightG: number | null;
}

interface ImportPreviewResponse {
  ok: boolean;
  sheetName?: string;
  totalRows?: number;
  matchedCount?: number;
  unchangedCount?: number;
  skippedPackRows?: number;
  unmatchedCount?: number;
  unmatchedPreview?: { row: number; reason: string; preview: string }[];
  changes?: DiffPreviewRow[];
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

function csvEscape(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function AdminPriceImportModal({
  open,
  onClose,
  onApplied,
  exportRows
}: {
  open: boolean;
  onClose: () => void;
  onApplied: () => void;
  exportRows: ExportSkuRow[];
}) {
  const toast = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [busy, setBusy] = useState<"preview" | "apply" | null>(null);

  const resetAndClose = () => {
    if (busy) return;
    setSelectedFile(null);
    setPreview(null);
    onClose();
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
      const res = await fetch("/api/admin/import-prices", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const json = (await res.json().catch(() => ({}))) as ImportPreviewResponse;
      if (!res.ok || !json.ok) {
        toast.push(json.error ?? "Could not process spreadsheet.", "error");
        if (mode === "preview") setPreview(null);
        return;
      }
      setPreview(json);
      if (mode === "apply") {
        toast.push(`Updated ${json.matchedCount ?? 0} SKU prices in store.`, "success");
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

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Import Excel / CSV Pricing"
      description="Upload client Excel (.xlsx/.xlsm) sheets or SKU CSVs to preview and update selling prices (incl. GST), MRPs, and shipping weights."
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-subtle/55 p-3.5">
          <div className="flex items-center gap-2.5 text-caption text-ink-soft">
            <FileSpreadsheet className="size-4 shrink-0 text-primary" aria-hidden />
            <span>
              Supports client sheets (<strong>Frame · Board Type · Size · price with gst · mrp</strong>) and CSV SKU sheets.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={exportRows.length === 0}
            onClick={downloadTemplateCsv}
            className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair"
          >
            <Download className="size-3.5" aria-hidden />
            Download Current SKUs CSV
          </Button>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-subtle/30 p-6 text-center transition-colors hover:bg-subtle/50">
          <UploadCloud className="size-6 text-primary" aria-hidden />
          <span className="text-body-sm font-semibold text-ink">
            {busy === "preview"
              ? "Scanning spreadsheet…"
              : selectedFile
                ? selectedFile.name
                : "Choose Excel (.xlsx, .xlsm) or CSV file"}
          </span>
          <span className="text-caption text-muted">
            Prices are checked &amp; previewed before anything changes in the store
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
              <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">
                {preview.matchedCount ?? 0} SKU updates ready
              </span>
              {Boolean(preview.unchangedCount) && (
                <span className="rounded-full bg-subtle px-3 py-1 text-muted">
                  {preview.unchangedCount} already matching
                </span>
              )}
              {Boolean(preview.skippedPackRows) && (
                <span className="rounded-full bg-subtle px-3 py-1 text-muted">
                  {preview.skippedPackRows} multi-pack rows skipped
                </span>
              )}
              {Boolean(preview.unmatchedCount) && (
                <span className="rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-900">
                  {preview.unmatchedCount} unmatched
                </span>
              )}
            </div>

            {preview.changes && preview.changes.length > 0 ? (
              <div className="max-h-72 overflow-auto rounded-2xl bg-surface p-2">
                <table className="w-full min-w-[36rem] border-collapse text-caption">
                  <thead>
                    <tr className="text-left text-[0.6875rem] uppercase text-muted">
                      <th className="px-2 py-1.5 font-medium">Product &amp; Size</th>
                      <th className="px-2 py-1.5 font-medium">SKU</th>
                      <th className="px-2 py-1.5 font-medium">
                        Price ({PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"})
                      </th>
                      <th className="px-2 py-1.5 font-medium">MRP</th>
                      <th className="px-2 py-1.5 font-medium">Weight</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.changes.map((c) => (
                      <tr key={c.variantId} className="hover:bg-subtle/40">
                        <td className="px-2 py-1.5">
                          <p className="font-medium text-ink">{c.productName}</p>
                          <p className="text-[0.6875rem] text-muted">{c.variantTitle}</p>
                        </td>
                        <td className="px-2 py-1.5 font-mono text-[0.6875rem] text-ink-soft">{c.sku}</td>
                        <td className="px-2 py-1.5 tabular-nums">
                          <span className="text-muted line-through">
                            {c.oldPriceInr !== null ? inr(c.oldPriceInr) : "On req"}
                          </span>{" "}
                          <span className="font-semibold text-ink">
                            → {c.newPriceInr !== null ? inr(c.newPriceInr) : "On req"}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 tabular-nums text-muted">
                          {c.newMrpInr !== null ? inr(c.newMrpInr) : "—"}
                        </td>
                        <td className="px-2 py-1.5 tabular-nums text-muted">
                          {c.newWeightG !== null ? `${c.newWeightG} g` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-2xl bg-subtle/45 p-4 text-caption text-muted">
                All matched SKUs in &ldquo;{preview.sheetName}&rdquo; already match your live prices.
              </p>
            )}

            {preview.unmatchedPreview && preview.unmatchedPreview.length > 0 && (
              <details className="rounded-xl bg-amber-50/70 p-3 text-caption text-amber-950">
                <summary className="cursor-pointer font-semibold">
                  View unmatched rows ({preview.unmatchedCount})
                </summary>
                <ul className="mt-2 space-y-1 text-[0.6875rem]">
                  {preview.unmatchedPreview.map((u) => (
                    <li key={u.row}>
                      Row {u.row}: <strong>{u.preview}</strong> — {u.reason}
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
          {selectedFile && preview?.ok && (preview.matchedCount ?? 0) > 0 && (
            <Button
              type="button"
              loading={busy === "apply"}
              disabled={Boolean(busy)}
              onClick={() => void runImportRequest(selectedFile, "apply")}
            >
              Apply {preview.matchedCount} price updates
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

