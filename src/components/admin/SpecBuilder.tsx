"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  Eye,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  COMMON_SPEC_LABELS,
  makePresetId,
  type AdminProductPresetsConfig,
  type ReusableSpecChip,
  type ReusableSpecTemplate
} from "@/lib/admin-presets";
import type { SpecRow } from "@/components/admin/product-editor-types";
import { classNames } from "@/lib/format";
import { useToast } from "@/state/toast";
import type { BoardType, SurfaceKind } from "@/types";

const DATALIST_ID = "pm-common-spec-labels";

export interface SpecBoardFacts {
  productName?: string;
  surface: string;
  frame: string;
  corners: string;
  board_type: BoardType;
  surface_kind: SurfaceKind;
  magnetic: boolean;
  double_sided: boolean;
  sku?: string;
  sizeLabel?: string;
  hsn_code?: string;
  onPatchCore: (
    patch: Partial<{
      surface: string;
      frame: string;
      corners: string;
      board_type: BoardType;
      surface_kind: SurfaceKind;
      magnetic: boolean;
      double_sided: boolean;
    }>
  ) => void;
}

/**
 * Kid-simple visual specification editor + Live Website Preview.
 * Shows what appears on the live product page alongside easy Add / Edit / Remove controls.
 */
export function SpecBuilder({
  specs,
  onChange,
  presets,
  onSavePresets,
  onApplyTemplateAttributes,
  boardFacts,
  compact = false
}: {
  specs: SpecRow[];
  onChange: (next: SpecRow[]) => void;
  presets: AdminProductPresetsConfig;
  onSavePresets: (next: AdminProductPresetsConfig) => Promise<void>;
  onApplyTemplateAttributes?: (tpl: ReusableSpecTemplate) => void;
  boardFacts?: SpecBoardFacts;
  compact?: boolean;
}) {
  const toast = useToast();
  const [selectedTplId, setSelectedTplId] = useState<string>(presets.templates[0]?.id ?? "");
  const [savingPreset, setSavingPreset] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showQuickChips, setShowQuickChips] = useState(false);
  const [newTplOpen, setNewTplOpen] = useState(false);
  const [newTplName, setNewTplName] = useState("");
  const [newChipOpen, setNewChipOpen] = useState(false);
  const [newChipLabel, setNewChipLabel] = useState("");
  const [newChipValue, setNewChipValue] = useState("");

  const addEmptyRow = () => onChange([...specs, { label: "", value: "" }]);

  const patchRow = (index: number, patch: Partial<SpecRow>) =>
    onChange(specs.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));

  const removeRow = (index: number) => onChange(specs.filter((_, idx) => idx !== index));

  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= specs.length) return;
    const next = [...specs];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const toggleQuickChip = (label: string, value: string) => {
    const cleanLabel = label.trim();
    const cleanValue = value.trim();
    if (!cleanLabel) return;
    const exactIdx = specs.findIndex(
      (s) =>
        s.label.trim().toLowerCase() === cleanLabel.toLowerCase() &&
        s.value.trim().toLowerCase() === cleanValue.toLowerCase()
    );
    if (exactIdx >= 0) {
      removeRow(exactIdx);
      toast.push(`Removed "${cleanLabel}" from this product.`, "info");
      return;
    }
    const labelIdx = specs.findIndex((s) => s.label.trim().toLowerCase() === cleanLabel.toLowerCase());
    if (labelIdx >= 0) {
      patchRow(labelIdx, { value: cleanValue });
      toast.push(`Updated "${cleanLabel}".`, "success");
    } else {
      onChange([...specs, { label: cleanLabel, value: cleanValue }]);
      toast.push(`Added "${cleanLabel}" to website table.`, "success");
    }
  };

  const applyTemplate = (replaceExisting: boolean) => {
    const tpl = presets.templates.find((t) => t.id === selectedTplId);
    if (!tpl) return;
    if (onApplyTemplateAttributes) {
      onApplyTemplateAttributes(tpl);
    }
    if (replaceExisting) {
      onChange(tpl.specs.map((s) => ({ ...s })));
    } else {
      const merged = [...specs.filter((s) => s.label.trim() || s.value.trim())];
      for (const row of tpl.specs) {
        const idx = merged.findIndex((x) => x.label.trim().toLowerCase() === row.label.trim().toLowerCase());
        if (idx >= 0) merged[idx] = { ...row };
        else merged.push({ ...row });
      }
      onChange(merged);
    }
    toast.push(`Applied "${tpl.name}" details.`, "success");
  };

  const saveCurrentAsTemplate = async () => {
    const name = newTplName.trim();
    const validSpecs = specs.filter((s) => s.label.trim() && s.value.trim());
    if (!name) {
      toast.push("Give this template a name first.", "error");
      return;
    }
    if (validSpecs.length === 0) {
      toast.push("Add at least one row before saving a template.", "error");
      return;
    }
    setSavingPreset(true);
    try {
      const created: ReusableSpecTemplate = {
        id: makePresetId("tpl", name),
        name,
        specs: validSpecs.map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
      };
      await onSavePresets({ ...presets, templates: [created, ...presets.templates] });
      setSelectedTplId(created.id);
      setNewTplName("");
      setNewTplOpen(false);
      toast.push(`Saved template "${name}".`, "success");
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setSavingPreset(false);
    }
  };

  const saveReusableChip = async (label: string, value: string) => {
    const l = label.trim();
    const v = value.trim();
    if (!l || !v) {
      toast.push("Enter both name and detail first.", "error");
      return;
    }
    setSavingPreset(true);
    try {
      const chip: ReusableSpecChip = { id: makePresetId("chip", l), label: l, value: v };
      await onSavePresets({ ...presets, chips: [...presets.chips, chip] });
      setNewChipLabel("");
      setNewChipValue("");
      setNewChipOpen(false);
      toast.push(`Saved "${l}" for one-click reuse.`, "success");
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setSavingPreset(false);
    }
  };

  const deleteReusableChip = async (chipId: string) => {
    try {
      await onSavePresets({ ...presets, chips: presets.chips.filter((c) => c.id !== chipId) });
      toast.push("Removed quick-add item.", "info");
    } catch (e) {
      toast.push((e as Error).message, "error");
    }
  };

  const deleteSelectedTemplate = async () => {
    if (!selectedTplId) return;
    try {
      const remaining = presets.templates.filter((t) => t.id !== selectedTplId);
      await onSavePresets({ ...presets, templates: remaining });
      setSelectedTplId(remaining[0]?.id ?? "");
      toast.push("Template removed.", "info");
    } catch (e) {
      toast.push((e as Error).message, "error");
    }
  };

  // Mirror exact live storefront precedence from src/lib/product-details.ts
  const { mainPreviewRows, activeExtraIndices, rowWarnings } = useMemo(() => {
    const mainRows: { term: string; detail: string; source: string }[] = [];
    const seen = new Set<string>();
    const addMain = (term: string, detail: string | null | undefined, source: string) => {
      const clean = detail?.trim();
      if (!clean) return;
      const key = term.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      mainRows.push({ term, detail: clean, source });
    };

    if (boardFacts) {
      addMain("Surface", boardFacts.surface, "Step 1 · Main");
      addMain("Frame", boardFacts.frame, "Step 1 · Main");
      addMain("Corners", boardFacts.corners, "Step 1 · Main");
      if (boardFacts.board_type !== "n/a") {
        addMain("Magnetic", boardFacts.magnetic ? "Yes" : "No", "Step 1 · Main");
        addMain("Sides", boardFacts.double_sided ? "Double-sided" : "Single-sided", "Step 1 · Main");
      }
    }

    const activeExtras = new Set<number>();
    const warnings = new Map<number, string>();
    const mainKeys = new Set(seen);

    specs.forEach((row, idx) => {
      const cleanLabel = row.label.trim();
      const cleanValue = row.value.trim();
      if (!cleanLabel || !cleanValue) return;
      const key = cleanLabel.toLowerCase();
      if (mainKeys.has(key)) {
        warnings.set(idx, `Already set in Step 1 (${cleanLabel}) above — website hides this duplicate row.`);
        return;
      }
      if (seen.has(key)) {
        warnings.set(idx, `Duplicate "${cleanLabel}" — website keeps only the first one.`);
        return;
      }
      seen.add(key);
      activeExtras.add(idx);
    });

    return { mainPreviewRows: mainRows, activeExtraIndices: activeExtras, rowWarnings: warnings };
  }, [boardFacts, specs]);

  const subtitlePreview = boardFacts
    ? [boardFacts.surface, boardFacts.frame, boardFacts.corners].map((s) => s.trim()).filter(Boolean).join(" · ")
    : "";

  const visibleWebsiteCount =
    mainPreviewRows.length + activeExtraIndices.size + (boardFacts?.hsn_code?.trim() ? 1 : 0);

  return (
    <div className="flex flex-col gap-4">
      <datalist id={DATALIST_ID}>
        {COMMON_SPEC_LABELS.map((label) => (
          <option key={label} value={label} />
        ))}
      </datalist>

      {/* Plain-English Guide Bar + Simple Tool Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-subtle/55 px-4 py-3">
        <div className="min-w-0">
          <p className="text-body-sm font-semibold text-ink">
            What you type on the left appears straight on the Website Preview on the right
          </p>
          <p className="text-caption text-muted">
            Empty boxes stay hidden on the site. Click <span className="font-semibold text-danger">Remove</span> on any row to take it off the website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQuickChips((v) => !v)}
            className={classNames(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
              showQuickChips ? "bg-ink text-page" : "bg-surface text-ink hover:bg-hair"
            )}
          >
            <Plus className="size-3.5" aria-hidden />
            Quick-Add Suggestions ({presets.chips.length})
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className={classNames(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
              showTemplates ? "bg-ink text-page" : "bg-surface text-ink hover:bg-hair"
            )}
          >
            <Layers className="size-3.5" aria-hidden />
            Ready-Made Templates
          </button>
        </div>
      </div>

      {/* Collapsible Ready-Made Templates Drawer */}
      {showTemplates && (
        <div className="flex flex-col gap-2.5 rounded-2xl bg-subtle/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-body-sm font-semibold text-ink">Ready-Made Board Templates</p>
              <p className="text-caption text-muted">Pick a board style to fill standard rows in one click.</p>
            </div>
            <button
              type="button"
              onClick={() => setNewTplOpen((v) => !v)}
              className="text-caption font-semibold text-primary hover:underline"
            >
              {newTplOpen ? "Cancel" : "+ Save current rows as a template"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedTplId}
              onChange={(e) => setSelectedTplId(e.target.value)}
              aria-label="Choose ready-made spec template"
              className="h-9 min-w-[14rem] flex-1 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
            >
              {presets.templates.length === 0 && <option value="">No templates saved</option>}
              {presets.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.specs.length} rows)
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!selectedTplId}
              onClick={() => applyTemplate(false)}
              className="h-9 rounded-full !border-0 !bg-surface px-3.5 text-caption hover:!bg-hair"
            >
              <Sparkles className="size-3.5 text-primary" aria-hidden />
              Add missing rows
            </Button>
            <Button
              type="button"
              size="sm"
              variant="quiet"
              disabled={!selectedTplId}
              onClick={() => applyTemplate(true)}
              className="h-9 rounded-full px-3 text-caption"
            >
              Replace all rows
            </Button>
            <Button
              type="button"
              size="sm"
              variant="quiet"
              disabled={!selectedTplId}
              onClick={() => void deleteSelectedTemplate()}
              className="h-9 rounded-full px-3 text-caption text-danger"
            >
              Delete template
            </Button>
          </div>

          {newTplOpen && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="Template name (e.g. Notice Board)"
                className="h-9 min-w-[13rem] flex-1 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
              />
              <Button
                type="button"
                size="sm"
                loading={savingPreset}
                onClick={() => void saveCurrentAsTemplate()}
                className="h-9 rounded-full px-4"
              >
                Save Template
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Quick-Add Suggestions */}
      {showQuickChips && (
        <div className="flex flex-col gap-2.5 rounded-2xl bg-subtle/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-body-sm font-semibold text-ink">1-Click Common Details</p>
              <p className="text-caption text-muted">
                Green = currently shown on this product. Tap any pill to add or remove it.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNewChipOpen((v) => !v)}
              className="text-caption font-semibold text-primary hover:underline"
            >
              {newChipOpen ? "Close" : "+ Create new suggestion"}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.chips.map((chip) => {
              const added = specs.some(
                (s) =>
                  s.label.trim().toLowerCase() === chip.label.toLowerCase() &&
                  s.value.trim().toLowerCase() === chip.value.toLowerCase()
              );
              return (
                <span
                  key={chip.id}
                  className={classNames(
                    "inline-flex items-center gap-1 rounded-full pl-3 pr-1.5 py-1 text-caption transition-colors",
                    added ? "bg-emerald-700 text-white" : "bg-surface text-ink hover:bg-hair"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleQuickChip(chip.label, chip.value)}
                    className="inline-flex items-center gap-1.5 text-left font-medium"
                    title={added ? "Click to remove from product" : `Add: ${chip.value}`}
                  >
                    {added ? <Check className="size-3.5 shrink-0" aria-hidden /> : <Plus className="size-3.5 shrink-0" aria-hidden />}
                    <span>{chip.label}:</span>
                    <span className="max-w-[12rem] truncate font-normal opacity-85">{chip.value}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteReusableChip(chip.id)}
                    aria-label={`Delete suggestion ${chip.label}`}
                    title="Delete this reusable suggestion"
                    className={classNames(
                      "ml-0.5 rounded-full p-1 transition-colors",
                      added ? "text-white/80 hover:bg-white/20 hover:text-white" : "text-muted hover:bg-subtle hover:text-danger"
                    )}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                </span>
              );
            })}
          </div>

          {newChipOpen && (
            <div className="grid gap-2 rounded-2xl bg-surface p-3 sm:grid-cols-[10rem_1fr_auto]">
              <input
                list={DATALIST_ID}
                value={newChipLabel}
                onChange={(e) => setNewChipLabel(e.target.value)}
                placeholder="Name (e.g. Backing)"
                className="h-9 rounded-xl border-0 bg-subtle/60 px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
              />
              <input
                value={newChipValue}
                onChange={(e) => setNewChipValue(e.target.value)}
                placeholder="Detail text shown on website"
                className="h-9 rounded-xl border-0 bg-subtle/60 px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
              />
              <Button
                type="button"
                size="sm"
                loading={savingPreset}
                onClick={() => void saveReusableChip(newChipLabel, newChipValue)}
                className="h-9 rounded-full px-4 text-caption"
              >
                Save suggestion
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Main 2-Column Visual Studio Layout: Left = Edit Controls, Right = Exact Website Preview */}
      <div
        className={classNames(
          "grid gap-6 lg:items-start",
          compact ? "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]" : "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]"
        )}
      >
        {/* LEFT: Simple Visual Editor */}
        <div className="flex min-w-0 flex-col gap-5">
          {boardFacts && (
            <div className="flex flex-col gap-3 rounded-2xl bg-subtle/45 p-4">
              <div>
                <p className="text-body-sm font-bold text-ink">1. Main Board Info (Shown First on Website)</p>
                <p className="text-caption text-muted">
                  These appear right under your product title and at the top of the Spec Table.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-semibold text-ink">Surface</span>
                  <input
                    value={boardFacts.surface}
                    onChange={(e) => boardFacts.onPatchCore({ surface: e.target.value })}
                    placeholder="e.g. High Gloss Marker HPL"
                    className="h-10 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                  <span className="text-[0.6875rem] text-muted">Row 1 in Specs + Compare</span>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-caption font-semibold text-ink">Frame</span>
                  <input
                    value={boardFacts.frame}
                    onChange={(e) => boardFacts.onPatchCore({ frame: e.target.value })}
                    placeholder="e.g. Anodized aluminium"
                    className="h-10 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                  <span className="text-[0.6875rem] text-muted">Row 2 in Specs + Compare</span>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-caption font-semibold text-ink">Corners</span>
                  <input
                    value={boardFacts.corners}
                    onChange={(e) => boardFacts.onPatchCore({ corners: e.target.value })}
                    placeholder="e.g. ABS Dual-Tone corners"
                    className="h-10 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                  <span className="text-[0.6875rem] text-muted">Row 3 in Specs</span>
                </label>
              </div>

              <div className="grid gap-3 pt-1 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-semibold text-ink">How does it write / hold pins?</span>
                  <select
                    value={boardFacts.surface_kind}
                    onChange={(e) => boardFacts.onPatchCore({ surface_kind: e.target.value as SurfaceKind })}
                    aria-label="Writes with"
                    className="h-10 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="marker">Whiteboard Marker</option>
                    <option value="chalk">Chalk</option>
                    <option value="pin-up">Pin-Up Cloth / Cork</option>
                    <option value="other">Other / Stand / Desk</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-caption font-semibold text-ink">Board Steel &amp; Magnet</span>
                  <select
                    value={boardFacts.board_type}
                    onChange={(e) => {
                      const bt = e.target.value as BoardType;
                      boardFacts.onPatchCore({
                        board_type: bt,
                        magnetic: bt === "magnetic" || bt === "ceramic" ? true : bt === "non-magnetic" ? false : boardFacts.magnetic
                      });
                    }}
                    aria-label="Board steel and magnet type"
                    className="h-10 rounded-xl border-0 bg-surface px-3 text-caption text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="n/a">Not a writing board</option>
                    <option value="non-magnetic">Non-magnetic</option>
                    <option value="magnetic">Magnetic steel</option>
                    <option value="ceramic">Ceramic steel (Heavy duty)</option>
                  </select>
                </label>

                <div className="flex flex-col gap-1">
                  <span className="text-caption font-semibold text-ink">Writing Sides</span>
                  <div className="grid h-10 grid-cols-2 gap-1 rounded-xl bg-surface p-1">
                    <button
                      type="button"
                      onClick={() => boardFacts.onPatchCore({ double_sided: false })}
                      className={classNames(
                        "rounded-lg text-caption font-semibold transition-colors",
                        !boardFacts.double_sided ? "bg-ink text-page" : "text-muted hover:text-ink"
                      )}
                    >
                      Single Side
                    </button>
                    <button
                      type="button"
                      onClick={() => boardFacts.onPatchCore({ double_sided: true })}
                      className={classNames(
                        "rounded-lg text-caption font-semibold transition-colors",
                        boardFacts.double_sided ? "bg-ink text-page" : "text-muted hover:text-ink"
                      )}
                    >
                      Both Sides
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 2 · Extra Details Table Rows */}
          <div className="flex flex-col gap-2.5 rounded-2xl bg-subtle/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-body-sm font-bold text-ink">
                  {boardFacts ? "2. Extra Details Shown Below (" : "Specification Rows ("}
                  {specs.length})
                </p>
                <p className="text-caption text-muted">
                  Add simple lines like Warranty, Core, Mounting, Package Contents, or Colours.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={addEmptyRow}
                className="h-8 rounded-full !border-0 !bg-surface px-3 text-caption font-semibold !text-ink hover:!bg-hair"
              >
                <Plus className="size-3.5" aria-hidden />
                Add row
              </Button>
            </div>

            {specs.length === 0 ? (
              <div className="rounded-2xl bg-surface/80 px-4 py-6 text-center">
                <p className="text-body-sm font-semibold text-ink">No extra rows added yet</p>
                <p className="mt-0.5 text-caption text-muted">
                  Click &ldquo;Add New Spec Row&rdquo; below or open &ldquo;Quick-Add Suggestions&rdquo; above.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {specs.map((row, index) => {
                  const warn = rowWarnings.get(index);
                  return (
                    <div
                      key={index}
                      className={classNames(
                        "flex flex-col gap-2 rounded-2xl p-2.5",
                        warn ? "bg-amber-50/90" : "bg-surface"
                      )}
                    >
                      <div className="grid items-center gap-2 sm:grid-cols-[11rem_1fr]">
                        <input
                          list={DATALIST_ID}
                          value={row.label}
                          onChange={(e) => patchRow(index, { label: e.target.value })}
                          placeholder="Row title (e.g. Warranty)"
                          aria-label={`Specification ${index + 1} label`}
                          className="h-9 rounded-xl border-0 bg-subtle/65 px-3 text-caption font-semibold text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
                        />
                        <input
                          value={row.value}
                          onChange={(e) => patchRow(index, { value: e.target.value })}
                          placeholder="What will show on website…"
                          aria-label={`Specification ${index + 1} value`}
                          className="h-9 rounded-xl border-0 bg-subtle/65 px-3 text-caption text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {warn ? (
                          <div className="flex flex-wrap items-center gap-2 text-[0.6875rem] font-medium text-amber-900">
                            <span className="inline-flex items-center gap-1">
                              <AlertCircle className="size-3.5 shrink-0 text-amber-600" aria-hidden />
                              {warn}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeRow(index)}
                              className="rounded-full bg-amber-200/70 px-2 py-0.5 font-semibold text-amber-950 hover:bg-amber-300"
                            >
                              Remove duplicate
                            </button>
                          </div>
                        ) : (
                          <span className="text-[0.6875rem] text-muted">
                            {row.label.trim() && row.value.trim()
                              ? `Shows row #${mainPreviewRows.length + [...activeExtraIndices].filter((i) => i <= index).length} on site`
                              : "Fill both boxes to show on website"}
                          </span>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!row.label.trim() || !row.value.trim() || savingPreset}
                            onClick={() => void saveReusableChip(row.label, row.value)}
                            title="Save this row as a 1-click suggestion for other products"
                            className="inline-flex h-7 items-center gap-1 rounded-full bg-subtle/70 px-2.5 text-[0.6875rem] font-medium text-muted transition-colors hover:bg-subtle hover:text-primary disabled:opacity-30"
                          >
                            <BookmarkPlus className="size-3" aria-hidden />
                            Save shortcut
                          </button>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveRow(index, -1)}
                            aria-label="Move up"
                            title="Move up"
                            className="inline-flex size-7 items-center justify-center rounded-full bg-subtle/70 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                          >
                            <ArrowUp className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            disabled={index === specs.length - 1}
                            onClick={() => moveRow(index, 1)}
                            aria-label="Move down"
                            title="Move down"
                            className="inline-flex size-7 items-center justify-center rounded-full bg-subtle/70 text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                          >
                            <ArrowDown className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRow(index)}
                            aria-label={`Remove specification ${row.label || index + 1}`}
                            className="inline-flex h-7 items-center gap-1 rounded-full bg-red-50 px-2.5 text-[0.6875rem] font-semibold text-danger transition-colors hover:bg-red-100"
                          >
                            <Trash2 className="size-3" aria-hidden />
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-1">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={addEmptyRow}
                className="h-9 rounded-full !border-0 !bg-ink px-4 text-caption font-semibold !text-page hover:!bg-primary"
              >
                <Plus className="size-3.5" aria-hidden />
                Add New Spec Row
              </Button>
            </div>
          </div>
        </div>

        {/* RIGHT: Live Website Preview Card */}
        <aside className="min-w-0 rounded-2xl bg-subtle/40 p-4 lg:sticky lg:top-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                <Eye className="size-3.5" aria-hidden />
              </span>
              <div>
                <p className="text-caption font-bold text-ink">Live Website Preview</p>
                <p className="text-[0.6875rem] text-muted">{visibleWebsiteCount} spec lines visible to buyers</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-surface p-4 shadow-2xs">
            {boardFacts && (
              <div className="mb-3 rounded-xl bg-subtle/50 px-3 py-2">
                <p className="text-[0.625rem] font-semibold uppercase tracking-[0.07em] text-muted">
                  Shown under product title
                </p>
                <p className="mt-0.5 text-caption font-medium text-ink">
                  {subtitlePreview || (
                    <span className="italic text-muted">Fill Surface, Frame or Corners to show subtitle</span>
                  )}
                </p>
              </div>
            )}

            <p className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.07em] text-muted">
              Product Details &amp; Specifications Table
            </p>

            {mainPreviewRows.length === 0 && activeExtraIndices.size === 0 ? (
              <p className="rounded-xl bg-subtle/45 px-3 py-5 text-center text-caption text-muted">
                Nothing added yet — fill any box on the left to preview it here.
              </p>
            ) : (
              <dl className="flex flex-col gap-1">
                {mainPreviewRows.map((row) => (
                  <div
                    key={`main-${row.term}`}
                    className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-3 rounded-xl px-2.5 py-2 text-caption odd:bg-subtle/45"
                  >
                    <dt className="font-medium text-muted">{row.term}</dt>
                    <dd className="min-w-0 font-semibold text-ink">{row.detail}</dd>
                  </div>
                ))}

                {specs.map((row, idx) => {
                  if (!activeExtraIndices.has(idx)) return null;
                  return (
                    <div
                      key={`extra-${idx}`}
                      className="group grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl px-2.5 py-2 text-caption odd:bg-subtle/45"
                    >
                      <dt className="font-medium text-muted">{row.label.trim()}</dt>
                      <dd className="min-w-0 font-medium text-ink">{row.value.trim()}</dd>
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        title={`Remove ${row.label.trim()}`}
                        aria-label={`Remove ${row.label.trim()} from website`}
                        className="rounded-full px-1.5 py-0.5 text-[0.6875rem] font-semibold text-muted hover:bg-red-50 hover:text-danger"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}

                {boardFacts?.sizeLabel && (
                  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2 rounded-xl px-2.5 py-2 text-caption text-muted odd:bg-subtle/45">
                    <dt>Selected size</dt>
                    <dd className="min-w-0 truncate">{boardFacts.sizeLabel}</dd>
                    <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[0.625rem]">Auto</span>
                  </div>
                )}

                {boardFacts?.sku && (
                  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2 rounded-xl px-2.5 py-2 text-caption text-muted odd:bg-subtle/45">
                    <dt>SKU</dt>
                    <dd className="min-w-0 truncate">{boardFacts.sku}</dd>
                    <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[0.625rem]">Auto</span>
                  </div>
                )}

                {boardFacts?.hsn_code?.trim() && (
                  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2 rounded-xl px-2.5 py-2 text-caption text-muted odd:bg-subtle/45">
                    <dt>HSN code</dt>
                    <dd className="min-w-0">{boardFacts.hsn_code.trim()}</dd>
                    <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[0.625rem]">Auto</span>
                  </div>
                )}
              </dl>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
