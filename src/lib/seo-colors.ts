import { productColours, swatchHexForColour } from "@/lib/product-colours";
import type { Product } from "@/types";

export interface ColorVariantHub {
  slug: string;
  name: string;
  hex: string;
  finishType: string;
  headline: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  contrastNote: string;
  bestFor: string[];
  faqs: { question: string; answer: string }[];
  matchesProduct: (p: Product) => boolean;
}

export const COLOR_VARIANT_HUBS: ColorVariantHub[] = [
  {
    slug: "blue",
    name: "Royal Blue",
    hex: swatchHexForColour("blue"),
    finishType: "Velvet Pin-Up Cloth",
    headline: "Royal Blue Velvet Notice & Pin-Up Boards",
    seoTitle: "Blue Velvet Notice Board & Lockable ADC Pin Board Price India",
    seoDescription:
      "Shop Royal Blue velvet cloth pin-up softboards and lockable Acrylic Door Cover (ADC) notice boards across Eco, Deluxe & Metallic frames.",
    keywords: ["blue notice board", "royal blue pin up board", "blue velvet softboard india", "blue cloth bulletin board"],
    contrastNote: "High white-paper contrast for printed circulars without looking visually harsh in modern school corridors and offices.",
    bestFor: ["School & college corridors", "Corporate offices & HR desks", "Coaching timetable walls"],
    faqs: [
      { question: "Does the blue velvet fade under tube lights?", answer: "Plusmark uses colourfast woven pin-up cloth engineered to keep rich royal blue contrast indoors over years." }
    ],
    matchesProduct: (p) =>
      productColours(p.slug, p.colours).some((c) => c.toLowerCase() === "blue" || c.toLowerCase() === "royal blue")
  },
  {
    slug: "green",
    name: "Green",
    hex: swatchHexForColour("green"),
    finishType: "Matte Green Chalkboard & Velvet Notice Cloth",
    headline: "Green Matte Chalkboards & Green Velvet Pin Boards",
    seoTitle: "Green Writing Chalkboards & Green Velvet Notice Boards India",
    seoDescription:
      "Browse Plusmark anti-glare green chalkboards (non-magnetic, magnetic & ceramic) plus forest green velvet pin-up notice boards across all sizes.",
    keywords: ["green chalkboard", "green notice board", "green velvet pin up board", "school matte green writing board"],
    contrastNote: "Matte green chalk surfaces eliminate glare for classrooms, while forest green velvet pin boards suit schools, clinics & clubs.",
    bestFor: ["School & JEE/NEET classrooms (Chalkboards)", "Hospital & pharmacy corridors (Pin Boards)", "Home study walls"],
    faqs: [
      { question: "Can I get both green chalkboards and green cloth notice boards?", answer: "Yes — Plusmark stocks matte green writing boards AND forest green cloth softboards in matching anodized aluminium frames." }
    ],
    matchesProduct: (p) =>
      p.categoryId === "chalk-boards" ||
      p.doubleSided ||
      productColours(p.slug, p.colours).some((c) => c.toLowerCase().includes("green"))
  },
  {
    slug: "maroon",
    name: "Maroon",
    hex: swatchHexForColour("maroon"),
    finishType: "Deep Velvet Pin-Up Cloth",
    headline: "Maroon Velvet Notice Boards & Lockable Display Cabinets",
    seoTitle: "Maroon Notice Board & Velvet Pin-Up Softboard Price India",
    seoDescription:
      "Rich maroon velvet pin-up boards, grooved welcome directory boards & key-locked Acrylic Door notice cabinets crafted in Ahmedabad.",
    keywords: ["maroon notice board", "maroon velvet pin board", "maroon lockable notice cabinet", "maroon bulletin board india"],
    contrastNote: "Classic heritage finish widely preferred by auditoriums, housing societies, banks, temples, and universities.",
    bestFor: ["Auditoriums & cultural trusts", "Residential housing society lobbies", "University exam circular walls"],
    faqs: [
      { question: "Can I order Maroon cloth inside Deluxe 45 mm ADC lockable cabinets?", answer: "Yes — open Metallic/Deluxe Notice Boards and lockable Single/Double-Door ADC cabinets are available with maroon velvet." }
    ],
    matchesProduct: (p) =>
      productColours(p.slug, p.colours).some((c) => c.toLowerCase() === "maroon")
  },
  {
    slug: "red",
    name: "Crimson Red",
    hex: swatchHexForColour("red"),
    finishType: "High-Visibility Velvet Cloth",
    headline: "Red Safety, Fire Notice & Velvet Pin-Up Boards",
    seoTitle: "Red Notice Board & Factory Safety Display Pin Board India",
    seoDescription:
      "High-visibility red velvet pin-up boards and lockable notice boards ideal for factory safety guidelines, fire escape maps & urgent circulars.",
    keywords: ["red notice board", "red safety pin board", "crimson softboard india", "factory safety notice board red"],
    contrastNote: "Draws instant visual attention in factory bays, emergency exits, warehouse dispatch floors, and busy notice walls.",
    bestFor: ["Factory EHS / Safety scoreboards", "Hospital emergency & duty circulars", "Club & event welcome boards"],
    faqs: [
      { question: "Do standard push pins hold firmly in Plusmark velvet softboards?", answer: "Yes — the high-density fibre softboard underneath holds thumbtacks and plastic pins securely without crumbling." }
    ],
    matchesProduct: (p) =>
      productColours(p.slug, p.colours).some((c) => c.toLowerCase() === "red")
  },
  {
    slug: "navy-blue",
    name: "Navy Blue",
    hex: swatchHexForColour("navy blue"),
    finishType: "Executive Dark Velvet Cloth",
    headline: "Navy Blue Executive Notice & Display Boards",
    seoTitle: "Navy Blue Velvet Notice Board & Office Pin Board Price India",
    seoDescription:
      "Formal navy blue velvet pin-up softboards and lockable acrylic door circular cabinets built for corporate offices, banks & institutions.",
    keywords: ["navy blue notice board", "dark blue pin up board", "navy velvet softboard india"],
    contrastNote: "Refined darker blue shade pairs cleanly with silver anodized aluminium frames and crisp white printed notices.",
    bestFor: ["Corporate conference lobbies", "Banking & government branches", "Executive reception walls"],
    faqs: [
      { question: "Is Navy Blue available in multiple board dimensions?", answer: "Select your required size (2×3 ft up to 4×8 ft) on any matching notice board page with Navy Blue selected." }
    ],
    matchesProduct: (p) =>
      productColours(p.slug, p.colours).some((c) => c.toLowerCase() === "navy blue")
  },
  {
    slug: "grey",
    name: "Slate Grey",
    hex: swatchHexForColour("grey"),
    finishType: "Modern Neutral Felt Cloth",
    headline: "Grey Minimalist Office & Home Pin-Up Boards",
    seoTitle: "Grey Notice Board & Minimalist Studio Pin Board Price India",
    seoDescription:
      "Modern slate grey fabric pin-up softboards and ADC display cabinets built for contemporary offices, architects, studios & study rooms.",
    keywords: ["grey notice board", "slate grey pin board", "modern office fabric pinboard india", "neutral grey softboard"],
    contrastNote: "Matches minimalist white, wood, and glass office interiors without distracting from pinned blueprints or moodboards.",
    bestFor: ["Architecture & design studios", "Tech startups & modern cabins", "Minimalist home workspaces"],
    faqs: [
      { question: "Can slate grey boards match aluminium dual-tone frames?", answer: "Yes — cool grey felt blends seamlessly with anodized silver aluminium and black/red corner accents." }
    ],
    matchesProduct: (p) =>
      productColours(p.slug, p.colours).some((c) => {
        const l = c.toLowerCase();
        return l.includes("grey") || l.includes("gray");
      })
  }
];

export function getColorVariantHub(slug: string): ColorVariantHub | undefined {
  return COLOR_VARIANT_HUBS.find((c) => c.slug === slug);
}

export function slugForColourName(colour: string): string | null {
  const l = colour.trim().toLowerCase();
  if (l === "blue" || l === "royal blue") return "blue";
  if (l === "navy blue") return "navy-blue";
  if (l.includes("green")) return "green";
  if (l === "maroon") return "maroon";
  if (l === "red") return "red";
  if (l.includes("grey") || l.includes("gray")) return "grey";
  return null;
}
