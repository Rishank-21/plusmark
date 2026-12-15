import type { Product, Variant } from "@/types";

export interface SizeVariantHub {
  slug: string;
  label: string;
  altLabels: string[];
  widthFt: number;
  heightFt: number;
  cmLabel: string;
  sqFt: number;
  idealRoom: string;
  viewingDistance: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  faqs: { question: string; answer: string }[];
}

export const SIZE_VARIANT_HUBS: SizeVariantHub[] = [
  {
    slug: "1x1-ft",
    label: "1 x 1 ft",
    altLabels: ["1×1 ft", "1 by 1 ft", "30x30 cm"],
    widthFt: 1,
    heightFt: 1,
    cmLabel: "30 × 30 cm",
    sqFt: 1,
    idealRoom: "Desk notes, fridge-side kitchen reminders, key hanger cabinets & bedside memos",
    viewingDistance: "Up to 1.5 m",
    seoTitle: "1x1 ft Whiteboard & Notice Board Price India (30x30 cm)",
    seoDescription: "Shop compact 1×1 ft (30×30 cm) dry-erase whiteboards, chalkboards & pin notice boards direct from Plusmark. Ideal for study desks & wall organizers.",
    keywords: ["1x1 whiteboard", "1x1 ft white board price", "30x30 cm board", "small desk whiteboard india"],
    faqs: [
      { question: "What is 1×1 ft in centimetres?", answer: "1×1 ft equals 30×30 cm (square compact format), easy to mount near any study table or kitchen wall." },
      { question: "Which series come in 1×1 ft?", answer: "Available in Eco Regular and Eco Premium across whiteboards, magnetic boards, chalkboards, and velvet pin-up boards." }
    ]
  },
  {
    slug: "1x1-5-ft",
    label: "1 x 1.5 ft",
    altLabels: ["1.5x1 ft", "1×1.5 ft", "30x45 cm"],
    widthFt: 1,
    heightFt: 1.5,
    cmLabel: "30 × 45 cm",
    sqFt: 1.5,
    idealRoom: "Toddler writing slates, kids four-line practice boards, kitchen grocery lists",
    viewingDistance: "1 – 2 m",
    seoTitle: "1x1.5 ft Kids Whiteboard, Chalkboard & Notice Board Price India",
    seoDescription: "Buy 1×1.5 ft (30×45 cm) compact dry-erase whiteboards, kids practice boards & velvet pin boards online with pan-India dispatch & GST invoice.",
    keywords: ["1x1.5 whiteboard price", "1.5x1 ft board", "30x45 cm whiteboard", "kids mini whiteboard"],
    faqs: [
      { question: "Is 1×1.5 ft enough for preschool and nursery kids?", answer: "Yes, 1×1.5 ft fits comfortably in school bags or beside a bedside study shelf for handwriting and spelling drills." }
    ]
  },
  {
    slug: "1x2-ft",
    label: "1 x 2 ft",
    altLabels: ["2x1 ft", "1×2 ft", "30x60 cm"],
    widthFt: 1,
    heightFt: 2,
    cmLabel: "30 × 60 cm",
    sqFt: 2,
    idealRoom: "Narrow pillar walls, hostel wardrobe doors, study timetables & pantry schedules",
    viewingDistance: "1.5 – 2.5 m",
    seoTitle: "1x2 ft Slim Wall Whiteboard & Pin Board India (30x60 cm)",
    seoDescription: "Shop 1×2 ft (30×60 cm) slim vertical or horizontal whiteboards, magnetic slates & notice boards crafted in Ahmedabad with pan-India delivery.",
    keywords: ["1x2 ft whiteboard", "2x1 ft wall board", "30x60 cm whiteboard", "narrow wall notice board"],
    faqs: [
      { question: "Can a 1×2 ft board be hung vertically on a narrow wall?", answer: "Yes — mounting brackets let you hang 1×2 ft either horizontally above a desk or vertically beside a door frame." }
    ]
  },
  {
    slug: "1-5x2-ft",
    label: "1.5 x 2 ft",
    altLabels: ["2x1.5 ft", "1.5×2 ft", "45x60 cm"],
    widthFt: 1.5,
    heightFt: 2,
    cmLabel: "45 × 60 cm",
    sqFt: 3,
    idealRoom: "Kids home study, Class 1–6 homework boards, work-from-home desk reminders & combo pin boards",
    viewingDistance: "1.5 – 3 m",
    seoTitle: "1.5x2 ft Whiteboard, Magnetic & Notice Board Price India (45x60 cm)",
    seoDescription: "Best-selling 1.5×2 ft (45×60 cm) dry-erase marker boards, 2-in-1 chalk/white boards & lockable notice boards for kids and WFH desks.",
    keywords: ["1.5x2 whiteboard price", "45x60 cm whiteboard", "small study whiteboard india", "1.5 by 2 feet board"],
    faqs: [
      { question: "Is 1.5×2 ft popular for home study?", answer: "Yes — it gives twice the area of 1×1.5 ft while remaining light enough to hang anywhere in a child's study corner." }
    ]
  },
  {
    slug: "1-5x3-ft",
    label: "1.5 x 3 ft",
    altLabels: ["3x1.5 ft", "1.5×3 ft", "45x90 cm"],
    widthFt: 1.5,
    heightFt: 3,
    cmLabel: "45 × 90 cm",
    sqFt: 4.5,
    idealRoom: "Above dual study tables, apartment lobby notice walls & weekly cubicle planners",
    viewingDistance: "2 – 3.5 m",
    seoTitle: "1.5x3 ft Wide Desk Whiteboard & Notice Board India (45x90 cm)",
    seoDescription: "Wide 1.5×3 ft (45×90 cm) whiteboards, magnetic steel boards & velvet softboards designed to sit cleanly above wide office desks & study benches.",
    keywords: ["1.5x3 whiteboard", "45x90 cm dry erase board", "3x1.5 notice board", "wide desk marker board"],
    faqs: [
      { question: "Why pick 1.5×3 ft over 2×3 ft?", answer: "It matches a standard 3 ft study desk width without rising too high beneath wall bookshelves or cabinets." }
    ]
  },
  {
    slug: "2x2-ft",
    label: "2 x 2 ft",
    altLabels: ["2×2 ft", "60x60 cm", "2 by 2 feet"],
    widthFt: 2,
    heightFt: 2,
    cmLabel: "60 × 60 cm",
    sqFt: 4,
    idealRoom: "Apartment elevator circular cabinets, kitchen KPI tracking & compact square study walls",
    viewingDistance: "2 – 3.5 m",
    seoTitle: "2x2 ft Square Whiteboard & Society Notice Board India (60x60 cm)",
    seoDescription: "Shop 2×2 ft (60×60 cm) square dry-erase boards, magnetic boards & lockable Acrylic Door notice cabinets across Eco, Deluxe & Metallic series.",
    keywords: ["2x2 ft whiteboard price", "60x60 cm notice board", "2x2 lockable society notice board", "square writing board"],
    faqs: [
      { question: "Does a 2×2 ft ADC notice board fit standard A4 circular sheets?", answer: "Yes — 60×60 cm easily fits four A4 sheets side-by-side cleanly inside the lockable frame." }
    ]
  },
  {
    slug: "2x3-ft",
    label: "2 x 3 ft",
    altLabels: ["3x2 ft", "2×3 ft", "60x90 cm"],
    widthFt: 2,
    heightFt: 3,
    cmLabel: "60 × 90 cm",
    sqFt: 6,
    idealRoom: "India's #1 best-seller for students (Class 6–12 / JEE / UPSC), work-from-home cabins & small receptions",
    viewingDistance: "2 – 4 m",
    seoTitle: "2x3 ft Whiteboard Price in India (60x90 cm) — Eco, Deluxe & Metallic",
    seoDescription: "Compare prices on India's best-selling 2×3 ft (60×90 cm) whiteboards, magnetic boards, green chalkboards & notice pin boards with GST invoice.",
    keywords: ["2x3 whiteboard price in india", "60x90 cm white board", "2 by 3 feet marker board", "2x3 magnetic board", "2x3 notice board"],
    faqs: [
      { question: "Why is 2×3 ft (60×90 cm) India's highest-selling size?", answer: "It offers generous 6 sq.ft writing room for math derivations, flowcharts, and checklists while still shipping quickly and mounting on two wall plugs." },
      { question: "What is the price range for a 2×3 ft whiteboard?", answer: "See the live table below comparing Eco Regular, Eco Premium, Deluxe Standard, Metallic Premium, Magnetic, and Ceramic pricing in exact 2×3 ft size." }
    ]
  },
  {
    slug: "2x4-ft",
    label: "2 x 4 ft",
    altLabels: ["4x2 ft", "2×4 ft", "60x120 cm"],
    widthFt: 2,
    heightFt: 4,
    cmLabel: "60 × 120 cm",
    sqFt: 8,
    idealRoom: "Wide workstation study walls, home tuition corners, 4-ft desks & corridor circular boards",
    viewingDistance: "2.5 – 4.5 m",
    seoTitle: "2x4 ft Whiteboard & Notice Board Price India (60x120 cm)",
    seoDescription: "Wide 2×4 ft (60×120 cm) wall whiteboards, magnetic boards, green chalkboards & double-door notice cabinets direct from Plusmark factory.",
    keywords: ["2x4 ft whiteboard price", "60x120 cm whiteboard", "4x2 writing board", "2x4 magnetic notice board"],
    faqs: [
      { question: "How many A4 notices fit inside a 2×4 ft notice board?", answer: "A 2×4 ft (60×120 cm) notice panel comfortably holds 8 A4 printed sheets neatly spaced." }
    ]
  },
  {
    slug: "3x4-ft",
    label: "3 x 4 ft",
    altLabels: ["4x3 ft", "3×4 ft", "90x120 cm"],
    widthFt: 3,
    heightFt: 4,
    cmLabel: "90 × 120 cm",
    sqFt: 12,
    idealRoom: "Tuition batches (10–20 students), YouTube studio rooms, agile startup teams & society main boards",
    viewingDistance: "3 – 6 m",
    seoTitle: "3x4 ft Whiteboard, Ceramic & Chalkboard Price India (90x120 cm)",
    seoDescription: "Shop heavy-duty 3×4 ft (90×120 cm) coaching whiteboards, ceramic boards, green chalkboards & lockable ADC notice boards across all 4 frame series.",
    keywords: ["3x4 whiteboard price india", "4x3 feet whiteboard", "90x120 cm board", "3x4 tuition white board", "3x4 ceramic board"],
    faqs: [
      { question: "Which frame series is best for 3×4 ft?", answer: "Eco Premium works well for home tuition, while Deluxe Standard or Metallic Premium adds extra frame stiffness for busy offices and coaching studios." }
    ]
  },
  {
    slug: "4x4-ft",
    label: "4 x 4 ft",
    altLabels: ["4×4 ft", "120x120 cm", "4 by 4 feet"],
    widthFt: 4,
    heightFt: 4,
    cmLabel: "120 × 120 cm",
    sqFt: 16,
    idealRoom: "Compact classrooms, factory KPI scorecards, sprint boards & double-door campus notice walls",
    viewingDistance: "4 – 7 m",
    seoTitle: "4x4 ft Square Classroom Whiteboard & Display Board Price India (120x120 cm)",
    seoDescription: "Compare 4×4 ft (120×120 cm) whiteboards, magnetic steel boards, ceramic boards, green chalkboards & double-door ADC notice boards direct from Plusmark.",
    keywords: ["4x4 whiteboard price india", "120x120 cm writing board", "4x4 classroom green board", "4x4 display board"],
    faqs: [
      { question: "Should I pick 4×4 ft or 3×4 ft for a square wall?", answer: "4×4 ft adds a full extra foot of vertical writing height for tall formulas, geometry diagrams, and multi-line charts." }
    ]
  },
  {
    slug: "5x4-ft",
    label: "5 x 4 ft",
    altLabels: ["4x5 ft", "5×4 ft", "150x120 cm"],
    widthFt: 5,
    heightFt: 4,
    cmLabel: "150 × 120 cm",
    sqFt: 20,
    idealRoom: "Mid-sized conference rooms, tuition halls & lecture rooms where 4×6 ft doesn't quite fit between pillars",
    viewingDistance: "4 – 7.5 m",
    seoTitle: "4x5 ft / 5x4 ft Whiteboard & Chalkboard Price India (120x150 cm)",
    seoDescription: "Shop 4×5 ft (5×4 ft / 120×150 cm) commercial whiteboards, magnetic boards, ceramic boards & green chalkboards built for schools and meeting rooms.",
    keywords: ["4x5 whiteboard price", "5x4 whiteboard india", "120x150 cm whiteboard", "5x4 green chalkboard"],
    faqs: [
      { question: "Is 5×4 ft the same as 4×5 ft?", answer: "Yes — in horizontal wall mounting, 5×4 ft (150 cm wide × 120 cm tall) matches rooms that want extra width beyond 4×4 without extending to 6 feet." }
    ]
  },
  {
    slug: "6x4-ft",
    label: "6 x 4 ft",
    altLabels: ["4x6 ft", "6×4 ft", "180x120 cm"],
    widthFt: 6,
    heightFt: 4,
    cmLabel: "180 × 120 cm",
    sqFt: 24,
    idealRoom: "Standard CBSE/ICSE school classrooms, coaching institutes, 10-seat boardrooms & factory 5S walls",
    viewingDistance: "5 – 8 m",
    seoTitle: "4x6 ft / 6x4 ft Whiteboard & Classroom Board Price India (180x120 cm)",
    seoDescription: "Standard school & corporate 4×6 ft (6×4 ft / 180×120 cm) whiteboards, ceramic E3 smart-class boards, green chalkboards & double-door notice boards.",
    keywords: ["4x6 whiteboard price in india", "6x4 whiteboard", "180x120 cm classroom board", "4x6 ceramic whiteboard", "4x6 green chalkboard"],
    faqs: [
      { question: "Can a 4×6 ft board fit through standard apartment lifts & stairs?", answer: "Check lift cabin diagonals carefully (6 ft = 183 cm); ground/first-floor offices and schools move 4×6 ft easily." },
      { question: "Which surface is recommended at 4×6 ft size?", answer: "We strongly recommend Magnetic Steel, Metallic Premium, Deluxe Standard, or Porcelain E3 Ceramic at 4×6 ft so the wide center span stays dead-flat for years." }
    ]
  },
  {
    slug: "8x4-ft",
    label: "8 x 4 ft",
    altLabels: ["4x8 ft", "8×4 ft", "240x120 cm"],
    widthFt: 8,
    heightFt: 4,
    cmLabel: "240 × 120 cm",
    sqFt: 32,
    idealRoom: "Large classrooms, JEE/NEET coaching lecture halls, college auditoriums & full-wall agile rooms",
    viewingDistance: "6 – 10 m",
    seoTitle: "4x8 ft / 8x4 ft Jumbo Classroom Whiteboard & Ceramic Board Price India",
    seoDescription: "Full-span 4×8 ft (8×4 ft / 240×120 cm) jumbo whiteboards, E3 ceramic smart-class boards & green chalkboards direct from Plusmark factory with GST invoice.",
    keywords: ["4x8 whiteboard price india", "8x4 whiteboard", "jumbo classroom board 4x8", "240x120 cm ceramic whiteboard", "4x8 green chalkboard"],
    faqs: [
      { question: "How does Plusmark ship 4×8 ft (8×4 ft) jumbo boards safely?", answer: "All 4×8 ft boards move with heavy corner guards and rigid framing via verified surface cargo / Ahmedabad direct dispatch." }
    ]
  }
];

export function normalizeSizeSlugFromLabel(label: string): string | null {
  const clean = label.replace(/\s*\/\s*Single$/i, "").trim().toLowerCase();
  for (const hub of SIZE_VARIANT_HUBS) {
    if (clean === hub.label.toLowerCase()) return hub.slug;
  }
  return null;
}

export function getSizeVariantHub(slug: string): SizeVariantHub | undefined {
  return SIZE_VARIANT_HUBS.find((s) => s.slug === slug);
}

export function findMatchingSizeVariant(product: Product, hub: SizeVariantHub): Variant | null {
  const singles = product.variants.filter((v) => (v.packQty ?? 1) === 1);
  const pool = singles.length > 0 ? singles : product.variants;
  const target = hub.label.toLowerCase();
  return (
    pool.find((v) => {
      const stripped = v.size.label.replace(/\s*\/\s*Single$/i, "").trim().toLowerCase();
      return stripped === target;
    }) ?? null
  );
}
