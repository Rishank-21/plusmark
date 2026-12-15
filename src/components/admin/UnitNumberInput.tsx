"use client";

import { useEffect, useState } from "react";
import {
  convertCmToUnit,
  convertDimensionToCm,
  convertGramsToUnit,
  convertWeightToGrams,
  type DimensionUnit,
  type WeightUnit
} from "@/lib/logistics/types";

interface UnitNumberInputProps {
  mode: "weight" | "dimension";
  unit: WeightUnit | DimensionUnit;
  canonicalValue: string;
  onCommitCanonical: (nextCanonical: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Controlled number input that renders and accepts user edits in the chosen display
 * unit (`g`/`kg` or `cm`/`mm`/`in`/`ft`) while reading/writing canonical grams & cm.
 */
export function UnitNumberInput({
  mode,
  unit,
  canonicalValue,
  onCommitCanonical,
  placeholder,
  ariaLabel,
  className
}: UnitNumberInputProps) {
  const formatCanonical = (rawCanon: string): string => {
    const clean = rawCanon.trim();
    if (!clean) return "";
    const n = Number(clean);
    if (!Number.isFinite(n) || n < 0) return "";
    const converted =
      mode === "weight"
        ? convertGramsToUnit(n, unit as WeightUnit)
        : convertCmToUnit(n, unit as DimensionUnit);
    return Number.isFinite(converted) ? String(converted) : "";
  };

  const [draft, setDraft] = useState<string>(() => formatCanonical(canonicalValue));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatCanonical(canonicalValue));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit, canonicalValue, focused]);

  const step = mode === "weight" ? (unit === "kg" ? "0.05" : "10") : unit === "mm" ? "1" : "0.1";

  return (
    <input
      type="number"
      step={step}
      min="0"
      aria-label={ariaLabel}
      placeholder={placeholder}
      className={className}
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setDraft(formatCanonical(canonicalValue));
      }}
      onChange={(e) => {
        const nextRaw = e.target.value;
        setDraft(nextRaw);
        const trimmed = nextRaw.trim();
        if (!trimmed) {
          onCommitCanonical("");
          return;
        }
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) return;
        const nextCanonical =
          mode === "weight"
            ? convertWeightToGrams(parsed, unit as WeightUnit)
            : convertDimensionToCm(parsed, unit as DimensionUnit);
        onCommitCanonical(String(nextCanonical));
      }}
    />
  );
}
