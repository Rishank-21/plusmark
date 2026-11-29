/**
 * Reusable admin presets & building blocks for fast product creation.
 * Persisted in Supabase `site_content` under `key = "admin_product_presets"`.
 */
import type { BoardType, SurfaceKind } from "@/types";

export interface ReusableSpecChip {
  id: string;
  label: string;
  value: string;
}

export interface ReusableSpecTemplate {
  id: string;
  name: string;
  description?: string;
  surface?: string;
  frame?: string;
  corners?: string;
  board_type?: BoardType;
  surface_kind?: SurfaceKind;
  magnetic?: boolean;
  double_sided?: boolean;
  specs: { label: string; value: string }[];
}

export interface AdminProductPresetsConfig {
  version: 1;
  chips: ReusableSpecChip[];
  templates: ReusableSpecTemplate[];
}

export const ADMIN_PRESETS_KEY = "admin_product_presets";

export interface StandardSizePreset {
  label: string;
  shortLabel: string;
  width_cm: number;
  height_cm: number;
}

export const STANDARD_BOARD_SIZES: StandardSizePreset[] = [
  { label: "1 x 1 ft", shortLabel: "1×1 ft", width_cm: 30, height_cm: 30 },
  { label: "1.5 x 2 ft", shortLabel: "1.5×2 ft", width_cm: 45, height_cm: 61 },
  { label: "2 x 3 ft", shortLabel: "2×3 ft", width_cm: 61, height_cm: 91 },
  { label: "3 x 4 ft", shortLabel: "3×4 ft", width_cm: 91, height_cm: 122 },
  { label: "4 x 4 ft", shortLabel: "4×4 ft", width_cm: 122, height_cm: 122 },
  { label: "5 x 4 ft", shortLabel: "5×4 ft", width_cm: 152, height_cm: 122 },
  { label: "6 x 4 ft", shortLabel: "6×4 ft", width_cm: 183, height_cm: 122 },
  { label: "8 x 4 ft", shortLabel: "8×4 ft", width_cm: 244, height_cm: 122 }
];

export const COMMON_SPEC_LABELS: string[] = [
  "Material",
  "Core",
  "Backing",
  "Surface finish",
  "Frame profile",
  "Mounting",
  "Colours",
  "Thickness",
  "Erasing",
  "Edge safety",
  "Packaging",
  "Warranty"
];

export const DEFAULT_SPEC_CHIPS: ReusableSpecChip[] = [
  { id: "chip-soft-core", label: "Core", value: "High-density soft board for firm pinning" },
  { id: "chip-mdf-core", label: "Core", value: "Warp-resistant honeycomb / MDF backing" },
  { id: "chip-dry-erase", label: "Erasing", value: "Smooth dry-erase finish with zero ghosting" },
  { id: "chip-mounting", label: "Mounting", value: "Wall-mountable vertical or landscape with included fixings" },
  { id: "chip-galvanized-back", label: "Backing", value: "Galvanised rust-proof rear sheet" },
  { id: "chip-transit-pack", label: "Packaging", value: "Reinforced corner protection for pan-India dispatch" },
  { id: "chip-colours-notice", label: "Colours", value: "Royal Blue, Navy Blue, Green, Maroon, Light Grey, Red" }
];

export const DEFAULT_SPEC_TEMPLATES: ReusableSpecTemplate[] = [
  {
    id: "tpl-white-hpl",
    name: "White Board · HPL Marker",
    description: "Standard non-magnetic dry-erase writing board",
    surface: "High Gloss Marker Grade HPL Sheet",
    frame: "Heavy-duty anodized aluminium frame",
    corners: "Signature ABS dual-tone corners",
    board_type: "non-magnetic",
    surface_kind: "marker",
    magnetic: false,
    double_sided: false,
    specs: [
      { label: "Core", value: "Warp-resistant MDF / honeycomb core" },
      { label: "Erasing", value: "Easy dry-wipe cleaning without ghosting" },
      { label: "Mounting", value: "Horizontal or vertical wall mounting" }
    ]
  },
  {
    id: "tpl-white-magnetic",
    name: "White Board · Magnetic Steel",
    description: "Magnetic dry-erase board for charts & offices",
    surface: "Resin-coated magnetic steel writing face",
    frame: "Anodized aluminium frame",
    corners: "ABS dual-tone safety corners",
    board_type: "magnetic",
    surface_kind: "marker",
    magnetic: true,
    double_sided: false,
    specs: [
      { label: "Core", value: "Galvanised steel bonded to high-density board" },
      { label: "Accessories", value: "Holds magnetic dusters, markers & pins" },
      { label: "Mounting", value: "Wall-mountable with rear fixing channels" }
    ]
  },
  {
    id: "tpl-notice-blazer",
    name: "Notice Board · Blazer Cloth",
    description: "Soft pin-up cloth notice board for schools & offices",
    surface: "2 mm Blazer Cloth fabric",
    frame: "Ribbed aluminium anodized frame",
    corners: "ABS dual-tone corners",
    board_type: "n/a",
    surface_kind: "pin-up",
    magnetic: false,
    double_sided: false,
    specs: [
      { label: "Core", value: "Soft pin-friendly core for repeated pinning" },
      { label: "Colours", value: "Royal Blue, Navy Blue, Dark Green, Maroon, Grey, Red" },
      { label: "Mounting", value: "Wall-hanging loops / concealed brackets" }
    ]
  },
  {
    id: "tpl-chalk-classroom",
    name: "Chalk Board · Classroom Matte",
    description: "Glare-free chalkboard for dust or liquid chalk",
    surface: "Hardcore Chalk Grade matte HPL sheet",
    frame: "Anodized aluminium frame",
    corners: "ABS dual-tone corners",
    board_type: "non-magnetic",
    surface_kind: "chalk",
    magnetic: false,
    double_sided: false,
    specs: [
      { label: "Visibility", value: "Anti-glare matte green / black face" },
      { label: "Cleaning", value: "Wipes clean with dry duster or damp cloth" },
      { label: "Mounting", value: "Wall-mountable with sturdy frame channel" }
    ]
  }
];

export function buildDefaultAdminPresets(): AdminProductPresetsConfig {
  return {
    version: 1,
    chips: DEFAULT_SPEC_CHIPS,
    templates: DEFAULT_SPEC_TEMPLATES
  };
}

export function normalizeAdminPresets(raw: unknown): AdminProductPresetsConfig {
  const defaults = buildDefaultAdminPresets();
  if (!raw || typeof raw !== "object") return defaults;
  const obj = raw as { chips?: unknown; templates?: unknown };

  const chips: ReusableSpecChip[] = Array.isArray(obj.chips)
    ? obj.chips.flatMap((c, i) => {
        if (!c || typeof c !== "object") return [];
        const item = c as Record<string, unknown>;
        const label = typeof item.label === "string" ? item.label.trim() : "";
        const value = typeof item.value === "string" ? item.value.trim() : "";
        if (!label || !value) return [];
        return [{ id: typeof item.id === "string" && item.id ? item.id : `chip-${i}`, label, value }];
      })
    : defaults.chips;

  const templates: ReusableSpecTemplate[] = Array.isArray(obj.templates)
    ? obj.templates.flatMap((t, i) => {
        if (!t || typeof t !== "object") return [];
        const item = t as Record<string, unknown>;
        const name = typeof item.name === "string" ? item.name.trim() : "";
        if (!name) return [];
        const specs = Array.isArray(item.specs)
          ? item.specs.flatMap((s) => {
              if (!s || typeof s !== "object") return [];
              const row = s as Record<string, unknown>;
              const l = typeof row.label === "string" ? row.label.trim() : "";
              const v = typeof row.value === "string" ? row.value.trim() : "";
              return l ? [{ label: l, value: v }] : [];
            })
          : [];
        return [{
          id: typeof item.id === "string" && item.id ? item.id : `tpl-${i}`,
          name,
          description: typeof item.description === "string" ? item.description : undefined,
          surface: typeof item.surface === "string" ? item.surface : undefined,
          frame: typeof item.frame === "string" ? item.frame : undefined,
          corners: typeof item.corners === "string" ? item.corners : undefined,
          board_type:
            item.board_type === "non-magnetic" || item.board_type === "magnetic" || item.board_type === "ceramic" || item.board_type === "n/a"
              ? item.board_type
              : undefined,
          surface_kind:
            item.surface_kind === "marker" || item.surface_kind === "chalk" || item.surface_kind === "pin-up" || item.surface_kind === "other"
              ? item.surface_kind
              : undefined,
          magnetic: typeof item.magnetic === "boolean" ? item.magnetic : undefined,
          double_sided: typeof item.double_sided === "boolean" ? item.double_sided : undefined,
          specs
        }];
      })
    : defaults.templates;

  return {
    version: 1,
    chips: chips.length > 0 || Array.isArray(obj.chips) ? chips : defaults.chips,
    templates: templates.length > 0 || Array.isArray(obj.templates) ? templates : defaults.templates
  };
}

export function makePresetId(prefix: string, name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "preset";
  return `${prefix}-${base}-${Date.now().toString(36).slice(-4)}`;
}
