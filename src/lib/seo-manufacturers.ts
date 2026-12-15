import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { formatInr } from "@/lib/format";
import type { CitySupplyHub } from "@/lib/seo-cities";
import type { Product } from "@/types";

export interface BoardManufacturerType {
  slug: string;
  name: string;
  pluralName: string;
  shortLabel: string;
  categorySlug: string;
  badge: string;
  hsnCode: string;
  gstRateLabel: string;
  surfaceSpec: string;
  frameSpec: string;
  packagingSpec: string;
  recommendedSizes: string[];
  typicalBuyers: string[];
  leadCopy: string;
  engineeringChecklist: string[];
  matchesProduct: (p: Product) => boolean;
}

export const BOARD_MANUFACTURER_TYPES: BoardManufacturerType[] = [
  {
    slug: "whiteboard",
    name: "Whiteboard",
    pluralName: "Whiteboards & Dry-Erase Writing Boards",
    shortLabel: "Whiteboards",
    categorySlug: "white-boards",
    badge: "Flagship Manufacturing Line",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "High-gloss resin-coated melamine, magnetic steel, and kiln-fired E3 ceramic options with zero-ghosting dry wipe",
    frameSpec: "Anodized satin aluminium sections (`Eco`, `Eco Premium`, `Metallic Premium`, `Deluxe 45 mm`) with ABS/chrome corners",
    packagingSpec: "5-ply corrugated sheets + rigid corner guards + moisture-barrier wrap tailored for long boards up to 8×4 ft",
    recommendedSizes: ["1.5×2 ft (Home)", "2×3 ft (Study)", "3×4 ft (Office)", "4×6 ft & 4×8 ft (Classroom)"],
    typicalBuyers: ["CBSE/ICSE schools", "JEE/NEET coaching institutes", "Corporate meeting rooms", "Home & hostel students"],
    leadCopy:
      "Manufactured at our Narolgam, Ahmedabad plant in Melamine Non-Magnetic, Steel-Backed Magnetic, and Porcelain Ceramic grades from compact 1×1.5 ft study boards up to 4×10 ft institutional walls.",
    engineeringChecklist: [
      "Anti-warp multi-layer MDF / honeycomb core bonded under hydraulic press so 4×6 ft & 4×8 ft boards stay flat on the wall.",
      "Available across four architectural frame profiles so buyers can match price point and wall stiffness to room size.",
      "Integrated sliding chalk/marker tray on wall-mount series with concealed wall cleats."
    ],
    matchesProduct: (p) => p.categoryId === "white-boards"
  },
  {
    slug: "magnetic-whiteboard",
    name: "Magnetic Whiteboard",
    pluralName: "Magnetic Whiteboards & Steel Planning Boards",
    shortLabel: "Magnetic Boards",
    categorySlug: "white-boards",
    badge: "Steel-Backed Office & Study",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Scratch-resistant dry-erase laminate fused onto a galvanized CRCA steel sheet for firm magnet hold",
    frameSpec: "Heavy-ribbed anodized aluminium frame in `Eco Regular`, `Eco Premium`, `Metallic Premium` & `Deluxe 45 mm`",
    packagingSpec: "Impact-cushioned honeycomb carton with edge armour protecting the steel face against denting during courier transit",
    recommendedSizes: ["2×3 ft (Desk/Sprint)", "3×4 ft (Team Wall)", "4×6 ft & 4×8 ft (Conference/Plant)"],
    typicalBuyers: ["IT & agile sprint rooms", "Factory KPI war rooms", "Medical & engineering colleges", "Kids phonics practice"],
    leadCopy:
      "Hold printed A4 schedules, Kanban cards, magnet dusters, and educational cutouts without tape or pins—dry-erase clarity built on a steel magnetic backing.",
    engineeringChecklist: [
      "Strong neodymium and ferrite button-magnet grip across the entire writing zone.",
      "Double epoxy priming prevents under-film moisture corrosion in humid coastal & monsoon zones.",
      "Compatible with standard whiteboard markers and magnetic accessory bars."
    ],
    matchesProduct: (p) => p.categoryId === "white-boards" && Boolean(p.magnetic)
  },
  {
    slug: "ceramic-whiteboard",
    name: "Ceramic Whiteboard",
    pluralName: "Porcelain E3 Ceramic Whiteboards",
    shortLabel: "Ceramic E3 Boards",
    categorySlug: "white-boards",
    badge: "Smart-Class & Heavy Duty",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Vitrified porcelain-enamel E3 steel fired at 800°C for 10+ year scratch-proof life and low-glare projection",
    frameSpec: "Heavy-duty `Metallic Premium` or `Deluxe 45 mm` triple-reinforced anodized aluminium section",
    packagingSpec: "Reinforced perimeter wood/honeycomb edge bracing for distortion-free inter-state delivery",
    recommendedSizes: ["4×4 ft (Studio)", "4×6 ft (Classroom)", "4×8 ft (Smart Class & Auditorium)"],
    typicalBuyers: ["Smart-classroom schools", "Online EdTech recording studios", "High-frequency UPSC/JEE coaching batches", "University labs"],
    leadCopy:
      "Built for 8+ hours of daily erasing and short-throw interactive projectors—acid-resistant, scratch-resistant vitreous porcelain steel with magnetic backing.",
    engineeringChecklist: [
      "Low-glare satin reflection avoids harsh camera/projector hotspots during hybrid lectures and smart-board recording.",
      "Surface hardness resists permanent scratches from steel rulers, rings, and heavy duster friction.",
      "Backed by steel core for magnetic accessories and multi-year heavy institutional service."
    ],
    matchesProduct: (p) =>
      p.categoryId === "white-boards" && (p.slug.includes("ceramic") || /ceramic/i.test(p.surface ?? ""))
  },
  {
    slug: "chalkboard",
    name: "Green Chalkboard",
    pluralName: "Green Matte Chalkboards & Slate Boards",
    shortLabel: "Chalkboards",
    categorySlug: "chalk-boards",
    badge: "Classroom & Tuition Workhorse",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Anti-glare matte dark-green writing face engineered for high contrast chalk deposit and effortless damp cleaning",
    frameSpec: "Ribbed anodized aluminium (`Eco Regular`, `Eco Premium`, `Metallic Premium`, `Deluxe`) with ABS/chrome corners",
    packagingSpec: "Interleaved kraft paper face liner + double-wall edge guard preventing chalk-coat scuffing in transit",
    recommendedSizes: ["2×3 ft (Home/Tutor)", "3×4 ft (Small Room)", "4×6 ft & 4×8 ft (Main Classroom)"],
    typicalBuyers: ["Govt & private CBSE/State schools", "Mathematics & science coaching halls", "Architectural/cafe menu boards", "Rural school trusts"],
    leadCopy:
      "Low-eye-strain matte green chalkboards (non-magnetic & magnetic grades) crafted for crisp chalk legibility from back-bench rows without glare under tubelights.",
    engineeringChecklist: [
      "Balanced surface roughness holds chalk dust cleanly without squeaking or rapid chalk wastage.",
      "Available in budget `Eco Regular` for CSR/school bulk tenders up to `Deluxe Magnetic Green`.",
      "Eliminates glare from classroom windows and overhead LED lighting."
    ],
    matchesProduct: (p) => p.categoryId === "chalk-boards"
  },
  {
    slug: "double-sided-board",
    name: "Double-Sided Board",
    pluralName: "Double-Sided 2-in-1 White + Green Boards",
    shortLabel: "2-in-1 Combo Boards",
    categorySlug: "double-sided-boards",
    badge: "Dual Surface Value",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Reversible twin writing faces — smooth dry-erase whiteboard on front + matte green chalkboard on reverse",
    frameSpec: "`Eco Premium` dual-slot anodized aluminium frame with virgin ABS corners and 2-way hanging brackets",
    packagingSpec: "Dual-face foam sheet buffer + reinforced corner blocks protecting both faces simultaneously",
    recommendedSizes: ["1.5×2 ft (Kids Study)", "2×3 ft (Tuition/Hostel)", "3×4 ft & 4×6 ft (Revolving Stands)"],
    typicalBuyers: ["Home-study parents", "Private tutors teaching kids", "Compact apartments", "Classrooms using revolving stands"],
    leadCopy:
      "Get both marker practice and dustless chalk lessons in a single lightweight frame—ideal for kids study corners, home tuition rooms, and revolving mobile stands.",
    engineeringChecklist: [
      "Saves wall space and budget versus purchasing two separate single-sided boards.",
      "Mounts horizontally or vertically, or clamps directly onto Plusmark Revolving Stands for instant 360° flip.",
      "Zero sharp aluminium edges thanks to molded ABS corner caps."
    ],
    matchesProduct: (p) => p.categoryId === "double-sided-boards" || Boolean(p.doubleSided)
  },
  {
    slug: "notice-board",
    name: "Notice Board",
    pluralName: "Velvet, Cork & Pin-Up Notice Boards",
    shortLabel: "Notice Boards",
    categorySlug: "notice-boards",
    badge: "Softboard & Cork Series",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "High-density self-healing pin softboard or natural cork upholstered in fade-resistant velvet/fabric across 6 colours",
    frameSpec: "Available in `Eco Regular`, `Eco Premium`, `Metallic Premium`, `Deluxe Standard` & Natural Cork Series",
    packagingSpec: "Crush-proof box + poly-sealed dust wrap keeping velvet cloth and cork clean on arrival",
    recommendedSizes: ["1.5×2 ft (Desk)", "2×3 ft (Cabin)", "3×4 ft & 4×6 ft (Corridor/Department)"],
    typicalBuyers: ["Corporate HR & admin wings", "School corridors & libraries", "Coaching result boards", "Design & architecture pin walls"],
    leadCopy:
      "Pin circulars, exam timetables, project blueprints, and posters securely across Blue, Maroon, Green, Red, Navy Blue, and Grey velvet/fabric or natural cork surfaces.",
    engineeringChecklist: [
      "Deep softboard underlay grips thumbtacks and push-pins firmly without loosening over repeated pin cycles.",
      "6 signature cloth colours allow department colour-coding across campuses and plants.",
      "Combination White + Pin-Up models let teams write weekly notes beside pinned sheets."
    ],
    matchesProduct: (p) => p.categoryId === "notice-boards"
  },
  {
    slug: "acrylic-door-notice-board",
    name: "Lockable Acrylic Notice Board",
    pluralName: "Lockable Acrylic Door Cover (ADC) Notice Boards",
    shortLabel: "Lockable ADC Boards",
    categorySlug: "acrylic-door-cover-notice-boards",
    badge: "Housing Society & Campus Standard",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Pin-up velvet softboard enclosed behind shatter-resistant clear acrylic sliding/hinged doors with key locks",
    frameSpec: "Weather-tolerant `Eco ADC` or heavy-section `Deluxe 45 mm ADC` (Single-Door & Double-Door options)",
    packagingSpec: "Multi-layer bubble armour + scratch film on acrylic panel + wood/edge corner reinforcement",
    recommendedSizes: ["2×3 ft (Single Door)", "3×4 ft (Lobby)", "4×4 ft & 4×6 ft (Double Door Society/College)"],
    typicalBuyers: ["Cooperative housing societies & RWAs", "Medical/engineering colleges", "Hospital corridors", "Govt & banking lobbies"],
    leadCopy:
      "Protect official AGM circulars, hostel rosters, fee notices, and exam schedules from tampering, dust, and corridor moisture inside clear lockable acrylic cabinets.",
    engineeringChecklist: [
      "Clear optical-grade acrylic front avoids glass breakage risk in crowded society lifts and school hallways.",
      "Heavy brass/chrome hinges and dual-key cam locks keep notices under committee control.",
      "Multiple velvet backdrop colours complement granite, marble, and painted lobby walls."
    ],
    matchesProduct: (p) => p.categoryId === "acrylic-door-cover-notice-boards"
  },
  {
    slug: "display-board",
    name: "Display Board",
    pluralName: "Grooved Letter & Welcome Display Boards",
    shortLabel: "Display & Welcome Boards",
    categorySlug: "display-boards",
    badge: "Reception & Hospitality",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Precision-ribbed felt grooved channel and perforated display tracks engineered for interchangeable plastic/golden letters",
    frameSpec: "Architectural anodized aluminium perimeter with velvet felt slots & spare character set support",
    packagingSpec: "Foam-buffered flatpack carton keeping felt grooves aligned and dust-free",
    recommendedSizes: ["1.5×2 ft (Reception Counter)", "2×3 ft (Lobby Directory)", "3×4 ft (Tariff/Floor Guide)"],
    typicalBuyers: ["Hotels, resorts & banquets", "Diagnostic labs & clinics", "Office building lobbies", "Temples, trusts & clubs"],
    leadCopy:
      "Update conference hall names, doctor OPD timings, building directories, and hotel daily menus in seconds with crisp grooved letter & perforated display systems.",
    engineeringChecklist: [
      "Uniform groove spacing locks standard plastic and gold letters securely without slipping.",
      "High-contrast Black, Maroon, or Royal Blue felt backgrounds ensure clear readability in lobby lighting.",
      "Spare `Letters & Figures` packs available alongside boards for multi-floor signage standardization."
    ],
    matchesProduct: (p) => p.categoryId === "display-boards"
  },
  {
    slug: "sop-folder-board",
    name: "5S & SOP Folder Board",
    pluralName: "Acrylic Folder & 5S/Kaizen Display Boards",
    shortLabel: "5S SOP Boards",
    categorySlug: "specialty-boards",
    badge: "ISO & Manufacturing Floor",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Modular rigid backing fitted with crystal-clear A4/A3 acrylic display pockets for easy sheet swap-out",
    frameSpec: "Heavy anodized aluminium border rated for shopfloor oil-mist and warehouse environments",
    packagingSpec: "Pocket-protected bubble interleaving so acrylic pockets stay crystal clear without transit scratches",
    recommendedSizes: ["6-Folder Wall Unit", "8-Folder SOP Bay", "10–12 Folder ISO Audit Board"],
    typicalBuyers: ["Automobile & engineering GIDC plants", "Pharma GMP & QC rooms", "Warehouse 5S stations", "Hospital nursing bays"],
    leadCopy:
      "Keep Work Instructions, MSDS safety cards, Preventive Maintenance logs, and Quality Audit checklists visibly organized on the production line in swap-ready acrylic pockets.",
    engineeringChecklist: [
      "Swap A4 audit sheets in seconds without unlocking cabinets or using messy tape.",
      "Clear rigid pockets shield printed sheets from shopfloor grease, dust, and humidity.",
      "Custom company branding / department headers supported on institutional B2B batches."
    ],
    matchesProduct: (p) => p.categoryId === "specialty-boards"
  },
  {
    slug: "schedule-board",
    name: "Schedule Board",
    pluralName: "Dry-Wipe Printed Schedule & KPI Boards",
    shortLabel: "Schedule Planners",
    categorySlug: "schedule-boards",
    badge: "Operations & Management",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Durable laminated pre-ruled dry-erase grid supporting custom columns for rosters, targets, shifts & timelines",
    frameSpec: "Anodized aluminium section with corner wall cleats & full-length marker tray",
    packagingSpec: "Rigid flat-pack twin-wall carton preserving printed grid geometry",
    recommendedSizes: ["2×3 ft (Team Roster)", "3×4 ft (Monthly Planner)", "4×6 ft (Plant Shift Board)"],
    typicalBuyers: ["Manufacturing dispatch rooms", "Hospitality housekeeping", "Logistics hubs", "Hospital OT & duty teams"],
    leadCopy:
      "Structured weekly, monthly, and shift-wise dry-wipe tracking grids so operations teams can update targets and rosters daily without drawing columns by hand.",
    engineeringChecklist: [
      "Permanent sub-surface print lines will not fade or peel when wiped daily with markers and dusters.",
      "Clean row/column hierarchy reduces dispatch tracking errors and shift-handover delays.",
      "Compatible with dry-erase colour coding for priority/delay alerts."
    ],
    matchesProduct: (p) => p.categoryId === "schedule-boards"
  },
  {
    slug: "board-stand",
    name: "Board Stand & Easel",
    pluralName: "Revolving, Three-Leg & 4-Leg Board Stands",
    shortLabel: "Board Stands",
    categorySlug: "board-stands",
    badge: "Mobile Display Hardware",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Heavy-gauge powder-coated CRCA steel frames, telescopic easel channels, locking castors & rotation clamps",
    frameSpec: "Reinforced square/round tubular legs with anti-skid rubber shoes or lockable 360° caster wheels",
    packagingSpec: "Knocked-down CKD wrapped steel bundle with labeled hardware kit for 10-minute on-site assembly",
    recommendedSizes: ["Fits 2×3 ft Easel", "Fits 3×4 ft / 4×4 ft Studio Stand", "Fits 4×6 ft & 4×8 ft Revolving Floor Stand"],
    typicalBuyers: ["Training seminars & corporate events", "Multi-hall coaching centers", "Hospital briefing bays", "Expos & art studios"],
    leadCopy:
      "Turn any wall board into a mobile presentation unit with heavy-duty Revolving Stands (flip 360°), Three-Leg Presentation Easels, and Fixed 4-Leg Floor Stands.",
    engineeringChecklist: [
      "Knocked-down packaging dramatically cuts pan-India surface freight cost while preventing tube bends.",
      "Powder-coated matte finish resists corridor scuffs and monsoon rusting.",
      "Lockable caster wheels stabilize heavy 4×6 ft & 4×8 ft boards safely during writing."
    ],
    matchesProduct: (p) => p.categoryId === "board-stands"
  },
  {
    slug: "school-bench",
    name: "School Bench & Desk",
    pluralName: "School Classroom Benches & Coaching Desks",
    shortLabel: "School Benches",
    categorySlug: "school-benches",
    badge: "Institutional Furniture Line",
    hsnCode: "9403",
    gstRateLabel: "18% GST",
    surfaceSpec: "Pre-laminated engineered wood tops & book-shelves mounted on heavy welded powder-coated steel leg frames",
    frameSpec: "Dual-seater (`PDS-SB`) and single/triple-seater institutional models sized for Primary, Middle & Senior students",
    packagingSpec: "Flat-pack knocked-down CKD cartons optimizing truck/transport cube for 10 to 500-bench school deliveries",
    recommendedSizes: ["Primary Age Group", "Middle School (Std 5–8)", "Senior & Coaching Dual/Triple Desk"],
    typicalBuyers: ["K–12 CBSE/ICSE/State schools", "NEET/JEE & UPSC coaching classrooms", "Trust & NGO school projects", "College lecture halls"],
    leadCopy:
      "Ergonomic steel-and-board school desks and coaching benches built in bulk runs at our Ahmedabad unit with valid 18% GST B2B invoicing and pan-India road freight.",
    engineeringChecklist: [
      "MIG-welded square/round MS tubular understructure handles years of daily classroom movement.",
      "Scratch-resistant pre-laminated worktops resist pen ink, geometry dividers, and daily wiping.",
      "CKD batch dispatch allows affordable truckload and part-load freight to any Indian school campus."
    ],
    matchesProduct: (p) => p.categoryId === "school-benches"
  },
  {
    slug: "clipboard",
    name: "Exam Clipboard",
    pluralName: "Exam Clipboards, Writing Pads & Hardboard Slates",
    shortLabel: "Exam Clipboards",
    categorySlug: "clipboards",
    badge: "High-Volume Bulk Stationery",
    hsnCode: "96100000",
    gstRateLabel: "12% GST",
    surfaceSpec: "Smooth tempered hardboard, acrylic, MDF & leatherette bases paired with spring steel rust-resistant clips",
    frameSpec: "Rounded safety edges with heavy tension top clips in plain, exam-transparent & executive finishes",
    packagingSpec: "Moisture-sealed shrink-wrapped cartons of 20–100 units for pan-India express delivery",
    recommendedSizes: ["A4 Exam Pad", "Foolscap / Legal Size", "Compact Site/Survey Pad"],
    typicalBuyers: ["Board & university exam centers", "Coaching test-series institutes", "Courier & warehouse audit staff", "School bookshops"],
    leadCopy:
      "Reliable flat writing support for competitive test-series halls, board exams, factory floor inspectors, and medical ward checklists at factory wholesale packs.",
    engineeringChecklist: [
      "Strong spring-steel clip holds 40–60 answer sheets flat without slipping or tearing top edges.",
      "Transparent exam-hall series meets strict invigilation inspection guidelines.",
      "Compact box packaging enables fast courier shipping across all Indian pin codes."
    ],
    matchesProduct: (p) => p.categoryId === "clipboards"
  },
  {
    slug: "board-accessories",
    name: "Markers, Dusters & Practice Boards",
    pluralName: "Whiteboard Markers, Magnetic Dusters & Kids Practice Boards",
    shortLabel: "Markers & Study Kits",
    categorySlug: "board-study-essentials",
    badge: "Consumables & Study Essentials",
    hsnCode: "96100000",
    gstRateLabel: "12% / 18% GST",
    surfaceSpec: "Low-odour alcohol-free marker ink, felt-pad magnetic dusters, four-line ruled handwriting slates & spare stand hardware",
    frameSpec: "Refillable plastic barrels, ergonomic grip dusters, and lightweight student lap boards",
    packagingSpec: "Cushioned box packs shipped standalone or bundled inside larger board deliveries",
    recommendedSizes: ["12-Pack Marker Boxes", "Magnetic Duster Sets", "Four-Line & Homework Study Boards"],
    typicalBuyers: ["Parents of early learners", "School stationery stores", "Office admin buyers", "Online educators"],
    leadCopy:
      "Everything needed to keep boards clean and productive—four-line kids writing boards, refillable dry-erase markers, magnetic felt dusters, and accessories.",
    engineeringChecklist: [
      "Tested specifically for zero ghosting on Plusmark melamine, steel magnetic, and E3 ceramic surfaces.",
      "Bundle accessories inside your board order to qualify faster for free pan-India shipping thresholds.",
      "Safe rounded corners on all student practice slates."
    ],
    matchesProduct: (p) => p.categoryId === "board-study-essentials"
  }
];

export function getManufacturerType(slug: string): BoardManufacturerType | undefined {
  return BOARD_MANUFACTURER_TYPES.find((t) => t.slug === slug);
}

/**
 * Extracts crisp pricing & size telemetry from the live matched catalog products
 * so every (Type × City) page publishes real SKUs, real ₹ pricing, and genuine specs.
 */
export function summarizeTypeCatalog(matched: Product[]): {
  minPriceInr: number | null;
  maxPriceInr: number | null;
  variantCount: number;
  sizeLabels: string[];
} {
  let minPrice: number | null = null;
  let maxPrice: number | null = null;
  let variantCount = 0;
  const sizeSet = new Set<string>();

  for (const p of matched) {
    for (const v of p.variants) {
      variantCount++;
      const price =
        DEMO_PRICING_ENABLED && !p.enquiryOnly && v.priceMode !== "on_request" && v.priceInr !== null
          ? Number(v.priceInr)
          : null;
      if (price !== null && price > 0) {
        minPrice = minPrice === null ? price : Math.min(minPrice, price);
        maxPrice = maxPrice === null ? price : Math.max(maxPrice, price);
      }
      if (v.size?.label) {
        sizeSet.add(v.size.label.replace(/\s*\/\s*Single$/i, "").trim());
      }
    }
  }

  return {
    minPriceInr: minPrice,
    maxPriceInr: maxPrice,
    variantCount,
    sizeLabels: Array.from(sizeSet).slice(0, 10)
  };
}

export interface ManufacturerCityCopy {
  seoTitle: string;
  seoDescription: string;
  headline: string;
  subLead: string;
  keywords: string[];
  faqs: { question: string; answer: string }[];
  freightNote: string;
  billingSummary: string;
}

export function buildManufacturerCityCopy(
  boardType: BoardManufacturerType,
  city: CitySupplyHub,
  stats: ReturnType<typeof summarizeTypeCatalog>
): ManufacturerCityCopy {
  const isHomePlant = city.slug === "ahmedabad";
  const gstShort = city.gstMode.startsWith("CGST") ? "CGST + SGST (Intra-State Gujarat)" : "IGST (Inter-State)";
  const priceTag =
    stats.minPriceInr !== null ? `Starting ${formatInr(stats.minPriceInr)}` : "Factory-direct pricing";

  const headline = isHomePlant
    ? `${boardType.name} Manufacturer in ${city.city} — Narolgam Plant`
    : `${boardType.name} Manufacturer & Supplier in ${city.city}, ${city.state}`;

  const seoTitle = isHomePlant
    ? `${boardType.name} Manufacturer in Ahmedabad | Direct Plant — Plusmark`
    : `${boardType.name} Manufacturer & Supplier in ${city.city} | Plusmark`;

  const seoDescription = `Buy factory-direct ${boardType.pluralName.toLowerCase()} in ${city.city}, ${city.state} (${priceTag}). ${city.dispatchWindow}. Valid ${gstShort} invoice (${boardType.gstRateLabel}, HSN ${boardType.hsnCode}).`;

  const subLead = isHomePlant
    ? `Produced directly at Plusmark Display System, Shahwadi Gam, Narolgam (382405). ${boardType.leadCopy}`
    : `${city.localContext} ${boardType.leadCopy}`;

  const freightNote = isHomePlant
    ? `Local Ahmedabad delivery or direct factory pickup from Narolgam (PIN 382405). ${boardType.packagingSpec}.`
    : `Dispatched from our Ahmedabad factory to ${city.city} (${city.pincodeHint}) in ${city.dispatchWindow}. ${boardType.packagingSpec}.`;

  const billingSummary = `${gstShort} · ${boardType.gstRateLabel} · HSN ${boardType.hsnCode}`;

  const cityLower = city.city.toLowerCase();
  const typeLower = boardType.name.toLowerCase();

  const keywords = [
    `${typeLower} manufacturer in ${cityLower}`,
    `${typeLower} supplier in ${cityLower}`,
    `${typeLower} in ${cityLower}`,
    `buy ${typeLower} ${cityLower}`,
    `${typeLower} wholesale price ${cityLower}`,
    `${boardType.shortLabel.toLowerCase()} ${city.state.toLowerCase()}`,
    `plusmark ${typeLower} ${cityLower}`
  ];

  const sizeList =
    stats.sizeLabels.length > 0 ? stats.sizeLabels.slice(0, 6).join(", ") : boardType.recommendedSizes.join(", ");

  const faqs = [
    {
      question: `How can I buy ${boardType.pluralName.toLowerCase()} directly from the manufacturer in ${city.city}?`,
      answer: isHomePlant
        ? `Plusmark manufactures ${boardType.pluralName.toLowerCase()} in-house at Narolgam, Ahmedabad. You can order single pieces online at ${priceTag.toLowerCase()} with local delivery or book wholesale institutional lots with GST invoicing.`
        : `Order directly online from Plusmark's Ahmedabad factory for doorstep delivery to ${city.city}, ${city.state} (${city.dispatchWindow}). Every unit ships factory-packed with full transit-damage replacement.`
    },
    {
      question: `What sizes and models of ${boardType.name.toLowerCase()} are supplied to ${city.city}?`,
      answer: `Available configurations include ${sizeList}. ${boardType.surfaceSpec}.`
    },
    {
      question: `What GST invoice & HSN code applies for ${city.city}, ${city.state} buyers?`,
      answer: `Plusmark issues a valid tax invoice under ${gstShort} (${boardType.gstRateLabel}, HSN ${boardType.hsnCode}). Enter your ${city.state} GSTIN during checkout to claim full B2B Input Tax Credit.`
    },
    {
      question: `How are ${boardType.pluralName.toLowerCase()} protected against damage while shipping to ${city.city}?`,
      answer: `${boardType.packagingSpec}. Live AWB tracking from Shiprocket is shared right after dispatch.`
    }
  ];

  return {
    seoTitle,
    seoDescription,
    headline,
    subLead,
    keywords,
    faqs,
    freightNote,
    billingSummary
  };
}
