"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, BookmarkPlus, Layers, Plus, Sparkles, Trash2, X } from "lucide-react";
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

const DATALIST_ID = "pm-common-spec-labels";

/**
 * Visual specification & reusable preset builder.
 * Replaces manual delimiter syntax with friendly two-field rows + saved Supabase presets.
 */
export function SpecBuilder({
  specs,
  onChange,
  presets,
  onSavePresets,
  onApplyTemplateAttributes,
  compact = false
}: {
  specs: SpecRow[];
  onChange: (next: SpecRow[]) => void;
  presets: AdminProductPresetsConfig;
  onSavePresets: (next: AdminProductPresetsConfig) => Promise<void>;
  onApplyTemplateAttributes?: (tpl: ReusableSpecTemplate) => void;
  compact?: boolean;
}) {
  const toast = useToast();
  const [selectedTplId, setSelectedTplId] = useState<string>(presets.templates[0]?.id ?? "");
  const [savingPreset, setSavingPreset] = useState(false);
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

  const addSpecPair = (label: string, value: string) => {
    const cleanLabel = label.trim();
    const cleanValue = value.trim();
    if (!cleanLabel) return;
    const existingIdx = specs.findIndex((s) => s.label.trim().toLowerCase() === cleanLabel.toLowerCase());
    if (existingIdx >= 0) {
      patchRow(existingIdx, { value: cleanValue });
      toast.push(`Updated "${cleanLabel}" specification.`, "success");
    } else {
      onChange([...specs, { label: cleanLabel, value: cleanValue }]);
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
    toast.push(`Applied "${tpl.name}" specs.`, "success");
  };

  const saveCurrentAsTemplate = async () => {
    const name = newTplName.trim();
    const validSpecs = specs.filter((s) => s.label.trim() && s.value.trim());
    if (!name) {
      toast.push("Give this reusable template a name first.", "error");
      return;
    }
    if (validSpecs.length === 0) {
      toast.push("Add at least one specification row before saving as template.", "error");
      return;
    }
    setSavingPreset(true);
    try {
      const created: ReusableSpecTemplate = {
        id: makePresetId("tpl", name),
        name,
        specs: validSpecs.map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
      };
      const next: AdminProductPresetsConfig = {
        ...presets,
        templates: [created, ...presets.templates]
      };
      await onSavePresets(next);
      setSelectedTplId(created.id);
      setNewTplName("");
      setNewTplOpen(false);
      toast.push(`Saved reusable template "${name}".`, "success");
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
      toast.push("Enter both label and value for a reusable spec chip.", "error");
      return;
    }
    setSavingPreset(true);
    try {
      const chip: ReusableSpecChip = { id: makePresetId("chip", l), label: l, value: v };
      await onSavePresets({ ...presets, chips: [...presets.chips, chip] });
      setNewChipLabel("");
      setNewChipValue("");
      setNewChipOpen(false);
      toast.push(`Saved "${l}" to quick-add chips.`, "success");
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setSavingPreset(false);
    }
  };

  const deleteReusableChip = async (chipId: string) => {
    try {
      await onSavePresets({ ...presets, chips: presets.chips.filter((c) => c.id !== chipId) });
      toast.push("Removed reusable chip.", "info");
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

  return (
    <div className="flex flex-col gap-3">
      <datalist id={DATALIST_ID}>
        {COMMON_SPEC_LABELS.map((label) => (
          <option key={label} value={label} />
        ))}
      </datalist>

      {/* Reusable Templates Bar */}
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-subtle/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
            <Layers className="size-3.5 text-primary" aria-hidden />
            Reusable Spec Presets
          </span>
          <button
            type="button"
            onClick={() => setNewTplOpen((v) => !v)}
            className="text-caption font-medium text-primary hover:underline"
          >
            {newTplOpen ? "Cancel" : "+ Save current as preset"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedTplId}
            onChange={(e) => setSelectedTplId(e.target.value)}
            aria-label="Choose reusable spec template"
            className="h-9 min-w-[12rem] flex-1 rounded-lg border border-line-strong bg-surface px-2.5 text-caption text-ink"
          >
            {presets.templates.length === 0 && <option value="">No templates saved</option>}
            {presets.templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.specs.length} specs)
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!selectedTplId}
            onClick={() => applyTemplate(false)}
            className="h-9 rounded-full px-3 text-caption"
          >
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            Add template
          </Button>
          <Button
            type="button"
            size="sm"
            variant="quiet"
            disabled={!selectedTplId}
            onClick={() => void deleteSelectedTemplate()}
            title="Remove this saved preset"
          >
            Delete preset
          </Button>
        </div>

        {newTplOpen && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
            <input
              value={newTplName}
              onChange={(e) => setNewTplName(e.target.value)}
              placeholder="Preset name (e.g. Institutional Chalk Board)"
              className="h-9 min-w-[13rem] flex-1 rounded-lg border border-line-strong bg-surface px-2.5 text-caption"
            />
            <Button
              type="button"
              size="sm"
              loading={savingPreset}
              onClick={() => void saveCurrentAsTemplate()}
              className="h-9 rounded-full"
            >
              Save preset
            </Button>
          </div>
        )}
      </div>

      {/* Reusable Quick-Add Spec Chips */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.07em] text-muted">
            One-click reusable specs
          </span>
          <button
            type="button"
            onClick={() => setNewChipOpen((v) => !v)}
            className="text-caption font-medium text-primary hover:underline"
          >
            {newChipOpen ? "Close" : "+ Create reusable chip"}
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
                  "inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1.5 py-1 text-[0.6875rem] transition-colors",
                  added
                    ? "border-primary bg-primary-soft text-primary-strong"
                    : "border-line-strong bg-surface text-ink hover:border-primary/50"
                )}
              >
                <button
                  type="button"
                  onClick={() => addSpecPair(chip.label, chip.value)}
                  className="inline-flex items-center gap-1 text-left font-medium"
                  title={chip.value}
                >
                  <Plus className="size-3 shrink-0" aria-hidden />
                  <span>{chip.label}:</span>
                  <span className="max-w-[11rem] truncate font-normal opacity-80">{chip.value}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void deleteReusableChip(chip.id)}
                  aria-label={`Remove ${chip.label} chip`}
                  className="ml-0.5 rounded-full p-0.5 text-muted hover:bg-subtle hover:text-danger"
                >
                  <X className="size-2.5" aria-hidden />
                </button>
              </span>
            );
          })}
        </div>

        {newChipOpen && (
          <div className="mt-1 grid gap-2 rounded-xl border border-line bg-subtle/40 p-2.5 sm:grid-cols-[10rem_1fr_auto]">
            <input
              list={DATALIST_ID}
              value={newChipLabel}
              onChange={(e) => setNewChipLabel(e.target.value)}
              placeholder="Label (e.g. Core)"
              className="h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-caption"
            />
            <input
              value={newChipValue}
              onChange={(e) => setNewChipValue(e.target.value)}
              placeholder="Value (e.g. High-density pin-friendly core)"
              className="h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-caption"
            />
            <Button
              type="button"
              size="sm"
              loading={savingPreset}
              onClick={() => void saveReusableChip(newChipLabel, newChipValue)}
              className="h-8 rounded-full px-3 text-caption"
            >
              Save chip
            </Button>
          </div>
        )}
      </div>

      {/* Visual Row List */}
      <div className="flex flex-col gap-2">
        {specs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-page/70 px-4 py-4 text-center">
            <p className="text-caption font-medium text-ink">No custom specification rows yet</p>
            <p className="mt-0.5 text-[0.6875rem] text-muted">
              Click a reusable spec chip above, apply a preset, or add a custom specification row below.
            </p>
          </div>
        ) : (
          specs.map((row, index) => (
            <div
              key={index}
              className={classNames(
                "grid items-center gap-2 rounded-xl border border-line bg-surface p-2",
                compact ? "sm:grid-cols-[8.5rem_1fr_auto]" : "sm:grid-cols-[12rem_1fr_auto]"
              )}
            >
              <input
                list={DATALIST_ID}
                value={row.label}
                onChange={(e) => patchRow(index, { label: e.target.value })}
                placeholder="Spec label (e.g. Core)"
                aria-label={`Specification ${index + 1} label`}
                className="h-9 rounded-lg border border-line bg-page px-2.5 text-caption font-semibold text-ink focus:border-primary focus:bg-surface focus:outline-none"
              />
              <input
                value={row.value}
                onChange={(e) => patchRow(index, { value: e.target.value })}
                placeholder="Value shown to buyers (e.g. Soft pin-friendly core)"
                aria-label={`Specification ${index + 1} value`}
                className="h-9 rounded-lg border border-line bg-page px-2.5 text-caption text-ink focus:border-primary focus:bg-surface focus:outline-none"
              />
              <div className="flex items-center justify-end gap-1">
                <button
                  type="button"
                  disabled={!row.label.trim() || !row.value.trim() || savingPreset}
                  onClick={() => void saveReusableChip(row.label, row.value)}
                  title="Save row as reusable quick-add chip"
                  aria-label="Save row as reusable chip"
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-30"
                >
                  <BookmarkPlus className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => moveRow(index, -1)}
                  aria-label="Move up"
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-muted hover:text-ink disabled:opacity-30"
                >
                  <ArrowUp className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={index === specs.length - 1}
                  onClick={() => moveRow(index, 1)}
                  aria-label="Move down"
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-muted hover:text-ink disabled:opacity-30"
                >
                  <ArrowDown className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => removeRow(index)}
                  aria-label={`Delete specification ${row.label || index + 1}`}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-muted hover:border-danger/40 hover:text-danger"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={addEmptyRow} className="rounded-full">
          <Plus className="size-3.5" aria-hidden />
          Add specification row
        </Button>
      </div>
    </div>
  );
}
