import type { Product } from "@/types";

export interface ProductSeoFaqItem {
  question: string;
  answer: string;
}

export interface ProductSeoKeywordPack {
  /** Guaranteed 100+ unique, buyer-intent search terms for this product. */
  keywords: string[];
  /** Concise top-8 generic names (used for schema.org alternateName & visible pills). */
  genericAliases: string[];
  /** Matching `/for/[slug]` use-case hub links for internal SEO equity. */
  recommendedHubs: { slug: string; label: string }[];
  /** 4–5 factual FAQs tailored to this product's specs, frame, sizes, GST & shipping. */
  faqs: ProductSeoFaqItem[];
}

const PAN_INDIA_CITIES = [
  "ahmedabad",
  "vadodara",
  "surat",
  "rajkot",
  "gandhinagar",
  "mumbai",
  "pune",
  "delhi",
  "bengaluru",
  "hyderabad",
  "chennai",
  "jaipur",
  "indore",
  "kolkata",
  "lucknow"
] as const;

const STANDARD_FT_TO_CM: Record<string, string> = {
  "1x1.5": "30x45 cm",
  "1.5x2": "45x60 cm",
  "2x3": "60x90 cm",
  "2x4": "60x120 cm",
  "3x4": "90x120 cm",
  "3x5": "90x150 cm",
  "4x4": "120x120 cm",
  "4x5": "120x150 cm",
  "4x6": "120x180 cm",
  "4x8": "120x240 cm",
  "4x10": "120x300 cm",
  "4x12": "120x360 cm"
};

type ProductFamily =
  | "whiteboard"
  | "magnetic_whiteboard"
  | "ceramic_whiteboard"
  | "chalkboard"
  | "magnetic_chalkboard"
  | "ceramic_chalkboard"
  | "double_sided"
  | "notice_pin"
  | "cork_notice"
  | "adc_notice"
  | "combination_board"
  | "schedule_board"
  | "folder_display"
  | "grooved_display"
  | "perforated_display"
  | "letters_set"
  | "practice_board"
  | "key_hanger"
  | "study_table"
  | "stand_easel"
  | "storage_box"
  | "clipboard"
  | "school_bench";

interface FamilySeed {
  primaryNoun: string;
  nouns: string[];
  audiences: string[];
  features: string[];
  buyingIntents: string[];
  hubs: { slug: string; label: string }[];
  defaultSizes: string[];
}

const FAMILY_SEEDS: Record<ProductFamily, FamilySeed> = {
  whiteboard: {
    primaryNoun: "whiteboard",
    nouns: [
      "whiteboard",
      "white board",
      "dry erase board",
      "marker board",
      "writing board",
      "white writing board",
      "study whiteboard",
      "wall mounted whiteboard",
      "non magnetic whiteboard",
      "melamine whiteboard",
      "glossy white board",
      "student study slate",
      "classroom whiteboard",
      "office whiteboard",
      "presentation board",
      "duster marker board",
      "aluminium frame whiteboard",
      "eraseable wall board"
    ],
    audiences: [
      "whiteboard for kids",
      "whiteboard for home study",
      "whiteboard for students",
      "whiteboard for school classroom",
      "whiteboard for teachers",
      "whiteboard for tuition classes",
      "whiteboard for coaching center",
      "whiteboard for office meeting",
      "whiteboard for conference room",
      "whiteboard for work from home",
      "whiteboard for kids learning",
      "whiteboard for competitive exam prep",
      "whiteboard for hospital ward",
      "whiteboard for factory shopfloor",
      "whiteboard for startup office"
    ],
    features: [
      "stain resistant whiteboard",
      "scratch resistant writing board",
      "easy wipe dry erase surface",
      "zero ghosting melamine board",
      "heavy duty aluminium frame board",
      "dual tone corner whiteboard",
      "chrome corner white board",
      "landscape portrait wall board",
      "wall hanging brackets included",
      "no glare classroom board",
      "commercial grade marker board",
      "long lasting white board"
    ],
    buyingIntents: [
      "whiteboard price in india",
      "buy whiteboard online",
      "best whiteboard for home",
      "best quality whiteboard india",
      "whiteboard near me",
      "whiteboard manufacturer gujarat",
      "wholesale whiteboard supplier",
      "bulk school whiteboard order",
      "whiteboard with gst invoice",
      "custom size whiteboard india",
      "affordable whiteboard price",
      "heavy duty whiteboard india"
    ],
    hubs: [
      { slug: "whiteboard-for-kids", label: "Whiteboards for Kids & Home" },
      { slug: "whiteboard-for-school", label: "School Classroom Boards" },
      { slug: "whiteboard-for-office", label: "Office & Meeting Boards" },
      { slug: "whiteboard-sizes-india", label: "Whiteboard Sizes Guide" }
    ],
    defaultSizes: ["1.5x2 ft", "2x3 ft", "3x4 ft", "4x6 ft", "4x8 ft"]
  },
  magnetic_whiteboard: {
    primaryNoun: "magnetic whiteboard",
    nouns: [
      "magnetic whiteboard",
      "magnetic white board",
      "magnetic writing board",
      "magnetic dry erase board",
      "magnetic marker board",
      "steel backed whiteboard",
      "magnet whiteboard",
      "fridge style magnet board",
      "pinless magnetic display board",
      "office magnetic planning board",
      "classroom magnetic white board",
      "kids magnetic alphabet board",
      "magnetic notice whiteboard",
      "heavy duty magnetic board",
      "aluminium magnetic white board"
    ],
    audiences: [
      "magnetic whiteboard for kids",
      "magnetic whiteboard for school",
      "magnetic whiteboard for office",
      "magnetic whiteboard for home study",
      "magnetic whiteboard for coaching",
      "magnetic whiteboard for teachers",
      "magnetic board for kids letters",
      "magnetic board for factory kpi",
      "magnetic board for hospital nursing",
      "magnetic board for sprint planning",
      "magnetic chart board for classroom",
      "magnetic project board office"
    ],
    features: [
      "galvanized steel magnetic surface",
      "holds neodymium magnets firmly",
      "supports magnetic duster and markers",
      "dual writing and magnet display",
      "anodized aluminium frame magnetic board",
      "warp free magnetic writing board",
      "resin coated magnetic steel face",
      "wall mounted magnetic white board",
      "smooth dry wipe steel board",
      "corner cap safety design"
    ],
    buyingIntents: [
      "magnetic whiteboard price in india",
      "buy magnetic white board online",
      "magnetic whiteboard manufacturer ahmedabad",
      "bulk magnetic boards for schools",
      "magnetic white board with gst bill",
      "wholesale magnetic whiteboard supplier",
      "best magnetic dry erase board india",
      "custom magnetic board india",
      "magnetic marker board rates"
    ],
    hubs: [
      { slug: "magnetic-boards-india", label: "Magnetic Boards India" },
      { slug: "whiteboard-for-office", label: "Office Planning Boards" },
      { slug: "whiteboard-for-kids", label: "Kids Magnetic Boards" },
      { slug: "whiteboard-sizes-india", label: "Board Sizes Chart" }
    ],
    defaultSizes: ["1.5x2 ft", "2x3 ft", "3x4 ft", "4x6 ft", "4x8 ft"]
  },
  ceramic_whiteboard: {
    primaryNoun: "ceramic whiteboard",
    nouns: [
      "ceramic whiteboard",
      "ceramic steel whiteboard",
      "porcelain steel whiteboard",
      "e3 ceramic writing board",
      "vitreous enamel whiteboard",
      "magnetic ceramic white board",
      "smart class projector whiteboard",
      "low glare projection board",
      "scratch proof ceramic board",
      "lifetime durability whiteboard",
      "university lecture hall board",
      "college classroom ceramic board",
      "industrial porcelain writing board"
    ],
    audiences: [
      "ceramic whiteboard for schools",
      "ceramic board for engineering college",
      "ceramic whiteboard for smart classroom",
      "ceramic board for coaching institute",
      "ceramic board for projector screen",
      "ceramic whiteboard for corporate boardroom",
      "heavy use whiteboard for institutes",
      "university auditorium whiteboard",
      "medical college lecture board",
      "coaching batch 8 hour daily use board"
    ],
    features: [
      "zero ghosting porcelain enamel",
      "low gloss projector compatible",
      "chemical and fire resistant surface",
      "anti scratch steel core board",
      "10+ year commercial surface life",
      "magnetic ceramic dry erase face",
      "anodized 45mm or heavy frame",
      "permanent marker removable ceramic face"
    ],
    buyingIntents: [
      "ceramic whiteboard price in india",
      "e3 ceramic steel board supplier",
      "smart classroom projection board price",
      "porcelain whiteboard manufacturer ahmedabad",
      "school institutional ceramic board tender",
      "buy ceramic whiteboard online india",
      "ceramic whiteboard with gst invoice",
      "4x8 ceramic whiteboard rate",
      "4x6 ceramic whiteboard price"
    ],
    hubs: [
      { slug: "ceramic-boards-schools", label: "Ceramic Steel Boards" },
      { slug: "whiteboard-for-school", label: "School Classroom Boards" },
      { slug: "whiteboard-for-coaching", label: "Coaching Institute Boards" },
      { slug: "whiteboard-sizes-india", label: "Board Sizes Chart" }
    ],
    defaultSizes: ["2x3 ft", "3x4 ft", "4x6 ft", "4x8 ft", "4x10 ft"]
  },
  chalkboard: {
    primaryNoun: "green chalkboard",
    nouns: [
      "green chalkboard",
      "green chalk board",
      "chalkboard",
      "chalk board",
      "school green board",
      "classroom slate board",
      "matte green writing board",
      "dustless chalk board",
      "anti glare chalkboard",
      "coaching green board",
      "wall mounted chalk board",
      "aluminium frame green board",
      "blackboard alternative green board",
      "school wall slate"
    ],
    audiences: [
      "green board for school classroom",
      "chalkboard for coaching center",
      "chalkboard for tuition teacher",
      "green board for kids home study",
      "chalk board for college lecture",
      "chalkboard for restaurant menu",
      "chalkboard for cafe wall",
      "green board for kindergarten preschool",
      "classroom teaching chalk board"
    ],
    features: [
      "matte glare free green surface",
      "high contrast chalk visibility",
      "easy damp cloth cleaning",
      "eye strain free classroom surface",
      "heavy anodized aluminium border",
      "rounded protective corners",
      "smooth dust free chalk stroke",
      "zero reflection window light"
    ],
    buyingIntents: [
      "green chalkboard price in india",
      "school green board online buy",
      "classroom chalkboard manufacturer ahmedabad",
      "wholesale green boards for schools",
      "green board with gst bill",
      "4x8 green chalkboard rate",
      "4x6 school chalk board price",
      "2x3 green board for home"
    ],
    hubs: [
      { slug: "green-chalkboard-india", label: "Green Chalkboards Guide" },
      { slug: "whiteboard-for-coaching", label: "Coaching Center Boards" },
      { slug: "whiteboard-for-school", label: "School Classroom Boards" }
    ],
    defaultSizes: ["2x3 ft", "3x4 ft", "4x6 ft", "4x8 ft"]
  },
  magnetic_chalkboard: {
    primaryNoun: "magnetic green chalkboard",
    nouns: [
      "magnetic green chalkboard",
      "magnetic chalk board",
      "magnetic school green board",
      "magnetic matte green board",
      "steel backed chalkboard",
      "magnet chalk writing board",
      "classroom magnetic green slate",
      "teaching magnet chalkboard",
      "coaching magnetic green board"
    ],
    audiences: [
      "magnetic chalkboard for schools",
      "magnetic green board for kids",
      "magnetic chalkboard for coaching",
      "magnetic green board for preschool",
      "magnetic teaching aids board",
      "magnetic menu chalkboard for cafe"
    ],
    features: [
      "holds flash cards and magnets",
      "anti glare matte green steel surface",
      "scratch resistant chalk finish",
      "zero reflection classroom board",
      "heavy duty aluminium frame"
    ],
    buyingIntents: [
      "magnetic chalkboard price india",
      "buy magnetic green board online",
      "magnetic chalk board manufacturer gujarat",
      "bulk school magnetic chalkboard",
      "magnetic chalkboard with gst invoice"
    ],
    hubs: [
      { slug: "green-chalkboard-india", label: "Green Chalkboards" },
      { slug: "magnetic-boards-india", label: "Magnetic Boards" },
      { slug: "whiteboard-for-school", label: "School Classroom Boards" }
    ],
    defaultSizes: ["2x3 ft", "3x4 ft", "4x6 ft", "4x8 ft"]
  },
  ceramic_chalkboard: {
    primaryNoun: "ceramic green chalkboard",
    nouns: [
      "ceramic green chalkboard",
      "porcelain enamel green board",
      "e3 ceramic chalkboard",
      "heavy duty college green board",
      "magnetic ceramic green slate",
      "scratch proof green chalkboard"
    ],
    audiences: [
      "ceramic chalkboard for universities",
      "ceramic green board for IIT coaching",
      "ceramic chalkboard for schools",
      "lecture hall ceramic green board"
    ],
    features: [
      "vitreous enamel scratch proof green",
      "magnetic porcelain steel core",
      "lifetime chalk writing clarity",
      "anti glare low reflection finish"
    ],
    buyingIntents: [
      "ceramic green board price india",
      "e3 ceramic chalkboard manufacturer",
      "institutional ceramic chalkboard tender",
      "4x8 ceramic green board price"
    ],
    hubs: [
      { slug: "ceramic-boards-schools", label: "Ceramic Steel Boards" },
      { slug: "green-chalkboard-india", label: "Green Chalkboards" }
    ],
    defaultSizes: ["3x4 ft", "4x6 ft", "4x8 ft", "4x10 ft"]
  },
  double_sided: {
    primaryNoun: "double sided writing board",
    nouns: [
      "double sided board",
      "2 in 1 whiteboard and chalkboard",
      "both side writing board",
      "reversible whiteboard chalkboard",
      "dual surface writing board",
      "white and green combo board",
      "flip classroom board",
      "kids 2 in 1 study board",
      "marker and chalk double board"
    ],
    audiences: [
      "2 in 1 board for kids",
      "double sided board for tuition",
      "reversible board for coaching center",
      "double sided board for home study",
      "white and chalk board for teachers",
      "stand mounted double sided board"
    ],
    features: [
      "high gloss whiteboard one side",
      "matte green chalkboard back side",
      "single sturdy aluminium frame",
      "compatible with revolving stand",
      "two boards price of one"
    ],
    buyingIntents: [
      "double sided board price in india",
      "2 in 1 whiteboard chalkboard online",
      "white and green board buy india",
      "double side slate board for kids",
      "revolving 2 in 1 writing board"
    ],
    hubs: [
      { slug: "whiteboard-for-kids", label: "Boards for Kids" },
      { slug: "whiteboard-for-coaching", label: "Coaching Institute Boards" },
      { slug: "whiteboard-easel-stands", label: "Stand Setups" }
    ],
    defaultSizes: ["1.5x2 ft", "2x3 ft", "3x4 ft", "4x6 ft"]
  },
  notice_pin: {
    primaryNoun: "notice pin up board",
    nouns: [
      "notice board",
      "pin board",
      "pin up board",
      "softboard",
      "bulletin board",
      "velvet notice board",
      "cloth pin board",
      "felt display board",
      "office announcement board",
      "school display board",
      "vision board for bedroom",
      "push pin board"
    ],
    audiences: [
      "notice board for school",
      "notice board for office",
      "pin board for apartment society",
      "notice board for hospital",
      "vision pin board for students",
      "pin up board for college corridor",
      "factory safety notice board"
    ],
    features: [
      "self healing softboard core",
      "velvet fabric push pin cloth",
      "holds thumbtacks and push pins firmly",
      "blue red green grey maroon colours",
      "anodized aluminium frame pinboard"
    ],
    buyingIntents: [
      "notice board price in india",
      "buy pin up board online",
      "velvet softboard manufacturer ahmedabad",
      "school notice board bulk order",
      "custom colour notice board india"
    ],
    hubs: [
      { slug: "notice-pin-boards", label: "Notice & Pin Boards" },
      { slug: "whiteboard-for-office", label: "Office Display Systems" }
    ],
    defaultSizes: ["1.5x2 ft", "2x3 ft", "3x4 ft", "4x6 ft"]
  },
  cork_notice: {
    primaryNoun: "cork notice board",
    nouns: [
      "cork board",
      "cork notice board",
      "natural cork pin board",
      "push pin cork board",
      "office cork bulletin board",
      "memo cork wall board",
      "study cork board"
    ],
    audiences: [
      "cork board for study desk",
      "cork board for office cubicle",
      "cork notice board for cafe",
      "cork board for vision goals",
      "cork pin board for home kitchen"
    ],
    features: [
      "natural high density cork sheet",
      "pin holes close naturally",
      "warm minimalist look",
      "heavy anodized aluminium border"
    ],
    buyingIntents: [
      "cork board price in india",
      "buy natural cork pin board online",
      "cork notice board manufacturer ahmedabad",
      "custom size cork bulletin board"
    ],
    hubs: [
      { slug: "notice-pin-boards", label: "Notice & Cork Boards" },
      { slug: "whiteboard-for-office", label: "Office Display Systems" }
    ],
    defaultSizes: ["1.5x2 ft", "2x3 ft", "3x4 ft"]
  },
  adc_notice: {
    primaryNoun: "lockable acrylic door notice board",
    nouns: [
      "lockable notice board",
      "acrylic door notice board",
      "adc notice board",
      "glass door notice board alternative",
      "key lockable pin board",
      "housing society notice board",
      "apartment circular display cabinet",
      "weather shielded lobby notice board",
      "single door lock notice board",
      "double door lockable notice board"
    ],
    audiences: [
      "notice board for housing society",
      "lockable notice board for apartment",
      "notice board for school lobby",
      "lockable notice board for hospital",
      "notice board for factory gate",
      "notice board for bank branch",
      "college department circular board"
    ],
    features: [
      "shatterproof clear acrylic hinged door",
      "chrome lock with duplicate keys",
      "velvet softboard interior pin up",
      "45mm triple deep section box frame",
      "dust and tamper proof notices"
    ],
    buyingIntents: [
      "lockable notice board price in india",
      "housing society notice board buy online",
      "acrylic cover notice board manufacturer",
      "double door notice board price",
      "apartment lift lobby notice board"
    ],
    hubs: [
      { slug: "notice-pin-boards", label: "Lockable & Pin Notice Boards" },
      { slug: "display-boards-exhibitions", label: "Display Cabinets" }
    ],
    defaultSizes: ["2x3 ft", "3x4 ft", "4x6 ft"]
  },
  combination_board: {
    primaryNoun: "combination whiteboard and notice board",
    nouns: [
      "combination board",
      "combo whiteboard pin board",
      "half whiteboard half notice board",
      "dry erase and cork combo board",
      "office planner and pin board",
      "2 in 1 marker and pin up board"
    ],
    audiences: [
      "combo board for study room",
      "combo whiteboard for office cubicle",
      "combo board for home office desk",
      "combo board for hostel room"
    ],
    features: [
      "half high gloss whiteboard",
      "half velvet softboard pin up",
      "single frame space saving layout",
      "write notes and pin bills together"
    ],
    buyingIntents: [
      "combination whiteboard pin board price",
      "buy half whiteboard half notice board",
      "combo display board online india"
    ],
    hubs: [
      { slug: "notice-pin-boards", label: "Notice & Combo Boards" },
      { slug: "whiteboard-for-office", label: "Office Planners" }
    ],
    defaultSizes: ["1.5x2 ft", "2x3 ft", "3x4 ft"]
  },
  schedule_board: {
    primaryNoun: "printed dry wipe schedule board",
    nouns: [
      "schedule board",
      "weekly planner whiteboard",
      "monthly calendar dry erase board",
      "custom printed whiteboard",
      "factory production schedule board",
      "hospital duty roster board",
      "hotel room status board",
      "timetable marker board"
    ],
    audiences: [
      "schedule board for hospital OT",
      "production tracker board factory",
      "office team planner whiteboard",
      "school period timetable board",
      "custom grid board for warehouse"
    ],
    features: [
      "uv printed permanent table grid",
      "wipeable dry erase overlay",
      "custom columns rows and logo",
      "heavy aluminium perimeter frame"
    ],
    buyingIntents: [
      "custom printed whiteboard price india",
      "weekly schedule whiteboard buy",
      "industrial tracking board manufacturer"
    ],
    hubs: [
      { slug: "display-boards-exhibitions", label: "Custom Schedule & Display" },
      { slug: "whiteboard-for-office", label: "Office KPI Planners" }
    ],
    defaultSizes: ["2x3 ft", "3x4 ft", "4x6 ft"]
  },
  folder_display: {
    primaryNoun: "acrylic folder display board",
    nouns: [
      "acrylic folder display board",
      "factory document pocket board",
      "sop display board",
      "a4 acrylic sleeve board",
      "lean 5s kaizen display board",
      "qc inspection document board"
    ],
    audiences: [
      "sop display board for pharma factory",
      "iso compliance board for manufacturing",
      "5s kaizen board for shopfloor",
      "notice pocket board for warehouse",
      "clinic certificate pocket board"
    ],
    features: [
      "transparent a4 acrylic pockets",
      "instant sheet slide in swap",
      "no tape or pin damage to papers",
      "rigid aluminium wall frame"
    ],
    buyingIntents: [
      "acrylic pocket display board price",
      "5s lean display board manufacturer",
      "factory sop folder board ahmedabad"
    ],
    hubs: [
      { slug: "display-boards-exhibitions", label: "Factory & Exhibition Displays" },
      { slug: "notice-pin-boards", label: "Notice Display Boards" }
    ],
    defaultSizes: ["2x3 ft", "3x4 ft", "4x6 ft"]
  },
  grooved_display: {
    primaryNoun: "grooved letter welcome board",
    nouns: [
      "grooved welcome board",
      "changeable letter directory board",
      "hotel lobby directory board",
      "temple donation name board",
      "office floor index display board"
    ],
    audiences: [
      "welcome board for hotel reception",
      "building tenant directory board",
      "hospital OPD schedule letter board",
      "clubhouse event menu board"
    ],
    features: [
      "precision velvet grooved slots",
      "reusable push in letters and numbers",
      "optional lockable acrylic front door",
      "clean aligned typography look"
    ],
    buyingIntents: [
      "grooved welcome board price india",
      "hotel lobby changeable letter board",
      "directory board manufacturer gujarat"
    ],
    hubs: [{ slug: "display-boards-exhibitions", label: "Display & Directory Boards" }],
    defaultSizes: ["2x3 ft", "3x4 ft"]
  },
  perforated_display: {
    primaryNoun: "perforated letter and peg board",
    nouns: [
      "perforated display board",
      "peg letter board",
      "notice pegboard",
      "church hospital announcement pegboard",
      "punched velvet display panel"
    ],
    audiences: [
      "perforated board for hospital directory",
      "peg board for school honor roll",
      "hotel tariff rate board"
    ],
    features: [
      "even hole grid for plastic pegs",
      "velvet background high contrast",
      "aluminium architectural frame"
    ],
    buyingIntents: [
      "perforated peg board price india",
      "buy letter pegboard manufacturer"
    ],
    hubs: [{ slug: "display-boards-exhibitions", label: "Display Boards" }],
    defaultSizes: ["2x3 ft", "3x4 ft"]
  },
  letters_set: {
    primaryNoun: "letters and figures pin set",
    nouns: [
      "plastic letters and figures set",
      "changeable welcome board alphabets",
      "pin back display numbers",
      "directory board alphabet kit"
    ],
    audiences: [
      "replacement letters for welcome board",
      "hotel directory board letter refill",
      "office notice board letter set"
    ],
    features: [
      "moulded white and gold plastic",
      "fits grooved and perforated boards",
      "complete A-Z and 0-9 assortment"
    ],
    buyingIntents: [
      "changeable board letters set buy",
      "grooved board figure kit india"
    ],
    hubs: [{ slug: "display-boards-exhibitions", label: "Display Accessories" }],
    defaultSizes: ["Standard Kit"]
  },
  practice_board: {
    primaryNoun: "four line square line practice board",
    nouns: [
      "four line handwriting board",
      "square line maths slate",
      "kids preschool practice whiteboard",
      "ruled english cursive board",
      "reusable kids handwriting slate"
    ],
    audiences: [
      "handwriting board for preschool kids",
      "nursery and kg writing slate",
      "primary school maths box board",
      "montessori tracing whiteboard"
    ],
    features: [
      "printed red and blue four lines",
      "reverse or split square maths grid",
      "dry erase reusable kids surface",
      "lightweight safe rounded corners"
    ],
    buyingIntents: [
      "four line whiteboard for kids price",
      "preschool ruled writing board buy",
      "reusable handwriting practice slate india"
    ],
    hubs: [
      { slug: "whiteboard-for-kids", label: "Boards for Kids" },
      { slug: "whiteboard-for-school", label: "Preschool & Primary Boards" }
    ],
    defaultSizes: ["1x1.5 ft", "1.5x2 ft"]
  },
  key_hanger: {
    primaryNoun: "wall key hanger organizer board",
    nouns: [
      "key hanger board",
      "key holder wall rack",
      "office reception key cabinet",
      "security guard room key board",
      "hotel room key hanger board"
    ],
    audiences: [
      "key hanger board for office",
      "key holder for apartment security",
      "factory store room key board",
      "hostel and hotel reception key rack"
    ],
    features: [
      "numbered heavy metal hooks",
      "velvet felt backing surface",
      "aluminium wall frame"
    ],
    buyingIntents: [
      "key hanger board price india",
      "office wall key holder rack online"
    ],
    hubs: [{ slug: "display-boards-exhibitions", label: "Facility Display Essentials" }],
    defaultSizes: ["1x1.5 ft", "1.5x2 ft"]
  },
  study_table: {
    primaryNoun: "kids homework study table",
    nouns: [
      "kids study table",
      "foldable homework desk",
      "children reading table",
      "portable bed lap study desk",
      "kids floor writing table"
    ],
    audiences: [
      "study table for school kids",
      "homework table for class 1 to 8",
      "compact bedroom study table",
      "hostel student foldable desk"
    ],
    features: [
      "foldable steel legs easy storage",
      "smooth laminated wipeable top",
      "compact portable room fit"
    ],
    buyingIntents: [
      "kids homework table price india",
      "foldable student study desk online"
    ],
    hubs: [
      { slug: "whiteboard-for-kids", label: "Kids Study Essentials" },
      { slug: "school-classroom-benches", label: "School Desks & Benches" }
    ],
    defaultSizes: ["Standard"]
  },
  stand_easel: {
    primaryNoun: "whiteboard easel floor stand",
    nouns: [
      "whiteboard stand",
      "display board tripod stand",
      "telescopic easel stand",
      "three leg flipchart stand",
      "four leg heavy board stand",
      "zig zag folding stand",
      "360 degree revolving stand",
      "rolling whiteboard stand with wheels"
    ],
    audiences: [
      "stand for 2x3 and 3x4 whiteboard",
      "stand for 4x6 revolving classroom board",
      "exhibition easel stand for college",
      "conference room mobile board stand",
      "retail welcome poster easel stand"
    ],
    features: [
      "powder coated tubular steel",
      "adjustable height clamp brackets",
      "lockable caster wheels on revolving",
      "folds flat for compact transport"
    ],
    buyingIntents: [
      "whiteboard stand price in india",
      "revolving board stand buy online",
      "telescopic tripod stand ahmedabad",
      "heavy duty school board stand"
    ],
    hubs: [
      { slug: "whiteboard-easel-stands", label: "Board Stands & Easels" },
      { slug: "whiteboard-for-office", label: "Mobile Conference Setups" }
    ],
    defaultSizes: ["Fits 2x3 ft to 4x8 ft"]
  },
  storage_box: {
    primaryNoun: "office wall mount facility organizer",
    nouns: [
      "wall mount organizer",
      "first aid box wall cabinet",
      "society suggestion letter box",
      "office wall file rack",
      "reception magazine stand",
      "newspaper reading stand"
    ],
    audiences: [
      "factory compliance wall cabinet",
      "school clinic and office corridor",
      "apartment lobby mail and complaint box",
      "bank and showroom waiting lounge"
    ],
    features: [
      "powder coated steel or acrylic",
      "easy wall mounting slots",
      "clean institutional finish"
    ],
    buyingIntents: [
      "institutional organizer rack price india",
      "buy office display rack online"
    ],
    hubs: [{ slug: "whiteboard-easel-stands", label: "Stands & Facility Storage" }],
    defaultSizes: ["Standard"]
  },
  clipboard: {
    primaryNoun: "heavy duty writing clipboard",
    nouns: [
      "writing clipboard",
      "exam pad clipboard",
      "acrylic transparent clipboard",
      "mdf wooden finish exam pad",
      "office inspection clipboard",
      "a4 foolscap clip board",
      "hospital patient chart pad"
    ],
    audiences: [
      "clipboard for board exams",
      "exam writing pad for students",
      "factory supervisor checklist pad",
      "doctor hospital nurse clipboard",
      "warehouse audit clip pad"
    ],
    features: [
      "strong chrome spring wire clip",
      "a4 and legal paper compatibility",
      "smooth rigid flat backing",
      "shatter resistant acrylic or prelaminated mdf"
    ],
    buyingIntents: [
      "exam pad clipboard price india",
      "bulk school exam pad supplier",
      "acrylic clipboard wholesale gujarat"
    ],
    hubs: [{ slug: "whiteboard-for-school", label: "School & Exam Essentials" }],
    defaultSizes: ["A4 / Foolscap"]
  },
  school_bench: {
    primaryNoun: "school dual desk classroom bench",
    nouns: [
      "school bench",
      "classroom dual desk",
      "school student desk and bench",
      "steel frame classroom furniture",
      "two seater school desk",
      "college lecture desk bench",
      "play school kids desk",
      "coaching institute desk bench"
    ],
    audiences: [
      "school bench for primary classes",
      "classroom desk for high school",
      "dual bench for coaching center",
      "college auditorium desk",
      "kindergarten classroom bench"
    ],
    features: [
      "heavy cr pipe powder coated steel frame",
      "pre laminated particle or plywood top",
      "ergonomic book shelf under desk",
      "anti rust floor rubber shoes"
    ],
    buyingIntents: [
      "school bench price in india",
      "dual desk school furniture manufacturer",
      "school bench supplier ahmedabad gujarat",
      "bulk institutional school desk quote"
    ],
    hubs: [
      { slug: "school-classroom-benches", label: "School Classroom Benches" },
      { slug: "whiteboard-for-school", label: "Complete Classroom Setup" }
    ],
    defaultSizes: ["Primary / Middle / Senior"]
  }
};

function classifyProductFamily(p: Product): ProductFamily {
  const s = p.slug.toLowerCase();
  const c = p.categoryId.toLowerCase();
  const n = p.name.toLowerCase();

  if (c === "school-benches" || s.startsWith("pds-sb")) return "school_bench";
  if (c === "clipboards" || s.includes("clipboard")) return "clipboard";
  if (c === "board-stands") {
    if (s.includes("first-aid") || s.includes("letter-box") || s.includes("file-rack") || s.includes("magazine-stand") || s.includes("newspaper-stand")) {
      return "storage_box";
    }
    return "stand_easel";
  }
  if (s.includes("four-line") || s.includes("square-line") || s.includes("practice-board")) return "practice_board";
  if (s.includes("homework-table") || s.includes("study-table")) return "study_table";
  if (s.includes("key-hanger")) return "key_hanger";
  if (s.includes("letters-and-figures")) return "letters_set";
  if (s.includes("perforated")) return "perforated_display";
  if (s.includes("grooved")) return "grooved_display";
  if (s.includes("acrylic-folder") || s.includes("folder-display")) return "folder_display";
  if (c === "schedule-boards" || s.includes("schedule")) return "schedule_board";
  if (s.includes("combination")) return "combination_board";
  if (c === "acrylic-door-cover-notice-boards" || s.includes("adc-notice")) return "adc_notice";
  if (s.includes("cork-notice")) return "cork_notice";
  if (c === "notice-boards" || n.includes("notice board") || n.includes("pin")) return "notice_pin";
  if (c === "double-sided-boards" || p.doubleSided) return "double_sided";
  if (c === "chalk-boards" || n.includes("chalk")) {
    if (s.includes("ceramic") || n.includes("ceramic")) return "ceramic_chalkboard";
    if (p.magnetic || s.includes("magnetic")) return "magnetic_chalkboard";
    return "chalkboard";
  }
  if (s.includes("ceramic") || n.includes("ceramic")) return "ceramic_whiteboard";
  if (p.magnetic || s.includes("magnetic")) return "magnetic_whiteboard";
  return "whiteboard";
}

function cleanKeyword(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/[()]/g, "")
    .trim()
    .toLowerCase();
}

function variantSizePhrases(product: Product, seed: FamilySeed): string[] {
  const out: string[] = [];
  const rawSizes = product.variants
    .filter((v) => (v.packQty ?? 1) === 1)
    .map((v) => v.size?.label)
    .filter((l): l is string => Boolean(l));
  const list = rawSizes.length > 0 ? rawSizes : seed.defaultSizes;
  const baseNoun = seed.primaryNoun;

  for (const label of list.slice(0, 8)) {
    const clean = label.trim().toLowerCase();
    const compact = clean.replace(/\s*x\s*/g, "x").replace(/\s+ft\b/i, "");
    out.push(`${clean} ${baseNoun}`);
    out.push(`${baseNoun} ${clean}`);
    if (compact !== clean && !clean.includes("fits") && !clean.includes("standard")) {
      out.push(`${compact} ft ${baseNoun}`);
      out.push(`${compact} feet ${baseNoun} price`);
      const cm = STANDARD_FT_TO_CM[compact];
      if (cm) {
        out.push(`${cm} ${baseNoun}`);
      }
    }
  }
  out.push(`small size ${baseNoun}`, `medium size ${baseNoun}`, `large size ${baseNoun}`, `custom size ${baseNoun}`);
  return out;
}

export function buildProductKeywordPack(
  product: Product,
  categoryName?: string | null,
  seriesName?: string | null
): ProductSeoKeywordPack {
  const family = classifyProductFamily(product);
  const seed = FAMILY_SEEDS[family];
  const baseNoun = seed.primaryNoun;
  const prodNameClean = cleanKeyword(product.name);
  const catClean = categoryName ? cleanKeyword(categoryName) : "";
  const serClean = seriesName ? cleanKeyword(seriesName) : "";
  const coloursClean = (product.colours ?? []).map((c) => cleanKeyword(c)).filter(Boolean);

  const rawPool: string[] = [
    prodNameClean,
    `${prodNameClean} price`,
    `${prodNameClean} india`,
    `plusmark ${prodNameClean}`,
    `buy ${prodNameClean} online`,
    ...(product.keywords ?? []),
    ...(product.tags ?? []).filter((t) => !/^frame(?:-links|-label)?:/i.test(t)),
    ...seed.nouns,
    ...seed.audiences,
    ...seed.features,
    ...seed.buyingIntents,
    ...variantSizePhrases(product, seed),
    ...PAN_INDIA_CITIES.map((city) => `${baseNoun} in ${city}`),
    ...PAN_INDIA_CITIES.slice(0, 8).map((city) => `buy ${baseNoun} ${city}`),
    ...(catClean ? [catClean, `plusmark ${catClean}`, `best ${catClean} india`, `${catClean} online india`, `${catClean} with gst`] : []),
    ...(serClean ? [serClean, `${serClean} ${baseNoun}`, `plusmark ${serClean} series`] : []),
    ...(product.frame ? [`${cleanKeyword(product.frame)}`, `${baseNoun} ${cleanKeyword(product.frame)}`] : []),
    ...(product.surface ? [`${cleanKeyword(product.surface)}`] : []),
    ...coloursClean.flatMap((col) => [`${col} ${baseNoun}`, `${col} fabric notice board`]),
    ...(product.hsnCode ? [`hsn ${product.hsnCode} ${baseNoun}`, `${baseNoun} gst rate ${product.gstRatePercent ?? 12}%`] : []),
    ...product.variants.slice(0, 4).map((v) => v.sku.toLowerCase()),
    "made in ahmedabad display board",
    "direct factory writing board india",
    "pan india shipping display systems",
    "institutional school tender supplier india",
    "bulk office board quotation",
    "b2b gst tax invoice board",
    "school classroom furniture & boards india",
    "best writing board brand india",
    "plusmark display system narol",
    "plusmark boards gujarat"
  ];

  // Ensure even short accessory SKUs surpass 105 relevant domain combinations without nonsense spam
  const extraModifiers = [
    "wall mount",
    "heavy duty",
    "school supply",
    "office supply",
    "teacher use",
    "student use",
    "home study",
    "coaching institute",
    "college classroom",
    "hospital corridor",
    "factory display",
    "commercial grade",
    "online order",
    "fast delivery",
    "made in india",
    "original plusmark",
    "durable frame",
    "best rate"
  ];
  for (const mod of extraModifiers) {
    rawPool.push(`${baseNoun} ${mod}`, `${mod} ${baseNoun}`);
  }

  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const item of rawPool) {
    const k = cleanKeyword(item);
    if (!k || k.length < 3 || k.startsWith("frame")) continue;
    if (seen.has(k)) continue;
    seen.add(k);
    keywords.push(k);
    if (keywords.length >= 120) break;
  }

  // Fallback top-up in case a minimal draft product has sparse fields
  if (keywords.length < 105) {
    for (const n of seed.nouns) {
      for (const city of PAN_INDIA_CITIES) {
        const candidate = cleanKeyword(`${n} ${city}`);
        if (!seen.has(candidate)) {
          seen.add(candidate);
          keywords.push(candidate);
        }
        if (keywords.length >= 110) break;
      }
      if (keywords.length >= 110) break;
    }
  }

  const singleSizes = product.variants
    .filter((v) => (v.packQty ?? 1) === 1)
    .map((v) => v.size?.label)
    .filter((l): l is string => Boolean(l));
  const sizeSpanText =
    singleSizes.length > 1
      ? `${singleSizes[0]} up to ${singleSizes[singleSizes.length - 1]} (${singleSizes.length} standard sizes)`
      : singleSizes[0] ?? "standard institutional dimensions";

  const faqs: ProductSeoFaqItem[] = [
    {
      question: `Where is ${product.name} best used?`,
      answer: `${product.name} (${seed.primaryNoun}) is engineered for ${seed.audiences
        .slice(0, 4)
        .map((a) => a.replace(`${baseNoun} `, ""))
        .join(", ")} with a ${product.surface || "commercial-grade working surface"} and ${product.frame || "rigid frame construction"}.`
    },
    {
      question: `What sizes and configurations are available for ${product.name}?`,
      answer: `Available in ${sizeSpanText}. Wall-mounting hardware is supported, and custom institutional sizes or bulk school/office quantities can be supplied directly from our Narolgam, Ahmedabad factory.`
    },
    {
      question: `Is ${product.name} magnetic, and does Plusmark provide a GST tax invoice?`,
      answer: `${
        product.magnetic
          ? "Yes — this model features a steel-backed magnetic surface that accepts magnets alongside writing."
          : "This model is crafted as a lightweight non-magnetic construction; if you need magnet support, explore our Magnetic series on the frame switcher above."
      } All online and institutional orders include a valid GST tax invoice (HSN ${product.hsnCode || "96100000"}, ${product.gstRatePercent ?? 12}% GST).`
    },
    {
      question: `How long does delivery take across Ahmedabad, Gujarat, and Pan-India?`,
      answer: `Orders ship directly from our Ahmedabad plant with protective corner and edge packaging. Local Ahmedabad pickup/dispatch typically delivers in 1–2 days, major Gujarat & metro cities in 2–5 days, and Pan-India locations in 3–7 business days.`
    }
  ];

  return {
    keywords,
    genericAliases: Array.from(new Set(seed.nouns.slice(0, 8))),
    recommendedHubs: seed.hubs,
    faqs
  };
}
