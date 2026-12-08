"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check as CheckIcon, Moon, Plus, RotateCcw, Save, Sparkles, Sun, Trash2 } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { Check, ErrorLine, Loading, Pick, Pill, Section } from "@/components/admin/kit";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { db, revalidateStorefront, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import {
  bestContrastInk,
  buildDefaultStorefrontTheme,
  contrastRatio,
  DEFAULT_OFFER_STRIP_ITEMS,
  derivePaletteTokens,
  isDarkColor,
  normalizeHex,
  normalizeStorefrontTheme,
  OFFER_STRIP_PRESETS,
  THEME_PRESETS,
  type OfferStripItemConfig,
  type OfferStripPreset,
  type OfferStripThemeConfig,
  type StorefrontThemeConfig,
  type ThemeMode,
  type ThemePalette
} from "@/lib/storefront-theme";
import { useToast } from "@/state/toast";

interface ColorFieldSpec {
  key: keyof ThemePalette;
  label: string;
  hint: string;
}

const COLOR_GROUPS: { title: string; fields: ColorFieldSpec[] }[] = [
  {
    title: "Surfaces & hero canvas",
    fields: [
      { key: "bg", label: "Page background", hint: "Main storefront canvas" },
      { key: "surface", label: "Card & top header", hint: "Cards, search bar and dropdown panels" },
      { key: "surfaceMuted", label: "Subtle / section tint", hint: "Light bands & hover fills" }
    ]
  },
  {
    title: "Typography & borders",
    fields: [
      { key: "text", label: "Primary text", hint: "Headings, body copy & links" },
      { key: "textMuted", label: "Muted text", hint: "Captions & product specs" },
      { key: "border", label: "Borders & dividers", hint: "Card outlines and section lines" }
    ]
  },
  {
    title: "Buttons, accents & header strip",
    fields: [
      { key: "primary", label: "Primary button / accent", hint: "Add to cart, Checkout CTA & active tabs" },
      { key: "onPrimary", label: "Text on primary button", hint: "Button label & icon contrast" },
      { key: "shell", label: "Category strip & footer", hint: "Row 2 nav bar and footer background" },
      { key: "onShell", label: "Text on strip & footer", hint: "Nav labels and footer links" },
      { key: "rating", label: "Rating & star accent", hint: "Review stars" }
    ]
  }
];

function ColorField({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (nextHex: string) => void;
}) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-line bg-surface p-2.5 sm:gap-3">
      <label className="relative block size-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-line">
        <input
          type="color"
          aria-label={`${label} color picker`}
          value={normalizeHex(value, "#141413")}
          onChange={(e) => {
            const hex = e.target.value.toUpperCase();
            setText(hex);
            onChange(hex);
          }}
          className="absolute -inset-2 size-14 cursor-pointer border-0 bg-transparent p-0"
        />
      </label>
      <p className="min-w-0 flex-1 truncate text-caption font-medium text-ink">{label}</p>
      <input
        type="text"
        aria-label={`${label} hex value`}
        value={text}
        onChange={(e) => {
          const val = e.target.value;
          setText(val);
          if (/^#?[0-9a-f]{6}$/i.test(val.trim())) {
            onChange(normalizeHex(val, value));
          }
        }}
        onBlur={() => setText(value)}
        maxLength={7}
        className="h-8 w-20 shrink-0 rounded-lg border-0 bg-subtle/60 px-2 text-center font-mono text-caption uppercase text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15 sm:w-22"
      />
    </div>
  );
}

export function ThemeManager() {
  const toast = useToast();
  const q = useAdminQuery(async () => {
    const { data, error } = await db()
      .from("site_content")
      .select("value")
      .eq("key", "storefront_theme")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data?.value ? normalizeStorefrontTheme(data.value) : null;
  });

  const [draft, setDraft] = useState<StorefrontThemeConfig>(() => buildDefaultStorefrontTheme());
  const [editingMode, setEditingMode] = useState<ThemeMode>("light");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (q.data === undefined) return;
    const loaded = q.data ?? buildDefaultStorefrontTheme();
    setDraft(loaded);
    setEditingMode(loaded.defaultMode);
    setDirty(false);
  }, [q.data]);

  const activePalette = editingMode === "dark" ? draft.dark : draft.light;

  const updateDraft = (updater: (cur: StorefrontThemeConfig) => StorefrontThemeConfig) => {
    setDraft((cur) => updater(cur));
    setDirty(true);
  };

  const patchPaletteColor = (key: keyof ThemePalette, hex: string) => {
    updateDraft((cur) => {
      const updated = derivePaletteTokens(
        {
          ...cur[editingMode],
          [key]: hex
        },
        key
      );
      return {
        ...cur,
        presetId: "custom",
        [editingMode]: updated
      };
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateDraft((cur) => ({
      ...cur,
      presetId: preset.id,
      light: { ...preset.light },
      dark: { ...preset.dark }
    }));
  };

  const applyOfferPreset = (preset: OfferStripPreset) => {
    updateDraft((cur) => ({
      ...cur,
      offerStrip: {
        ...cur.offerStrip,
        presetId: preset.id,
        bg: preset.bg,
        text: preset.text,
        accent: preset.accent,
        onAccent: preset.onAccent,
        border: preset.border
      }
    }));
  };

  const patchOfferStrip = (patch: Partial<OfferStripThemeConfig>, markCustom = true) => {
    updateDraft((cur) => {
      const merged = { ...cur.offerStrip, ...patch };
      if (markCustom) merged.presetId = "custom";
      return { ...cur, offerStrip: merged };
    });
  };

  const updateOfferItems = (updater: (items: OfferStripItemConfig[]) => OfferStripItemConfig[]) => {
    updateDraft((cur) => ({
      ...cur,
      offerStrip: {
        ...cur.offerStrip,
        items: updater(cur.offerStrip.items ?? DEFAULT_OFFER_STRIP_ITEMS)
      }
    }));
  };

  const moveOfferItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    updateOfferItems((list) => {
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const fixContrastForEditingMode = () => {
    updateDraft((cur) => {
      const p = cur[editingMode];
      const darkCanvas = isDarkColor(p.bg);
      const next: ThemePalette = derivePaletteTokens({
        ...p,
        text: bestContrastInk(p.bg, "#FAF9F6", "#141413"),
        textMuted: darkCanvas ? "#B4B7C0" : "#57544E",
        onPrimary: bestContrastInk(p.primary, "#FFFFFF", "#111110"),
        onShell: bestContrastInk(p.shell, "#FAF9F6", "#141413")
      });
      return { ...cur, presetId: "custom", [editingMode]: next };
    });
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const normalized = normalizeStorefrontTheme(draft);
      const { error } = await db()
        .from("site_content")
        .upsert({ key: "storefront_theme", value: normalized as unknown as Json });
      if (error) throw new Error(error.message);
      setDraft(normalized);
      setDirty(false);
      void revalidateStorefront("site-content");
      toast.push("Storefront theme saved & published.", "success");
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const resetToDefault = () => {
    if (!window.confirm("Reset all storefront Light and Dark colors back to Plusmark Editorial default?")) return;
    setDraft(buildDefaultStorefrontTheme());
    setEditingMode("light");
    setDirty(true);
  };

  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;
  if (q.loading && q.data === undefined) return <Loading what="Loading storefront theme" />;

  const textContrast = contrastRatio(activePalette.text, activePalette.bg);
  const ctaContrast = contrastRatio(activePalette.onPrimary, activePalette.primary);
  const shellContrast = contrastRatio(activePalette.onShell, activePalette.shell);
  const offerContrast = contrastRatio(draft.offerStrip.text, draft.offerStrip.bg);

  return (
    <>
      <AdminPageHeader
        title="Theme"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Theme" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {dirty && <Pill tone="amber">Unsaved</Pill>}
            <StorefrontLink
              href="/"
              target="_blank"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-subtle px-3.5 text-caption font-medium text-ink transition-colors hover:bg-hair"
            >
              Preview
            </StorefrontLink>
            <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair" onClick={resetToDefault}>
              <RotateCcw className="size-3.5" aria-hidden />
              Reset
            </Button>
            <Button type="button" size="sm" className="rounded-full" loading={saving} disabled={saving} onClick={() => void saveAll()}>
              <Save className="size-3.5" aria-hidden />
              Publish
            </Button>
          </div>
        }
      />

      <div className="flex flex-col gap-5">
        {/* Preset Library */}
        <Section title="Presets">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {THEME_PRESETS.map((preset) => {
              const active = draft.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={classNames(
                    "flex flex-col justify-between gap-3 rounded-2xl p-3.5 text-left transition-all",
                    active ? "bg-surface ring-2 ring-primary/35 shadow-sm" : "bg-surface/75 hover:bg-surface"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-body-sm font-semibold text-ink">{preset.name}</p>
                      <p className="mt-0.5 text-caption text-muted">{preset.tagline}</p>
                    </div>
                    {active && <CheckIcon className="size-4 shrink-0 text-primary" aria-hidden />}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1" title="Light palette swatches">
                      <span className="text-[0.6875rem] text-muted">L</span>
                      {[preset.light.bg, preset.light.primary, preset.light.shell].map((c, idx) => (
                        <span key={idx} className="size-4 rounded-full" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <div className="flex items-center gap-1" title="Dark palette swatches">
                      <span className="text-[0.6875rem] text-muted">D</span>
                      {[preset.dark.bg, preset.dark.primary, preset.dark.shell].map((c, idx) => (
                        <span key={idx} className="size-4 rounded-full" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Section>

        {/* Storefront Toggle & Default Mode */}
        <Section title="Header & default mode">
          <div className="grid gap-4 sm:grid-cols-3">
            <Pick
              label="Default mode"
              value={draft.defaultMode}
              onChange={(v) => updateDraft((cur) => ({ ...cur, defaultMode: v === "dark" ? "dark" : "light" }))}
              options={[
                ["light", "Light"],
                ["dark", "Dark"]
              ]}
            />
            <div className="flex items-end pb-1">
              <Check
                label="Show light / dark switch in header"
                checked={draft.showFrontendToggle}
                onChange={(showFrontendToggle) => updateDraft((cur) => ({ ...cur, showFrontendToggle }))}
              />
            </div>
            <div className="flex items-end pb-1">
              <Check
                label="Show preset switcher in header"
                checked={draft.showPresetTester}
                onChange={(showPresetTester) => updateDraft((cur) => ({ ...cur, showPresetTester }))}
              />
            </div>
          </div>
        </Section>

        {/* Scrolling Offer Strip Theme (Paper Bill Cut, Content & Colors) */}
        <Section
          title="Scrolling offer strip (below header)"
          aside={
            <div className="flex flex-wrap items-center gap-4">
              <Check
                label="Show strip"
                checked={draft.offerStrip.enabled}
                onChange={(enabled) => patchOfferStrip({ enabled }, false)}
              />
              <Check
                label="Paper bill cut edge"
                checked={draft.offerStrip.paperCut}
                onChange={(paperCut) => patchOfferStrip({ paperCut }, false)}
              />
              <Check
                label="Auto delivery threshold"
                checked={draft.offerStrip.showDeliveryOffer}
                onChange={(showDeliveryOffer) => patchOfferStrip({ showDeliveryOffer }, false)}
              />
              <Check
                label="Auto active coupons"
                checked={draft.offerStrip.showActiveCoupons}
                onChange={(showActiveCoupons) => patchOfferStrip({ showActiveCoupons }, false)}
              />
            </div>
          }
        >
          <div id="offer-strip" className="flex flex-col gap-5">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {OFFER_STRIP_PRESETS.map((preset) => {
                const active = draft.offerStrip.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyOfferPreset(preset)}
                    className={classNames(
                      "flex flex-col justify-between gap-2.5 rounded-xl border p-3 text-left transition-all",
                      active ? "border-primary bg-surface ring-2 ring-primary/25 shadow-xs" : "border-line bg-surface/80 hover:border-line-strong hover:bg-surface"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-caption font-semibold text-ink">{preset.name}</p>
                        <p className="mt-0.5 text-[0.6875rem] leading-snug text-muted">{preset.tagline}</p>
                      </div>
                      {active && <CheckIcon className="size-3.5 shrink-0 text-primary" aria-hidden />}
                    </div>
                    <div
                      className="flex items-center justify-between rounded-md px-2 py-1 text-[0.625rem] font-semibold"
                      style={{
                        backgroundColor: preset.bg,
                        color: preset.text,
                        borderTop: `1px dashed ${preset.border}`
                      }}
                    >
                      <span>Free Delivery</span>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[0.5625rem] font-bold"
                        style={{ backgroundColor: preset.accent, color: preset.onAccent }}
                      >
                        FLAT100
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <ColorField label="Strip sky / fill" value={draft.offerStrip.bg} onChange={(bg) => patchOfferStrip({ bg })} />
              <ColorField label="Offer text" value={draft.offerStrip.text} onChange={(text) => patchOfferStrip({ text })} />
              <ColorField label="Coupon pill bg" value={draft.offerStrip.accent} onChange={(accent) => patchOfferStrip({ accent })} />
              <ColorField label="Text on pill" value={draft.offerStrip.onAccent} onChange={(onAccent) => patchOfferStrip({ onAccent })} />
              <ColorField label="Bill cut line" value={draft.offerStrip.border} onChange={(border) => patchOfferStrip({ border })} />
            </div>

            {/* Editable Offer Announcements & Scroll Speed */}
            <div className="flex flex-col gap-3 rounded-2xl bg-page/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-body-sm font-bold text-ink">Offer Strip Announcements</h3>
                  <p className="text-caption text-muted">
                    Add, edit, reorder, or hide the scrolling offer messages shown below the storefront header.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[0.6875rem] font-semibold text-muted">Speed:</span>
                  {(
                    [
                      ["Fast (22s)", 22],
                      ["Normal (34s)", 34],
                      ["Calm (48s)", 48]
                    ] as const
                  ).map(([lbl, secs]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => patchOfferStrip({ speedSeconds: secs }, false)}
                      className={classNames(
                        "rounded-full px-2.5 py-1 text-[0.6875rem] font-medium transition-colors",
                        (draft.offerStrip.speedSeconds ?? 34) === secs
                          ? "bg-ink font-semibold text-page"
                          : "bg-surface text-muted hover:text-ink"
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {draft.offerStrip.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className={classNames(
                      "grid items-center gap-2 rounded-xl bg-surface p-2.5 sm:grid-cols-[auto_1fr_9rem_10rem_auto]",
                      item.enabled === false && "opacity-55"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={item.enabled !== false}
                      onChange={(e) =>
                        updateOfferItems((list) =>
                          list.map((it, j) => (j === idx ? { ...it, enabled: e.target.checked } : it))
                        )
                      }
                      aria-label={`Show offer line ${idx + 1}`}
                      className="size-4 accent-[var(--color-primary,#0284c7)]"
                    />
                    <input
                      value={item.label}
                      onChange={(e) =>
                        updateOfferItems((list) =>
                          list.map((it, j) => (j === idx ? { ...it, label: e.target.value } : it))
                        )
                      }
                      placeholder="Announcement text (e.g. Flat 10% OFF on Chalk Boards)"
                      maxLength={140}
                      className="h-9 rounded-lg border border-line-strong bg-page px-2.5 text-caption font-medium text-ink focus:border-primary focus:bg-surface focus:outline-none"
                    />
                    <input
                      value={item.code ?? ""}
                      onChange={(e) =>
                        updateOfferItems((list) =>
                          list.map((it, j) =>
                            j === idx ? { ...it, code: e.target.value.toUpperCase() } : it
                          )
                        )
                      }
                      placeholder="Badge code (opt.)"
                      maxLength={32}
                      className="h-9 rounded-lg border border-line-strong bg-page px-2.5 font-mono text-caption uppercase text-ink focus:border-primary focus:bg-surface focus:outline-none"
                    />
                    <input
                      value={item.href ?? ""}
                      onChange={(e) =>
                        updateOfferItems((list) =>
                          list.map((it, j) => (j === idx ? { ...it, href: e.target.value } : it))
                        )
                      }
                      placeholder="/shop (link opt.)"
                      maxLength={200}
                      className="h-9 rounded-lg border border-line-strong bg-page px-2.5 text-caption text-ink focus:border-primary focus:bg-surface focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveOfferItem(idx, -1)}
                        aria-label="Move offer up"
                        className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink disabled:opacity-35"
                      >
                        <ArrowUp className="size-3.5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.offerStrip.items.length - 1}
                        onClick={() => moveOfferItem(idx, 1)}
                        aria-label="Move offer down"
                        className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink disabled:opacity-35"
                      >
                        <ArrowDown className="size-3.5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateOfferItems((list) => list.filter((_, j) => j !== idx))
                        }
                        aria-label="Remove offer line"
                        className="rounded-lg p-1.5 text-muted hover:bg-danger-wash hover:text-danger"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      updateOfferItems((list) => [
                        ...list,
                        {
                          id: `offer-${Date.now().toString(36)}`,
                          label: "New Festival / School Offer — Order Online",
                          href: "/shop",
                          enabled: true
                        }
                      ])
                    }
                    className="rounded-full !border-0 !bg-surface text-ink hover:!bg-hair"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Add offer line
                  </Button>
                  <button
                    type="button"
                    onClick={() =>
                      updateOfferItems(() => DEFAULT_OFFER_STRIP_ITEMS.map((item) => ({ ...item })))
                    }
                    className="rounded-full px-3 py-1.5 text-caption font-medium text-muted hover:text-ink"
                  >
                    Reset default lines
                  </button>
                </div>
                <p className="text-[0.6875rem] text-muted">
                  Click &ldquo;Save &amp; publish&rdquo; at the top right when finished.
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* Custom Color Pickers + Live Mini-Preview */}
        <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
          <Section
            title="Colors"
            aside={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full bg-surface p-0.5">
                  <button
                    type="button"
                    onClick={() => setEditingMode("light")}
                    className={classNames(
                      "inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-caption font-medium transition-colors",
                      editingMode === "light" ? "bg-ink text-page" : "text-muted hover:text-ink"
                    )}
                  >
                    <Sun className="size-3.5" aria-hidden />
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMode("dark")}
                    className={classNames(
                      "inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-caption font-medium transition-colors",
                      editingMode === "dark" ? "bg-ink text-page" : "text-muted hover:text-ink"
                    )}
                  >
                    <Moon className="size-3.5" aria-hidden />
                    Dark
                  </button>
                </div>
                <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" onClick={fixContrastForEditingMode}>
                  <Sparkles className="size-3.5" aria-hidden />
                  Auto-contrast
                </Button>
              </div>
            }
          >
            <div className="flex min-w-0 flex-col gap-5">
              {COLOR_GROUPS.map((group) => (
                <div key={group.title} className="min-w-0">
                  <h3 className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-muted">
                    {group.title}
                  </h3>
                  <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {group.fields.map((field) => (
                      <ColorField
                        key={`${editingMode}-${field.key}`}
                        label={field.label}
                        value={String(activePalette[field.key])}
                        onChange={(hex) => patchPaletteColor(field.key, hex)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <div className="flex min-w-0 flex-col gap-4">
            <Section title={`Live preview (${editingMode})`}>
              {/* Live Storefront Mini Preview using exact inline palette values */}
              <div
                className="overflow-hidden rounded-2xl shadow-sm"
                style={{
                  backgroundColor: activePalette.bg,
                  color: activePalette.text
                }}
              >
                {/* Row 1 Search Header */}
                <div
                  className="flex items-center justify-between gap-2 px-3 py-2.5"
                  style={{
                    backgroundColor: activePalette.surface
                  }}
                >
                  <span className="font-display text-body-sm font-extrabold tracking-tight" style={{ color: activePalette.text }}>
                    plusmark
                  </span>
                  <span
                    className="flex-1 rounded-full px-2.5 py-1 text-[0.6875rem]"
                    style={{
                      backgroundColor: activePalette.surfaceMuted,
                      color: activePalette.textMuted
                    }}
                  >
                    Search boards…
                  </span>
                  <span className="text-[0.6875rem] font-medium" style={{ color: activePalette.text }}>
                    Cart
                  </span>
                </div>

                {/* Row 2 Category Strip */}
                <div
                  className="flex flex-wrap items-center gap-3 px-3 py-1.5 text-[0.625rem] font-semibold uppercase tracking-[0.1em]"
                  style={{
                    backgroundColor: activePalette.shell,
                    color: activePalette.onShell
                  }}
                >
                  <span>All Boards</span>
                  <span className="opacity-80">White Boards</span>
                  <span className="opacity-80">Ceramic</span>
                </div>

                {/* Row 3 Scrolling Offer Strip Paper Bill Preview (Below Header) */}
                {draft.offerStrip.enabled && (
                  <div className={draft.offerStrip.paperCut ? "relative z-10 -mb-[6px]" : "relative z-10"}>
                    <div
                      className="flex items-center justify-between gap-2 px-3 py-1.5 text-[0.625rem] font-semibold"
                      style={{
                        backgroundColor: draft.offerStrip.bg,
                        color: draft.offerStrip.text,
                        borderBottom: `1px dashed ${draft.offerStrip.border}`
                      }}
                    >
                      <span className="truncate">
                        {[
                          draft.offerStrip.showDeliveryOffer ? "Free Delivery above ₹999" : null,
                          ...draft.offerStrip.items.filter((it) => it.enabled !== false && it.label.trim()).map((it) => it.label)
                        ]
                          .filter(Boolean)
                          .slice(0, 2)
                          .join(" | ") || "Scrolling Offer Strip"}
                      </span>
                      <span
                        className="shrink-0 rounded border border-dashed px-1.5 py-0.5 font-mono text-[0.5625rem] font-bold"
                        style={{
                          backgroundColor: draft.offerStrip.accent,
                          color: draft.offerStrip.onAccent,
                          borderColor: draft.offerStrip.border
                        }}
                      >
                        FLAT100
                      </span>
                    </div>
                    {draft.offerStrip.paperCut && (
                      <div
                        className="h-[6px] w-full"
                        style={{
                          backgroundColor: draft.offerStrip.bg,
                          WebkitMaskImage:
                            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='6' viewBox='0 0 12 6'%3E%3Cpolygon fill='black' points='0,0 12,0 6,6'/%3E%3C/svg%3E\")",
                          maskImage:
                            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='6' viewBox='0 0 12 6'%3E%3Cpolygon fill='black' points='0,0 12,0 6,6'/%3E%3C/svg%3E\")",
                          WebkitMaskSize: "12px 6px",
                          maskSize: "12px 6px",
                          WebkitMaskRepeat: "repeat-x",
                          maskRepeat: "repeat-x"
                        }}
                        aria-hidden
                      />
                    )}
                  </div>
                )}

                {/* Hero & Sample Card */}
                <div className="space-y-3 p-4">
                  <div className="space-y-1.5">
                    <p className="text-[0.625rem] uppercase tracking-[0.12em]" style={{ color: activePalette.textMuted }}>
                      Plusmark · Ahmedabad
                    </p>
                    <p className="font-display text-h4 font-extrabold leading-tight" style={{ color: activePalette.text }}>
                      Writing &amp; display boards built to size
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <span
                      className="inline-flex h-8 items-center rounded-full px-3.5 text-caption font-semibold"
                      style={{
                        backgroundColor: activePalette.primary,
                        color: activePalette.onPrimary
                      }}
                    >
                      Explore boards
                    </span>
                    <span
                      className="inline-flex h-8 items-center rounded-full px-3.5 text-caption font-medium"
                      style={{
                        backgroundColor: activePalette.surfaceMuted,
                        color: activePalette.text
                      }}
                    >
                      Custom quote
                    </span>
                  </div>

                  <div
                    className="rounded-xl p-3"
                    style={{
                      backgroundColor: activePalette.surfaceMuted
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-body-sm font-semibold" style={{ color: activePalette.text }}>
                          Metallic Premium White Board
                        </p>
                        <p className="text-caption" style={{ color: activePalette.textMuted }}>
                          3×4 – 8×4 ft · ★ 4.9
                        </p>
                      </div>
                      <span className="text-body-sm font-bold" style={{ color: activePalette.text }}>
                        ₹4,020
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* WCAG Readability Checks */}
              <div className="mt-4 flex flex-col gap-2">
                <p className="text-caption font-semibold uppercase tracking-[0.06em] text-muted">
                  Readability checks
                </p>
                {[
                  { label: "Text on page background", ratio: textContrast },
                  { label: "CTA text on primary button", ratio: ctaContrast },
                  { label: "Nav label on category strip", ratio: shellContrast },
                  { label: "Offer strip readability", ratio: offerContrast }
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-2 text-caption">
                    <span className="text-muted">{item.label}</span>
                    <Pill tone={item.ratio >= 4.5 ? "green" : "amber"}>
                      {item.ratio.toFixed(1)}:1 {item.ratio >= 4.5 ? "Clear" : "Low contrast"}
                    </Pill>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </div>
      </div>
    </>
  );
}
