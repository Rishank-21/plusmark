export interface CitySupplyHub {
  slug: string;
  city: string;
  state: string;
  regionTag: string;
  dispatchWindow: string;
  gstMode: "CGST + SGST (Intra-State Gujarat)" | "IGST (Inter-State B2B / Retail)";
  pickupAvailable: boolean;
  headline: string;
  seoTitle: string;
  seoDescription: string;
  localContext: string;
  popularDemand: string[];
  faqs: { question: string; answer: string }[];
}

interface RawCitySeed {
  slug: string;
  city: string;
  state: string;
  regionTag: string;
  dispatchWindow: string;
  isGujarat?: boolean;
  pickupAvailable?: boolean;
  corridor: string;
  popularDemand: string[];
}

const CITY_SEEDS: RawCitySeed[] = [
  {
    slug: "ahmedabad",
    city: "Ahmedabad",
    state: "Gujarat",
    regionTag: "Home Manufacturing Plant — Narolgam",
    dispatchWindow: "Same-day / Next-day local dispatch & factory pickup",
    isGujarat: true,
    pickupAvailable: true,
    corridor: "Manufactured right here in Shahwadi Gam, Narolgam (382405), serving SG Highway offices, Navrangpura/Bopal coaching hubs, Naroda/GIDC factories & schools across Ahmedabad.",
    popularDemand: ["4×6 & 4×8 Ceramic / Metallic Whiteboards", "Lockable Society ADC Notice Boards", "GIDC 5S Acrylic Folder Display Boards", "School Dual Benches PDS-SB"]
  },
  {
    slug: "gandhinagar",
    city: "Gandhinagar",
    state: "Gujarat",
    regionTag: "Gujarat Capital & University Corridor",
    dispatchWindow: "1–2 business days via direct Ahmedabad route",
    isGujarat: true,
    corridor: "Supporting GIFT City corporate towers, Infocity IT offices, PDPU/IIT/NID campuses, and Sector residential apartments.",
    popularDemand: ["Magnetic Conference Whiteboards", "Smart-Class Ceramic Projection Boards", "Double-Door Society Notice Cabinets"]
  },
  {
    slug: "vadodara",
    city: "Vadodara",
    state: "Gujarat",
    regionTag: "Central Gujarat Education & Industrial Hub",
    dispatchWindow: "1–2 business days road courier from Ahmedabad",
    isGujarat: true,
    corridor: "Trusted across Alkapuri/Fatehgunj coaching institutes, Makarpura/Savli GIDC plants, and MSU-zone student accommodations.",
    popularDemand: ["4×6 & 4×8 Green Chalkboards", "Metallic Premium Magnetic Boards", "Factory SOP Acrylic Pocket Displays"]
  },
  {
    slug: "surat",
    city: "Surat",
    state: "Gujarat",
    regionTag: "South Gujarat Textile, Diamond & Coaching Hub",
    dispatchWindow: "1–3 business days pan-Surat dispatch",
    isGujarat: true,
    corridor: "Delivering to Vesu/Adajan coaching centers, Ring Road textile offices, Sachin/Hazira industrial estates, and CBSE/GSEB schools.",
    popularDemand: ["Deluxe 45mm ADC Notice Boards", "3×4 & 4×6 Dry-Erase Marker Boards", "Custom Printed Schedule Planks"]
  },
  {
    slug: "rajkot",
    city: "Rajkot",
    state: "Gujarat",
    regionTag: "Saurashtra Engineering & School Hub",
    dispatchWindow: "1–3 business days Saurashtra express",
    isGujarat: true,
    corridor: "Serving Shapar-Veraval/Metoda GIDC units, Kalawad Road coaching centers, and boarding schools across Saurashtra.",
    popularDemand: ["School Classroom Chalk & Ceramic Boards", "Heavy 4-Leg & Revolving Stands", "PDS-SB Institutional Classroom Benches"]
  },
  {
    slug: "bhavnagar",
    city: "Bhavnagar",
    state: "Gujarat",
    regionTag: "Saurashtra Coastal Commercial Belt",
    dispatchWindow: "2–3 business days from Ahmedabad plant",
    isGujarat: true,
    corridor: "Direct highway parcel dispatch for schools, ship-recycling engineering offices, and residential tuition institutes.",
    popularDemand: ["2×3 & 3×4 Eco Premium Whiteboards", "Green Matte Chalkboards", "Velvet Pin-Up Notice Boards"]
  },
  {
    slug: "jamnagar",
    city: "Jamnagar",
    state: "Gujarat",
    regionTag: "West Gujarat Refinery & Brass City",
    dispatchWindow: "2–3 business days from Ahmedabad works",
    isGujarat: true,
    corridor: "Supplying industrial township schools, engineering offices, and coaching centers with GST tax-invoice delivery.",
    popularDemand: ["Magnetic Whiteboards", "Lockable Circular Notice Boards", "Dry-Wipe Shift Roster Boards"]
  },
  {
    slug: "anand",
    city: "Anand & Vidyanagar",
    state: "Gujarat",
    regionTag: "Charotar Education Township",
    dispatchWindow: "1–2 business days direct highway link",
    isGujarat: true,
    corridor: "Just 80 km down NH-48 from our Narolgam factory, supplying Vallabh Vidyanagar hostels, colleges, and dairy/agri institutes.",
    popularDemand: ["Hostel Study 2×3 Boards", "College 4×8 Lecture Hall Boards", "Cork & Velvet Notice Boards"]
  },
  {
    slug: "bharuch",
    city: "Bharuch & Ankleshwar",
    state: "Gujarat",
    regionTag: "Dahej–Ankleshwar Chemical & Pharma Belt",
    dispatchWindow: "2–3 business days",
    isGujarat: true,
    corridor: "Serving Ankleshwar/Panoli/Dahej chemical & pharma factories, safety rooms, and company townships.",
    popularDemand: ["ISO / 5S Acrylic Folder Boards", "Safety Scoreboard Magnetic Planners", "Classroom Green Chalkboards"]
  },
  {
    slug: "mehsana",
    city: "Mehsana & North Gujarat",
    state: "Gujarat",
    regionTag: "North Gujarat Dairy, Auto & Campus Corridor",
    dispatchWindow: "1–2 business days",
    isGujarat: true,
    corridor: "Fast corridor dispatch for Mehsana, Patan, Palanpur, and Visnagar colleges, coaching institutes, and industrial estates.",
    popularDemand: ["4×6 Classroom Whiteboards", "School Dual Benches", "Kids 2-in-1 Double-Sided Boards"]
  },
  {
    slug: "vapi",
    city: "Vapi & Valsad",
    state: "Gujarat",
    regionTag: "South Gujarat GIDC Packaging & Paper Belt",
    dispatchWindow: "2–3 business days",
    isGujarat: true,
    corridor: "Covering Vapi GIDC factories, Daman/Silvassa corporate offices, and English-medium schools.",
    popularDemand: ["Production Schedule Printed Boards", "Metallic Premium Magnetic Boards", "ADC Lockable Notice Boards"]
  },
  {
    slug: "mumbai",
    city: "Mumbai",
    state: "Maharashtra",
    regionTag: "Western India Corporate & Education Metro",
    dispatchWindow: "2–4 business days edge-protected courier",
    corridor: "Shipping daily down the Western corridor to Andheri, Lower Parel, BKC offices, coaching academies, and suburban housing societies.",
    popularDemand: ["Society Lockable Acrylic Notice Boards", "Compact 2×3 & 3×4 Magnetic Boards", "Corporate Conference Ceramic Boards"]
  },
  {
    slug: "pune",
    city: "Pune",
    state: "Maharashtra",
    regionTag: "IT Parks, EdTech & Automobile Hub",
    dispatchWindow: "2–4 business days",
    corridor: "Trusted by Hinjewadi/Kharadi IT teams, Kothrud coaching institutes, Pimpri-Chinchwad factories, and student hostels.",
    popularDemand: ["Agile Sprint Magnetic Whiteboards", "Chakan/PCMC SOP Folder Boards", "2×3 Student Study Boards"]
  },
  {
    slug: "thane",
    city: "Thane & Navi Mumbai",
    state: "Maharashtra",
    regionTag: "MMR Residential & Logistics Hub",
    dispatchWindow: "2–4 business days",
    corridor: "Delivering to Vashi/Belapur offices, cooperative housing complexes, and IIT/medical coaching centers across MMR.",
    popularDemand: ["Housing Society ADC Double-Door Boards", "3×4 Coaching Whiteboards", "Three-Leg & Telescopic Easels"]
  },
  {
    slug: "nashik",
    city: "Nashik",
    state: "Maharashtra",
    regionTag: "North Maharashtra Auto & Grape Belt",
    dispatchWindow: "3–5 business days",
    corridor: "Serving Satpur/Ambad MIDC factories, schools, and competitive exam hostels with direct factory pricing.",
    popularDemand: ["Factory KPI Magnetic Boards", "Classroom Green Chalkboards", "2×3 Home Study Boards"]
  },
  {
    slug: "nagpur",
    city: "Nagpur",
    state: "Maharashtra",
    regionTag: "Central India MIHAN Logistics Hub",
    dispatchWindow: "3–5 business days",
    corridor: "Shipping central-India orders for Dharampeth coaching batches, MIHAN offices, and schools.",
    popularDemand: ["4×6 & 4×8 Coaching Whiteboards", "Porcelain Ceramic Boards", "Exam Clipboards"]
  },
  {
    slug: "delhi-ncr",
    city: "Delhi NCR",
    state: "Delhi",
    regionTag: "National Capital, Education & Corporate Center",
    dispatchWindow: "3–5 business days insured surface delivery",
    corridor: "Serving Mukherjee Nagar/Rajendra Place coaching centers, Connaught Place/Okhla offices, schools, and studio creators.",
    popularDemand: ["Low-Glare Ceramic Teaching Boards", "4×8 Classroom Whiteboards", "Revolving Stand Combo Boards"]
  },
  {
    slug: "gurugram",
    city: "Gurugram",
    state: "Haryana",
    regionTag: "Cyber City Corporate & Industrial Corridor",
    dispatchWindow: "3–5 business days",
    corridor: "Direct GST-billed dispatch for Cyber Hub offices, Udyog Vihar startups, Manesar automotive plants, and condominiums.",
    popularDemand: ["Sleek Metallic Premium Magnetic Boards", "Condo Lobby ADC Notice Boards", "Telescopic Conference Easels"]
  },
  {
    slug: "noida",
    city: "Noida & Greater Noida",
    state: "Uttar Pradesh",
    regionTag: "NCR IT, EdTech & University Hub",
    dispatchWindow: "3–5 business days",
    corridor: "Built for Knowledge Park university campuses, Sector-62 EdTech studios, high-rise societies, and WFH apartments.",
    popularDemand: ["Studio Camera Ceramic Boards", "2×3 Work-From-Home Magnetic Boards", "Double-Door Society Notice Cabinets"]
  },
  {
    slug: "jaipur",
    city: "Jaipur",
    state: "Rajasthan",
    regionTag: "Rajasthan Capital & Coaching Hub",
    dispatchWindow: "2–4 business days along NH-48",
    corridor: "Serving Tonk Road/Gopalpura coaching institutes, Sitapura/RIICO factories, and schools with fast overnight highway transit.",
    popularDemand: ["Matte Green Classroom Chalkboards", "4×8 Ceramic Steel Boards", "Bulk School Benches"]
  },
  {
    slug: "udaipur",
    city: "Udaipur",
    state: "Rajasthan",
    regionTag: "Southern Rajasthan Hospitality & Mining Hub",
    dispatchWindow: "1–3 business days (3–4 hrs from Ahmedabad)",
    corridor: "Close highway neighbor to Ahmedabad serving resorts, granite/industrial offices, coaching institutes, and CBSE schools.",
    popularDemand: ["Grooved Hotel Welcome Letter Boards", "Deluxe Standard Whiteboards", "Cork & Velvet Notice Boards"]
  },
  {
    slug: "indore",
    city: "Indore",
    state: "Madhya Pradesh",
    regionTag: "Central India EdTech, Coaching & Pithampur Hub",
    dispatchWindow: "2–4 business days",
    corridor: "Delivering to Bhawarkua/Vijay Nagar coaching centers, Pithampur industrial units, and residential schools.",
    popularDemand: ["4×6 & 4×8 Studio Ceramic Boards", "Anti-Glare Green Chalkboards", "Factory SOP Pocket Displays"]
  },
  {
    slug: "bhopal",
    city: "Bhopal",
    state: "Madhya Pradesh",
    regionTag: "MP Institutional & Education Hub",
    dispatchWindow: "3–5 business days",
    corridor: "Serving MP Nagar coaching hubs, colleges, government institutions, and residential neighborhoods.",
    popularDemand: ["Deluxe 45mm ADC Notice Boards", "School Classroom Whiteboards", "Dry Wipe Timetable Planners"]
  },
  {
    slug: "bengaluru",
    city: "Bengaluru",
    state: "Karnataka",
    regionTag: "India Startup, SaaS & Aerospace Corridor",
    dispatchWindow: "4–6 business days edge-armoured transit",
    corridor: "Supplying Koramangala/Indiranagar startups, Electronic City R&D labs, Whitefield tech parks, and apartments across Bengaluru.",
    popularDemand: ["Metallic Premium Magnetic Sprint Boards", "Custom Printed Kanban Planners", "Apartment Society Notice Cabinets"]
  },
  {
    slug: "hyderabad",
    city: "Hyderabad",
    state: "Telangana",
    regionTag: "HITEC City IT, Pharma & Coaching Hub",
    dispatchWindow: "3–5 business days",
    corridor: "Serving Ameerpet/Dilsukhnagar coaching academies, HITEC City tech offices, Genome Valley pharma plants, and schools.",
    popularDemand: ["4×8 Classroom Ceramic Boards", "Pharma QC Acrylic Folder Displays", "Revolving Double-Sided Stands"]
  },
  {
    slug: "chennai",
    city: "Chennai",
    state: "Tamil Nadu",
    regionTag: "South India Industrial, Auto & Academic Metro",
    dispatchWindow: "4–6 business days",
    corridor: "Delivering to OMR tech parks, Anna Nagar coaching centers, Sriperumbudur plants, and engineering institutions.",
    popularDemand: ["Heavy Industrial Magnetic Boards", "Low-Glare E3 Ceramic Projection Boards", "Four-Line & Kids Study Boards"]
  },
  {
    slug: "kochi",
    city: "Kochi",
    state: "Kerala",
    regionTag: "Kerala Commercial & Tuition Belt",
    dispatchWindow: "4–7 business days",
    corridor: "Serving Infopark teams, Pala/Kochi entrance academies, schools, and marine/commercial offices.",
    popularDemand: ["Moisture-Shielded ADC Notice Boards", "Green & Ceramic Chalkboards", "2×3 & 3×4 Magnetic Whiteboards"]
  },
  {
    slug: "kolkata",
    city: "Kolkata",
    state: "West Bengal",
    regionTag: "Eastern India Academic & Commercial Hub",
    dispatchWindow: "4–6 business days",
    corridor: "Delivering to Salt Lake Sector V offices, College Street/Sealdah tuition academies, schools, and Howrah enterprises.",
    popularDemand: ["Deluxe Whiteboards & Chalkboards", "Housing Complex Acrylic Notice Boards", "Cork & Combination Desk Boards"]
  },
  {
    slug: "lucknow",
    city: "Lucknow",
    state: "Uttar Pradesh",
    regionTag: "UP Capital & Civil-Services Coaching Hub",
    dispatchWindow: "4–6 business days",
    corridor: "Trusted by Hazratganj/Aliganj UPSC & NEET coaching institutes, Gomti Nagar offices, and residential schools.",
    popularDemand: ["4×6 & 4×8 Lecture Room Whiteboards", "2×3 Student Study Whiteboards", "Acrylic Door Circular Notice Boards"]
  },
  {
    slug: "chandigarh",
    city: "Chandigarh & Mohali",
    state: "Chandigarh",
    regionTag: "Tri-City Coaching, IT & Govt Institutions",
    dispatchWindow: "4–6 business days",
    corridor: "Serving Sector 34 coaching academies, Mohali IT Park startups, Panchkula schools, and university departments.",
    popularDemand: ["Ceramic Projection Whiteboards", "Magnetic Sprint & Roster Planks", "Telescopic & Revolving Stands"]
  },
  {
    slug: "patna",
    city: "Patna",
    state: "Bihar",
    regionTag: "Eastern Coaching & Exam Prep Center",
    dispatchWindow: "4–7 business days",
    corridor: "Built for Boring Road/Kankarbagh coaching centers, engineering/medical batches, and student hostels across Bihar.",
    popularDemand: ["4×8 Classroom Whiteboards & Green Boards", "2×3 Affordable Eco Premium Boards", "Bulk Exam Clipboards"]
  }
];

export const CITY_SUPPLY_HUBS: CitySupplyHub[] = CITY_SEEDS.map((s) => {
  const gstMode: CitySupplyHub["gstMode"] = s.isGujarat
    ? "CGST + SGST (Intra-State Gujarat)"
    : "IGST (Inter-State B2B / Retail)";
  return {
    slug: s.slug,
    city: s.city,
    state: s.state,
    regionTag: s.regionTag,
    dispatchWindow: s.dispatchWindow,
    gstMode,
    pickupAvailable: Boolean(s.pickupAvailable),
    headline: `Writing, Magnetic, Chalk & Notice Boards in ${s.city}`,
    seoTitle: `Whiteboard & Notice Board Manufacturer Supplying ${s.city} | Plusmark`,
    seoDescription: `Order factory-direct whiteboards, magnetic & ceramic boards, green chalkboards, notice boards & school benches delivered to ${s.city}, ${s.state} with GST tax invoice (${s.dispatchWindow}).`,
    localContext: s.corridor,
    popularDemand: s.popularDemand,
    faqs: [
      {
        question: `How long does Plusmark take to deliver a whiteboard to ${s.city}?`,
        answer: `${s.dispatchWindow}. All boards ship directly from our Ahmedabad facility with reinforced edge & corner protection and live AWB tracking.`
      },
      {
        question: `Will my business or school in ${s.city} get a GST tax invoice?`,
        answer: `Yes — every retail and B2B order includes a GST tax invoice (${gstMode}, HSN 96100000 for boards) where businesses can claim full ITC input credit by entering GSTIN at checkout.`
      },
      {
        question: `Which sizes are safe to courier to ${s.city}, ${s.state}?`,
        answer: `Compact 1×1.5 ft, 1.5×2 ft, 2×3 ft, 3×4 ft, and heavy 4×6 ft / 4×8 ft sizes ship regularly with full transit-damage replacement cover.`
      }
    ]
  };
});

export function getCitySupplyHub(slug: string): CitySupplyHub | undefined {
  return CITY_SUPPLY_HUBS.find((c) => c.slug === slug);
}
