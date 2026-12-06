import { CATALOG_COPY } from "@/lib/catalog-copy";
import { products } from "@/lib/catalog";

const COLOUR_LINE = /^(?:felt )?colours\s*[—-]\s*(.+)$/i;
const ABOUT_COLOUR_LINE = /available colours:\s*([^.]+)/i;

const COLOUR_SWATCH_MAP: Record<string, string> = {
  blue: "#1D55C0",
  "royal blue": "#1D55C0",
  "navy blue": "#172B4D",
  green: "#1A7A42",
  "dark green": "#145A32",
  maroon: "#6D1B2B",
  red: "#C62828",
  grey: "#7D8592",
  gray: "#7D8592",
  "light grey": "#A0A8B4",
  "dark grey": "#4A525D"
};

export function swatchHexForColour(name: string): string {
  return COLOUR_SWATCH_MAP[name.trim().toLowerCase()] ?? "#64748B";
}

function parseColourList(raw: string): string[] {
  return raw
    .split(/,\s*|\s+and\s+/i)
    .map((colour) => colour.trim().replace(/\.$/, ""))
    .filter(Boolean);
}

/**
 * Published colour choices for a product: prefers explicit Excel/DB product colours
 * first, then falls back to the catalogue's "Colours —" or "Available colours:" lines.
 */
export function productColours(slug: string, explicitColours?: string[] | null): string[] {
  if (explicitColours && explicitColours.length > 0) return explicitColours;
  const prod = products.find((p) => p.slug === slug);
  if (prod?.colours && prod.colours.length > 0) return prod.colours;
  const entry = CATALOG_COPY[slug];
  if (!entry) return [];
  for (const line of entry.built) {
    const match = line.match(COLOUR_LINE);
    if (match) return parseColourList(match[1]);
  }
  for (const line of entry.about) {
    const match = line.match(ABOUT_COLOUR_LINE);
    if (match) return parseColourList(match[1]);
  }
  return [];
}

export function cartItemColourLabel(colour: string | null | undefined): string {
  return colour ? ` · ${colour}` : "";
}
