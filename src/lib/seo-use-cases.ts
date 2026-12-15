import type { Product } from "@/types";

export interface UseCaseHub {
  slug: string;
  badge: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  lead: string;
  whySectionTitle: string;
  checklist: string[];
  sizeTips: { roomOrUse: string; recommendedSize: string; bestGrade: string }[];
  faqs: { question: string; answer: string }[];
  matchProduct: (p: Product) => boolean;
}

export const USE_CASE_HUBS: UseCaseHub[] = [
  {
    slug: "whiteboard-for-kids",
    badge: "Home & Study",
    title: "Whiteboard for Kids & Home Study",
    seoTitle: "Whiteboard for Kids India — Safe Corners & Best Home Study Sizes",
    seoDescription:
      "Shop reusable dry-erase whiteboards, 2-in-1 chalk+marker boards, and ruled practice slates for kids & home study. Safe ABS corners, easy wipe surface & Pan-India delivery.",
    keywords: [
      "whiteboard for kids",
      "kids study white board",
      "small whiteboard for kids",
      "2 in 1 whiteboard chalkboard kids",
      "four line handwriting whiteboard",
      "kids magnetic alphabet board",
      "home study marker board india",
      "reusable kids slate board"
    ],
    lead: "Replace messy paper notebooks with safe, rounded-corner dry-erase boards, 2-in-1 marker+chalk combo boards, and four-line handwriting slates designed for home study.",
    whySectionTitle: "How to choose a safe board for children",
    checklist: [
      "Pick ABS dual-tone or rounded safety corners (`Eco Premium` or `Metallic Premium`) instead of sharp raw aluminium edges.",
      "For ages 3–8, choose a Double-Sided Whiteboard + Green Chalkboard (`1.5×2 ft` or `2×3 ft`) or the Four-Line & Square-Line Practice Board.",
      "Choose a Magnetic White Board if your child uses magnetic phonics letters, flashcards, or fridge numbers.",
      "Always pair with water-based low-odour dry-erase markers and wipe weekly with a damp microfibre cloth."
    ],
    sizeTips: [
      { roomOrUse: "Desk / Lap Study & Toddlers", recommendedSize: "1×1.5 ft or 1.5×2 ft", bestGrade: "Four-Line Practice / Eco Regular" },
      { roomOrUse: "Bedroom Study Wall (Class 1–8)", recommendedSize: "2×3 ft (60×90 cm)", bestGrade: "Eco Premium / Magnetic / 2-in-1" },
      { roomOrUse: "Board Exam & JEE/NEET Wall", recommendedSize: "3×4 ft or 4×4 ft", bestGrade: "Metallic Premium / Deluxe Standard" }
    ],
    faqs: [
      {
        question: "Which whiteboard size is best for kids home study?",
        answer: "1.5×2 ft works well beside a study table for toddlers and primary kids, while 2×3 ft is the most popular Indian home-study size for classes 4 to 10."
      },
      {
        question: "Are Plusmark kids boards safe to handle and mount?",
        answer: "Yes. Our Eco Premium and Metallic Premium boards feature virgin ABS molded corners without sharp burrs and include wall-hanging cleats."
      },
      {
        question: "Should I pick magnetic or non-magnetic for kids?",
        answer: "Pick magnetic if you want to stick timetable charts, magnets, or ABC letter tiles onto the board. If it is strictly for daily math/homework practice, non-magnetic is lighter and more budget-friendly."
      }
    ],
    matchProduct: (p) =>
      p.categoryId === "white-boards" ||
      p.categoryId === "double-sided-boards" ||
      p.slug.includes("practice-board") ||
      p.slug.includes("homework-table")
  },
  {
    slug: "whiteboard-for-school",
    badge: "Education & Schools",
    title: "Classroom Whiteboards for Schools & Colleges",
    seoTitle: "Classroom Whiteboards for Schools India — 4x6, 4x8 & Ceramic Steel",
    seoDescription:
      "Heavy-duty school classroom whiteboards, ceramic E3 smart-class projection boards, green chalkboards & GST bulk supply direct from Plusmark Ahmedabad factory.",
    keywords: [
      "whiteboard for school classroom",
      "classroom writing board india",
      "4x8 school whiteboard price",
      "ceramic classroom whiteboard",
      "smart class projector whiteboard",
      "bulk school boards supplier india",
      "institutional classroom board gst bill"
    ],
    lead: "Built for 6–8 hours of daily classroom teaching: heavy anodized frames, warp-resistant backings, and Melamine, Magnetic, or E3 Ceramic Steel faces in 4×6 ft to 4×12 ft.",
    whySectionTitle: "School procurement checklist",
    checklist: [
      "For standard classes writing 3–5 periods/day with markers, Deluxe 45 mm or Metallic Premium delivers rigid wall stability.",
      "For smart classrooms using short-throw projectors or 8+ hours of heavy daily wiping, choose Low-Glare Ceramic Steel.",
      "Every institutional purchase includes an official Plusmark GST Tax Invoice (HSN 96100000) and multi-board pallet/bulk dispatch."
    ],
    sizeTips: [
      { roomOrUse: "Small Tuition / Lab Room", recommendedSize: "3×4 ft or 4×4 ft", bestGrade: "Deluxe Standard / Metallic Premium" },
      { roomOrUse: "Standard Classroom (30–40 students)", recommendedSize: "4×6 ft (120×180 cm)", bestGrade: "Metallic Premium / Ceramic Steel" },
      { roomOrUse: "Large Classroom / Lecture Hall", recommendedSize: "4×8 ft or 4×10 ft", bestGrade: "Deluxe 45mm Ceramic Steel" }
    ],
    faqs: [
      {
        question: "What is the standard classroom whiteboard size in Indian schools?",
        answer: "4×6 ft and 4×8 ft are standard across CBSE/ICSE classrooms so students sitting in the back row can read cleanly."
      },
      {
        question: "Why do schools prefer Ceramic Steel for smart classrooms?",
        answer: "Porcelain enamel (E3 Ceramic) has a matte anti-glare finish that eliminates projector hotspot reflection while resisting permanent scratches and ghosting for 10+ years."
      }
    ],
    matchProduct: (p) =>
      p.categoryId === "white-boards" || p.categoryId === "chalk-boards" || p.categoryId === "acrylic-door-cover-notice-boards"
  },
  {
    slug: "whiteboard-for-office",
    badge: "Corporate & Teams",
    title: "Office, Conference & KPI Planning Whiteboards",
    seoTitle: "Office Whiteboards & Magnetic Planners India — Conference & Startup Boards",
    seoDescription:
      "Sleek Metallic Premium, Magnetic Steel, Custom Schedule & Revolving Whiteboards for Indian offices, meeting rooms, factories & startups. Valid B2B GST billing.",
    keywords: [
      "whiteboard for office meeting",
      "conference room magnetic whiteboard",
      "office kanban planning board",
      "factory kpi schedule board",
      "work from home wall whiteboard",
      "revolving office board with stand",
      "corporate office stationery boards gst"
    ],
    lead: "Clean architectural lines, chrome/dual-tone corners, and magnetic steel surfaces built for sprint boards, conference rooms, factory 5S KPI walls, and executive cabins.",
    whySectionTitle: "Choosing the right office board setup",
    checklist: [
      "Choose Metallic Premium or Magnetic White Boards so printed sprint sheets, blueprints, and magnet markers stay neatly pinned without tape.",
      "Add a Dry Wipe Schedule Board or Acrylic Folder Display Board for SOP tracking, HR shift rosters, or ISO shopfloor audits.",
      "Need mobility across meeting pods? Pair a Double-Sided Board with our Revolving Stand on locking wheels."
    ],
    sizeTips: [
      { roomOrUse: "Personal Workstation / Cabin", recommendedSize: "2×3 ft or 3×4 ft", bestGrade: "Metallic Premium Magnetic / Combo Board" },
      { roomOrUse: "6–10 Seat Conference Room", recommendedSize: "4×6 ft", bestGrade: "Metallic Premium Magnetic / Ceramic" },
      { roomOrUse: "Agile / War Room / Factory KPI", recommendedSize: "4×8 ft + Acrylic Folder Board", bestGrade: "Deluxe Standard Magnetic + SOP Folders" }
    ],
    faqs: [
      {
        question: "Do offices get a valid B2B GST input tax invoice?",
        answer: "Yes. Enter your company GSTIN at checkout or contact our corporate desk to receive a GST-compliant tax invoice (HSN 96100000)."
      },
      {
        question: "Can magnets hold A4 printed charts on Plusmark magnetic boards?",
        answer: "Yes — our steel-backed magnetic boards grip standard button magnets and neodymium pins firmly for schedules, charts, and SOP sheets."
      }
    ],
    matchProduct: (p) =>
      p.categoryId === "white-boards" ||
      p.categoryId === "schedule-boards" ||
      p.slug.includes("combination") ||
      p.slug.includes("revolving-stand") ||
      p.slug.includes("acrylic-folder")
  },
  {
    slug: "whiteboard-for-coaching",
    badge: "Coaching & Tuitions",
    title: "Coaching, JEE/NEET & Tuition Center Writing Boards",
    seoTitle: "Coaching & Tuition Writing Boards India — Large 4x6 & 4x8 Non-Glare",
    seoDescription:
      "Anti-glare Green Chalkboards, heavy-use Ceramic Whiteboards, and studio camera-friendly 4x6 & 4x8 classroom boards for coaching centers and online YouTube educators.",
    keywords: [
      "whiteboard for coaching center",
      "youtube teaching whiteboard low glare",
      "tuition class 4x6 whiteboard",
      "green chalkboard coaching institute",
      "ceramic board for online teaching",
      "kota style classroom green board",
      "large writing board for teachers"
    ],
    lead: "Engineered for continuous batch teaching and studio video recording: low-glare Ceramic surfaces for camera lighting and smooth high-contrast Green Chalkboards.",
    whySectionTitle: "Why studio & coaching centers choose Plusmark",
    checklist: [
      "Recording YouTube or hybrid courses? Ceramic Whiteboards and Matte Green Chalkboards scatter LED studio lights instead of creating bright glare spots.",
      "Running 6+ batches daily? Porcelain Ceramic E3 resists ink staining far longer than budget laminated boards.",
      "Need extra writing real estate? Go straight to 4×8 ft or dual-board wall mounting."
    ],
    sizeTips: [
      { roomOrUse: "Home Tuition Batch (6–12 students)", recommendedSize: "3×4 ft or 4×5 ft", bestGrade: "Eco Premium / Metallic Premium" },
      { roomOrUse: "YouTube Camera Recording Studio", recommendedSize: "4×6 ft", bestGrade: "Ceramic White / Matte Green Chalkboard" },
      { roomOrUse: "Large Coaching Lecture Hall", recommendedSize: "4×8 ft or 4×10 ft", bestGrade: "Deluxe Ceramic / Magnetic Chalkboard" }
    ],
    faqs: [
      {
        question: "Which board avoids light reflection on camera for YouTube teaching?",
        answer: "Matte Green Chalkboards and Ceramic Steel Boards diffuse studio LED glare much better than high-gloss resin surfaces."
      },
      {
        question: "Does dry-erase ink stain after 5–6 hours of back-to-back batches?",
        answer: "High-Pressure Laminate (HPL) and Porcelain Ceramic wipe effortlessly even after long batches. Wipe once daily with a damp cloth to keep HPL gleaming."
      }
    ],
    matchProduct: (p) =>
      p.slug.includes("ceramic") ||
      p.categoryId === "chalk-boards" ||
      p.slug.includes("metallic-premium-white-board") ||
      p.slug.includes("eco-premium-white-board")
  },
  {
    slug: "whiteboard-sizes-india",
    badge: "Size Guide",
    title: "Whiteboard Sizes & Dimensions Chart (1.5×2 ft to 4×8 ft)",
    seoTitle: "Whiteboard Sizes Chart India — 1.5x2, 2x3, 3x4, 4x6 & 4x8 ft Prices",
    seoDescription:
      "Compare every standard Indian whiteboard size in feet and centimetres (1x1.5 ft to 4x8 ft), weights, shipping dimensions & prices before buying.",
    keywords: [
      "whiteboard sizes in feet and cm",
      "2x3 whiteboard dimensions",
      "3x4 whiteboard size price",
      "4x6 feet whiteboard price india",
      "4x8 jumbo whiteboard dimensions",
      "standard classroom board size",
      "custom size writing board"
    ],
    lead: "Don't guess size by photo alone — match exact feet and centimetre dimensions (`1×1.5 ft`, `1.5×2 ft`, `2×3 ft`, `3×4 ft`, `4×6 ft`, `4×8 ft`) to your room width and viewing distance.",
    whySectionTitle: "Quick viewing-distance formula",
    checklist: [
      "Multiply viewing distance in feet by ~6–8 inches vertically to keep handwriting readable from the back row.",
      "Always measure doorway & staircase clearance before ordering `4×6 ft` or `4×8 ft` rigid single-piece panels.",
      "Plusmark lists exact centimetres, box dimensions, and courier weights on every SKU page."
    ],
    sizeTips: [
      { roomOrUse: "1.5×2 ft (45×60 cm)", recommendedSize: "Personal notes, kitchen & kids desk", bestGrade: "Compact · 1–3 m viewing" },
      { roomOrUse: "2×3 ft (60×90 cm)", recommendedSize: "Best-seller for home study & small office", bestGrade: "Mid-Size · 2–4 m viewing" },
      { roomOrUse: "3×4 ft (90×120 cm)", recommendedSize: "Tuition batch & team huddle wall", bestGrade: "Popular · 3–6 m viewing" },
      { roomOrUse: "4×6 ft (120×180 cm)", recommendedSize: "Standard school classroom & conference room", bestGrade: "Classroom · 5–8 m viewing" },
      { roomOrUse: "4×8 ft (120×240 cm)", recommendedSize: "Auditorium, coaching hall & agile wall", bestGrade: "Jumbo · 6–10 m viewing" }
    ],
    faqs: [
      {
        question: "What is the most popular home and student size?",
        answer: "2×3 ft (60×90 cm) fits comfortably on virtually any bedroom or study wall while giving plenty of writing space."
      },
      {
        question: "Can Plusmark make custom non-standard sizes?",
        answer: "Yes — for schools, offices, or pillar-to-pillar classroom walls, reach out via Contact with your exact width and height in cm/inches for custom cutting."
      }
    ],
    matchProduct: (p) => p.categoryId === "white-boards" || p.categoryId === "chalk-boards" || p.categoryId === "notice-boards"
  },
  {
    slug: "magnetic-boards-india",
    badge: "Magnetic Steel",
    title: "Magnetic Whiteboards & Chalkboards",
    seoTitle: "Magnetic Whiteboards & Chalkboards India — Steel Backed Marker Boards",
    seoDescription:
      "Shop heavy-duty steel-backed magnetic dry-erase whiteboards & magnetic green chalkboards for kids letters, office charts & schools. Ships pan-India with GST invoice.",
    keywords: [
      "magnetic whiteboard india",
      "magnetic green chalkboard",
      "magnetic marker board price",
      "steel writing board",
      "fridge magnet wall board",
      "office magnetic planner board"
    ],
    lead: "Galvanized steel cores bonded cleanly to smooth writing resin or matte green finish — write with markers/chalk AND stick printed charts, dusters, or teaching magnets.",
    whySectionTitle: "Why choose Magnetic over Non-Magnetic",
    checklist: [
      "Pin reference documents, student flashcards, or safety checklists with magnets instead of tearing paper with sticky tape.",
      "Keep magnetic markers and dusters docked directly on the board so they don't go missing.",
      "Steel core adds natural rigidity and reduces long-term warping on large `4×6` and `4×8` walls."
    ],
    sizeTips: [
      { roomOrUse: "Kids Alphabet & Learning", recommendedSize: "1.5×2 ft or 2×3 ft", bestGrade: "Eco Regular / Eco Premium Magnetic" },
      { roomOrUse: "Office Scrum / Planning", recommendedSize: "3×4 ft or 4×6 ft", bestGrade: "Metallic Premium Magnetic" },
      { roomOrUse: "Heavy Factory / College Use", recommendedSize: "4×6 ft or 4×8 ft", bestGrade: "Deluxe Standard Magnetic / Ceramic" }
    ],
    faqs: [
      {
        question: "Do normal fridge magnets work on Plusmark magnetic boards?",
        answer: "Yes! Both standard rubberized fridge magnets and strong neodymium button magnets hold cleanly across the full writing surface."
      }
    ],
    matchProduct: (p) => p.magnetic || p.slug.includes("ceramic")
  },
  {
    slug: "ceramic-boards-schools",
    badge: "Porcelain Enamel E3",
    title: "Heavy-Duty Ceramic Steel Writing & Projection Boards",
    seoTitle: "Ceramic Steel Whiteboard & Chalkboard India — Zero Ghosting E3 Porcelain",
    seoDescription:
      "Scratch-proof vitreous ceramic steel boards engineered for 10+ year daily school & smart-classroom projector performance. Direct factory supply from Ahmedabad.",
    keywords: [
      "ceramic steel whiteboard",
      "e3 porcelain enamel board",
      "smart class projector whiteboard",
      "anti glare projection board",
      "lifetime warranty whiteboard surface india",
      "university ceramic chalkboard"
    ],
    lead: "Fired vitreous porcelain enamel fused onto steel delivers scratch resistance, chemical resistance against accidental permanent marker ink, and low-glare projector clarity.",
    whySectionTitle: "Melamine vs Magnetic HPL vs Ceramic Steel",
    checklist: [
      "Standard melamine/HPL shines brightly under ceiling projectors; Ceramic Steel's low-gloss enamel prevents eye fatigue and projector hotspots.",
      "Virtually immune to key scratches, abrasive erasers, and stale ink staining.",
      "Preferred across universities, IIT/medical institutes, and smart-classroom government tenders."
    ],
    sizeTips: [
      { roomOrUse: "Smart Classroom Projector", recommendedSize: "4×6 ft or 4×8 ft", bestGrade: "Deluxe Standard / Metallic Premium Ceramic" },
      { roomOrUse: "Executive Boardroom", recommendedSize: "4×6 ft", bestGrade: "Metallic Premium Ceramic" }
    ],
    faqs: [
      {
        question: "Does Ceramic Steel require special markers?",
        answer: "Standard dry-erase markers work cleanly — and even if someone accidentally uses a permanent marker, you can write over it with a dry-erase marker and wipe clean."
      }
    ],
    matchProduct: (p) => p.slug.includes("ceramic")
  },
  {
    slug: "green-chalkboard-india",
    badge: "Classroom Classic",
    title: "Matte Anti-Glare Green Chalkboards",
    seoTitle: "Green Chalkboards for Schools & Coaching India — Matte Anti-Glare Surface",
    seoDescription:
      "Dustless-ready matte green classroom chalkboards in Eco, Deluxe & Ceramic grades. Smooth chalk stroke, eye-friendly low glare & sturdy anodized frames.",
    keywords: [
      "green chalkboard india",
      "school green board price",
      "anti glare chalk board",
      "magnetic green board",
      "classroom matte green slate",
      "dustless chalk writing board"
    ],
    lead: "Still the top choice for mathematics, chemistry, and high-visibility lecture halls — engineered with non-reflective green surfaces and durable aluminium borders.",
    whySectionTitle: "Why educators still choose green chalkboards",
    checklist: [
      "Zero bright white glare from classroom windows or LED overhead strips.",
      "Consistent friction gives neat handwriting control without squeaking.",
      "Available in Non-Magnetic Matte Green, Steel Magnetic Green, and Porcelain Ceramic Green."
    ],
    sizeTips: [
      { roomOrUse: "Primary / Home Revision", recommendedSize: "2×3 ft", bestGrade: "Eco Premium Chalkboard" },
      { roomOrUse: "School Classroom", recommendedSize: "4×6 ft or 4×8 ft", bestGrade: "Deluxe Standard / Metallic Premium" }
    ],
    faqs: [
      {
        question: "Can I use liquid chalk or dustless chalk on Plusmark green boards?",
        answer: "Dustless calcium carbonate chalk gives the cleanest contrast and wipes easily with a dry duster or damp cloth. Avoid oil-based chalks."
      }
    ],
    matchProduct: (p) => p.categoryId === "chalk-boards" || p.doubleSided
  },
  {
    slug: "notice-pin-boards",
    badge: "Bulletin & Societies",
    title: "Notice Boards, Velvet Pin Boards, Cork & Lockable ADC Cabinets",
    seoTitle: "Notice Boards & Pin-Up Boards India — Velvet, Cork & Lockable Acrylic Door",
    seoDescription:
      "Velvet softboards, natural cork boards, combo marker+pin boards & key-lockable Acrylic Door Cover (ADC) notice boards for societies, schools & offices.",
    keywords: [
      "notice board india",
      "pin up softboard price",
      "lockable notice board for apartment",
      "cork bulletin board online",
      "housing society circular board",
      "velvet cloth notice board colours"
    ],
    lead: "From open colourful velvet cloth push-pin boards and warm natural cork to tamper-proof key-lockable Acrylic Door cabinets for housing society lifts and school corridors.",
    whySectionTitle: "Velvet Softboard vs Cork vs Lockable Acrylic Door",
    checklist: [
      "Open Velvet Cloth Pin Boards come in Blue, Green, Red, Maroon & Grey — ideal inside offices, classrooms, and study desks.",
      "Natural Cork self-heals neatly around repeated pin punctures.",
      "Single-Door & Double-Door Acrylic Door Cover (ADC) cabinets include chrome key locks and clear shatter-resistant acrylic fronts for lobbies and gates."
    ],
    sizeTips: [
      { roomOrUse: "Bedroom Vision / Study Cork", recommendedSize: "1.5×2 ft or 2×3 ft", bestGrade: "Cork / Combination Board" },
      { roomOrUse: "Housing Society Lift Lobby", recommendedSize: "2×3 ft or 3×4 ft", bestGrade: "Eco / Deluxe 45mm ADC Single Door" },
      { roomOrUse: "Campus Main Circulars", recommendedSize: "4×6 ft", bestGrade: "Deluxe 45mm ADC Double Door" }
    ],
    faqs: [
      {
        question: "Why do Plusmark lockable boards use Acrylic Doors instead of glass?",
        answer: "Clear acrylic resists shattering in crowded corridors, stairs, and elevators while weighing significantly less and surviving pan-India courier transit safely."
      }
    ],
    matchProduct: (p) =>
      p.categoryId === "notice-boards" ||
      p.categoryId === "acrylic-door-cover-notice-boards" ||
      p.slug.includes("combination")
  },
  {
    slug: "display-boards-exhibitions",
    badge: "Industrial & Hospitality",
    title: "SOP Folder Displays, Welcome Letter Boards & Schedule Planners",
    seoTitle: "Factory 5S Display Boards, Acrylic Pockets & Welcome Directory Boards India",
    seoDescription:
      "Shop Acrylic Folder Display Boards, Changeable Grooved & Perforated Welcome Letter Boards, Printed Dry Wipe Schedules & Office Organizers from Plusmark.",
    keywords: [
      "acrylic folder display board",
      "factory 5s sop board",
      "grooved letter welcome board",
      "hotel lobby directory board",
      "hospital duty roster schedule board",
      "perforated peg notice board"
    ],
    lead: "Purpose-built visual management systems for manufacturing shopfloors, pharma QC labs, hotels, hospitals, and corporate receptions.",
    whySectionTitle: "Pick the right display architecture",
    checklist: [
      "Swap printed A4 ISO checklists or safety sheets in seconds using Acrylic Folder Display Boards.",
      "Display daily hotel events, temple names, or floor tenant directories with reusable Letters & Figures on Grooved or Perforated velvet panels.",
      "Standardize shift plans with UV-printed Dry Wipe Schedule Boards."
    ],
    sizeTips: [
      { roomOrUse: "SOP / Kaizen Document Wall", recommendedSize: "3×4 ft or 4×6 ft", bestGrade: "Acrylic Folder Display Board" },
      { roomOrUse: "Hotel / Lobby Name Directory", recommendedSize: "2×3 ft or 3×4 ft", bestGrade: "Grooved / Perforated + Letter Kit" }
    ],
    faqs: [
      {
        question: "Can letters be reordered separately for grooved & perforated welcome boards?",
        answer: "Yes — we stock standalone Letters & Figures Kits compatible with our grooved and perforated directory boards."
      }
    ],
    matchProduct: (p) =>
      p.categoryId === "specialty-boards" ||
      p.categoryId === "display-boards" ||
      p.categoryId === "schedule-boards" ||
      p.slug.includes("key-hanger")
  },
  {
    slug: "whiteboard-easel-stands",
    badge: "Portable & Mobile",
    title: "Whiteboard Stands, Easels & 360° Revolving Displays",
    seoTitle: "Whiteboard Stands India — Telescopic Tripod, Zig-Zag & 360 Revolving Stand",
    seoDescription:
      "Powder-coated steel easel stands, telescopic stands, 3-leg/4-leg display stands & mobile caster-wheel revolving stands fitting 2x3 ft up to 4x8 ft boards.",
    keywords: [
      "whiteboard stand india",
      "tripod easel board stand",
      "telescopic whiteboard stand price",
      "revolving 360 whiteboard stand",
      "mobile rolling whiteboard stand",
      "zig zag exhibition stand"
    ],
    lead: "When drilling into rented walls or conference partitions isn't an option, mount any Plusmark board securely on tubular steel tripod, zig-zag, or wheeled revolving stands.",
    whySectionTitle: "Comparing stand styles",
    checklist: [
      "Telescopic & Three-Leg Tripod stands fold compactly for pop-up training rooms and wedding/hotel welcome displays.",
      "Four-Leg & PDS-500 Heavy Stands support larger `3×4 ft` and `4×6 ft` single boards.",
      "Revolving Stands feature swivel locks + locking caster wheels so you can flip a 2-in-1 Double-Sided Board mid-lecture or roll between rooms."
    ],
    sizeTips: [
      { roomOrUse: "Lightweight Training / Event", recommendedSize: "Fits 1.5×2 to 3×4 ft", bestGrade: "Telescopic / Three Leg Stand" },
      { roomOrUse: "Rolling Classroom / Double-Sided", recommendedSize: "Fits 2×3 up to 4×8 ft", bestGrade: "Revolving Stand (Wheeled)" }
    ],
    faqs: [
      {
        question: "Are boards sold with the stand or separately?",
        answer: "Stands and boards can be added together to your cart cleanly — check compatible board sizes listed in each stand's Size Guide."
      }
    ],
    matchProduct: (p) => p.categoryId === "board-stands"
  },
  {
    slug: "school-classroom-benches",
    badge: "Institutional Furniture",
    title: "School Dual Desks & Classroom Benches (PDS-SB Series)",
    seoTitle: "School Classroom Benches & Dual Desks India — PDS-SB Steel Frame Manufacturer",
    seoDescription:
      "Explore Plusmark PDS-SB 801 to 815 classroom dual desks & school benches crafted in Ahmedabad for primary, middle & senior schools. Custom sizes & B2B GST quotes.",
    keywords: [
      "school bench manufacturer india",
      "classroom dual desk price",
      "steel school desk bench",
      "school furniture ahmedabad gujarat",
      "college lecture hall desk bench"
    ],
    lead: "Heavy CR-pipe welded frames paired with wear-resistant pre-laminated tops across 15 institutional bench designs (PDS-SB 801 through 815) for schools and coaching centers.",
    whySectionTitle: "Ordering school benches directly from manufacturer",
    checklist: [
      "Ergonomic dual-seater and single-seater proportions tailored across kindergarten, primary, and senior wings.",
      "Epoxy powder-coated anti-rust frames with floor-protecting shoes.",
      "Zero middleman retail markups — direct B2B bulk quotation & pan-India transport arranged."
    ],
    sizeTips: [
      { roomOrUse: "Kindergarten / Primary (Class 1–4)", recommendedSize: "Compact 18–22 in seat height", bestGrade: "PDS-SB Primary Models" },
      { roomOrUse: "Secondary / Coaching Batch", recommendedSize: "Standard 2–3 seater dual desk", bestGrade: "PDS-SB 801–815 Range" }
    ],
    faqs: [
      {
        question: "What is the minimum order for PDS-SB school benches?",
        answer: "Institutional orders generally move in batch lots for economical freight. Click Enquire / Request Quote on any PDS-SB model with your required student capacity and delivery pincode."
      }
    ],
    matchProduct: (p) => p.categoryId === "school-benches"
  },
  {
    slug: "lockable-notice-board-for-society",
    badge: "Residential & Campuses",
    title: "Lockable Acrylic Door Notice Boards for Housing Societies",
    seoTitle: "Housing Society & Apartment Lockable Notice Boards India — Single & Double Door",
    seoDescription:
      "Key-lockable shatterproof Acrylic Door Cover (ADC) velvet notice cabinets for housing society lift lobbies, apartments, hospitals & schools. Pan-India delivery.",
    keywords: [
      "housing society notice board",
      "lockable notice board for apartment",
      "acrylic door notice board price",
      "glass cover notice board alternative",
      "double door circular display cabinet"
    ],
    lead: "Keep RWA circulars, maintenance schedules, and society QR codes safe from tampering and hallway dust inside 45 mm anodized lockable acrylic enclosures.",
    whySectionTitle: "Choosing Single vs Double-Door Society Cabinets",
    checklist: [
      "Use Single Door (`Eco ADC` or `Deluxe 45mm ADC`) for compact lift lobbies up to `2×3` or `3×4 ft`.",
      "Choose Double Door `Deluxe 45mm ADC` (`4×6 ft` / `4×4 ft`) for society main gates and university notice corridors.",
      "Transparent acrylic fronts offer clear visibility without heavy breakable glass hazard."
    ],
    sizeTips: [
      { roomOrUse: "Elevator Lobby (4–6 A4 Notices)", recommendedSize: "2×2 ft or 2×3 ft", bestGrade: "Eco / Deluxe 45mm Single Door" },
      { roomOrUse: "Society Clubhouse / Main Entrance", recommendedSize: "3×4 ft or 4×6 ft", bestGrade: "Deluxe 45mm ADC Double Door" }
    ],
    faqs: [
      { question: "Are keys and wall screws included with lockable ADC cabinets?", answer: "Yes — chrome cylinder locks with keys come fitted straight from the factory." }
    ],
    matchProduct: (p) => p.categoryId === "acrylic-door-cover-notice-boards" || p.slug.includes("adc-notice")
  },
  {
    slug: "2-in-1-whiteboard-chalkboard",
    badge: "Dual Surface",
    title: "2-in-1 Reversible Whiteboard & Green Chalkboard",
    seoTitle: "2-in-1 Double-Sided Whiteboard & Chalkboard Price India",
    seoDescription:
      "One rigid aluminium frame with glossy dry-erase whiteboard on front and glare-free green chalkboard on back. Ideal for kids, tutors & revolving stands.",
    keywords: [
      "2 in 1 whiteboard and chalkboard",
      "double sided writing board india",
      "both side whiteboard green board",
      "reversible classroom board price"
    ],
    lead: "Write with smooth whiteboard markers on side one, flip smoothly to classic dustless green chalkboard on side two — saving both wall space and cost.",
    whySectionTitle: "Why 2-in-1 boards fit multi-purpose setups",
    checklist: [
      "Ideal for homes with two children — younger kids practice chalk grip while older students use dry-erase markers.",
      "Mounts easily onto 360° Revolving Stands for classroom demonstrations.",
      "Anodized aluminium perimeter with ABS dual-tone protective corners."
    ],
    sizeTips: [
      { roomOrUse: "Kids Study & Home Tuition", recommendedSize: "1.5×2 ft or 2×3 ft", bestGrade: "Eco Premium Double-Sided Board" },
      { roomOrUse: "Revolving Classroom Stand", recommendedSize: "3×4 ft or 4×6 ft", bestGrade: "Eco Premium Both Side + Revolving Stand" }
    ],
    faqs: [
      { question: "Can both sides be cleaned cleanly every day?", answer: "Yes — the front side takes dry-erase markers and wipes dry, while the green rear accepts dustless chalk and damp cloth cleaning." }
    ],
    matchProduct: (p) => p.doubleSided || p.categoryId === "double-sided-boards" || p.slug.includes("revolving-stand")
  },
  {
    slug: "cork-pin-board-india",
    badge: "Natural Cork",
    title: "Natural Cork Pin-Up Notice & Vision Boards",
    seoTitle: "Natural Cork Board & Push Pin Bulletin Board Price India",
    seoDescription:
      "Shop self-healing natural cork pin-up notice boards & half-whiteboard half-cork combination boards direct from Plusmark Ahmedabad.",
    keywords: [
      "cork board india",
      "cork notice board price",
      "natural cork pin up board",
      "combo whiteboard and cork board",
      "vision board cork india"
    ],
    lead: "Warm natural cork sheets that self-heal neatly around push-pins, available standalone or paired side-by-side with a high-gloss whiteboard.",
    whySectionTitle: "Cork pin board advantages",
    checklist: [
      "Self-healing natural cork texture hides pin marks cleanly over years of frequent updates.",
      "Blend seamlessly into modern workstations, student study corners, cafés, and home vision walls."
    ],
    sizeTips: [
      { roomOrUse: "Study Desk / Kitchen Receipts", recommendedSize: "1.5×2 ft or 2×3 ft", bestGrade: "Cork Notice / Combination Board" },
      { roomOrUse: "Office Studio Moodboard", recommendedSize: "3×4 ft", bestGrade: "Cork Notice Board" }
    ],
    faqs: [
      { question: "What is a Combination Board?", answer: "Half dry-erase whiteboard + half velvet/cork pin-up panel inside a single aluminium frame." }
    ],
    matchProduct: (p) => p.slug.includes("cork") || p.slug.includes("combination")
  },
  {
    slug: "exam-clipboards-india",
    badge: "Student & Office",
    title: "Heavy-Duty Exam Pad & Office Writing Clipboards",
    seoTitle: "Exam Writing Pad Clipboards India — Clear Acrylic & Wood-Finish MDF",
    seoDescription:
      "Crystal clear acrylic clipboards, colourful exam pads & pre-laminated wood-finish MDF clipboards with heavy chrome springs for schools, hospitals & audits.",
    keywords: [
      "exam pad clipboard price india",
      "transparent acrylic clipboard",
      "mdf wooden clipboard a4 legal",
      "bulk school exam clipboards",
      "hospital ward patient chart clipboard"
    ],
    lead: "Rigid A4 & Foolscap/Legal size writing pads featuring heavy-grip wire springs across crystal clear transparent acrylic, solid colour acrylic, and pre-laminated MDF.",
    whySectionTitle: "Choosing Acrylic vs MDF Clipboards",
    checklist: [
      "Crystal Clear Acrylic fits school/college exam rules that mandate transparent writing pads.",
      "Pre-Laminated MDF offers warm wood or graphic rigid grip for factory supervisors, clinics, and field surveys."
    ],
    sizeTips: [
      { roomOrUse: "Board / Entrance Exams", recommendedSize: "A4 / Foolscap", bestGrade: "Crystal Clear / Heavy Clear Acrylic" },
      { roomOrUse: "Hospital Wards / Warehouses", recommendedSize: "Legal / Foolscap", bestGrade: "Pre-Lam MDF / Crystal Colour Acrylic" }
    ],
    faqs: [
      { question: "Are clear Plusmark clipboards allowed in competitive & board exams?", answer: "Yes — Crystal Clear and Heavy Duty Clear Acrylic clipboards have fully transparent flat bases designed specifically for exam compliance." }
    ],
    matchProduct: (p) => p.categoryId === "clipboards"
  },
  {
    slug: "factory-5s-sop-display-boards",
    badge: "Manufacturing & Pharma",
    title: "Factory 5S, Kaizen & ISO SOP Display Boards",
    seoTitle: "Factory 5S SOP Folder Display & Printed Schedule Boards India",
    seoDescription:
      "Shop transparent A4 Acrylic Folder Display Boards, UV-printed Dry Wipe Production Schedules & Magnetic KPI Boards for GIDC factories, GMP pharma & warehouses.",
    keywords: [
      "5s display board factory",
      "sop acrylic folder display board",
      "iso kaizen visual board",
      "production schedule whiteboard",
      "pharma gmp shopfloor display board"
    ],
    lead: "Standardize visual shopfloor audits cleanly — slide A4 SOPs, shift attendance, and QC charts into clear wall-mounted pockets or wipeable printed KPI grids.",
    whySectionTitle: "Shopfloor visual management standards",
    checklist: [
      "Eliminate curling adhesive tape and torn paper notices with rigid transparent A4 pockets.",
      "Pair Acrylic Folder Boards beside Magnetic Steel or Dry-Wipe Schedule planks for shift handovers."
    ],
    sizeTips: [
      { roomOrUse: "Machine Cell / Work Instruction Wall", recommendedSize: "2×3 ft or 3×4 ft", bestGrade: "Acrylic Folder Display Board" },
      { roomOrUse: "Plant KPI / Shift Production Room", recommendedSize: "4×6 ft", bestGrade: "Dry Wipe Schedule + Metallic Magnetic" }
    ],
    faqs: [
      { question: "How many A4 sheets fit on the Acrylic Folder Display Board?", answer: "Select your board size on the product page to view multi-folder pocket capacities cleanly." }
    ],
    matchProduct: (p) => p.slug.includes("acrylic-folder") || p.categoryId === "schedule-boards" || p.slug.includes("first-aid") || p.slug.includes("file-rack")
  },
  {
    slug: "hotel-welcome-directory-boards",
    badge: "Hospitality & Lobbies",
    title: "Hotel Reception, Temple & Building Grooved Directory Boards",
    seoTitle: "Welcome Letter Board, Grooved & Perforated Directory Boards India",
    seoDescription:
      "Shop changeable velvet grooved welcome boards, perforated peg letter boards & plastic A–Z / 0–9 alphabet refill sets for hotels, offices, hospitals & clubs.",
    keywords: [
      "welcome board for hotel lobby",
      "grooved directory letter board",
      "changeable letters notice board",
      "perforated peg board india",
      "building tenant name directory"
    ],
    lead: "Present crisp aligned banquet schedules, office tenant floors, OPD doctor timings, and donation lists using reusable slotted letters & figures.",
    whySectionTitle: "Grooved vs Perforated letter boards",
    checklist: [
      "Grooved Velvet channels hold horizontal letter rails quickly for banquet & conference room schedules.",
      "Perforated Velvet pegboards lock peg-backed characters neatly for hospital OPD schedules and residential directories.",
      "Spare Letters & Figures Sets keep A–Z & 0–9 characters stocked anytime."
    ],
    sizeTips: [
      { roomOrUse: "Banquet Easel / Event Welcome", recommendedSize: "2×3 ft + Tripod Stand", bestGrade: "Grooved Board + Letter Set" },
      { roomOrUse: "Office / Society Main Lobby", recommendedSize: "3×4 ft", bestGrade: "Grooved / Perforated + Optional ADC Cover" }
    ],
    faqs: [
      { question: "Do Grooved & Perforated boards accept extra letter refill packs?", answer: "Yes — Plusmark supplies standalone Plastic Letters & Figures Sets designed to fit grooved and perforated panels." }
    ],
    matchProduct: (p) => p.categoryId === "display-boards" || p.slug.includes("grooved") || p.slug.includes("perforated") || p.slug.includes("letters-and-figures")
  }
];

export function getUseCaseHub(slug: string): UseCaseHub | undefined {
  return USE_CASE_HUBS.find((h) => h.slug === slug);
}
