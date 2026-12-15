export type IndiaZone =
  | "Gujarat"
  | "Maharashtra & Goa"
  | "Delhi NCR & North India"
  | "Rajasthan, MP & Chhattisgarh"
  | "UP, Bihar & Jharkhand"
  | "South India"
  | "East & North-East India";

export const INDIA_ZONES: IndiaZone[] = [
  "Gujarat",
  "Maharashtra & Goa",
  "Delhi NCR & North India",
  "Rajasthan, MP & Chhattisgarh",
  "UP, Bihar & Jharkhand",
  "South India",
  "East & North-East India"
];

export interface CitySupplyHub {
  slug: string;
  city: string;
  state: string;
  zone: IndiaZone;
  pincodeHint: string;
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
  zone: IndiaZone;
  pincodeHint: string;
  regionTag: string;
  dispatchWindow: string;
  isGujarat?: boolean;
  pickupAvailable?: boolean;
  corridor: string;
  popularDemand: string[];
}

const CITY_SEEDS: RawCitySeed[] = [
  // ── Gujarat (15 cities) ─────────────────────────────────────────────────────
  {
    slug: "ahmedabad",
    city: "Ahmedabad",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3800xx / 3824xx",
    regionTag: "Home Manufacturing Plant — Narolgam",
    dispatchWindow: "Same-day / Next-day local dispatch & factory pickup",
    isGujarat: true,
    pickupAvailable: true,
    corridor:
      "Manufactured right here in Shahwadi Gam, Narolgam (382405), serving SG Highway offices, Navrangpura/Bopal coaching hubs, Naroda/GIDC factories & schools across Ahmedabad.",
    popularDemand: [
      "4×6 & 4×8 Ceramic / Metallic Whiteboards",
      "Lockable Society ADC Notice Boards",
      "GIDC 5S Acrylic Folder Display Boards",
      "School Dual Benches PDS-SB"
    ]
  },
  {
    slug: "gandhinagar",
    city: "Gandhinagar",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3820xx",
    regionTag: "Gujarat Capital & University Corridor",
    dispatchWindow: "1–2 business days via direct Ahmedabad route",
    isGujarat: true,
    corridor:
      "Supporting GIFT City corporate towers, Infocity IT offices, PDPU/IIT/NID campuses, and Sector residential apartments.",
    popularDemand: ["Magnetic Conference Whiteboards", "Smart-Class Ceramic Projection Boards", "Double-Door Society Notice Cabinets"]
  },
  {
    slug: "vadodara",
    city: "Vadodara",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3900xx / 391xxx",
    regionTag: "Central Gujarat Education & Industrial Hub",
    dispatchWindow: "1–2 business days road courier from Ahmedabad",
    isGujarat: true,
    corridor:
      "Trusted across Alkapuri/Fatehgunj coaching institutes, Makarpura/Savli GIDC plants, and MSU-zone student accommodations.",
    popularDemand: ["4×6 & 4×8 Green Chalkboards", "Metallic Premium Magnetic Boards", "Factory SOP Acrylic Pocket Displays"]
  },
  {
    slug: "surat",
    city: "Surat",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3950xx / 394xxx",
    regionTag: "South Gujarat Textile, Diamond & Coaching Hub",
    dispatchWindow: "1–3 business days pan-Surat dispatch",
    isGujarat: true,
    corridor:
      "Delivering to Vesu/Adajan coaching centers, Ring Road textile offices, Sachin/Hazira industrial estates, and CBSE/GSEB schools.",
    popularDemand: ["Deluxe 45mm ADC Notice Boards", "3×4 & 4×6 Dry-Erase Marker Boards", "Custom Printed Schedule Planks"]
  },
  {
    slug: "rajkot",
    city: "Rajkot",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3600xx",
    regionTag: "Saurashtra Engineering & School Hub",
    dispatchWindow: "1–3 business days Saurashtra express",
    isGujarat: true,
    corridor:
      "Serving Shapar-Veraval/Metoda GIDC units, Kalawad Road coaching centers, and boarding schools across Saurashtra.",
    popularDemand: ["School Classroom Chalk & Ceramic Boards", "Heavy 4-Leg & Revolving Stands", "PDS-SB Institutional Classroom Benches"]
  },
  {
    slug: "bhavnagar",
    city: "Bhavnagar",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3640xx",
    regionTag: "Saurashtra Coastal Commercial Belt",
    dispatchWindow: "2–3 business days from Ahmedabad plant",
    isGujarat: true,
    corridor:
      "Direct highway parcel dispatch for schools, engineering offices, and residential tuition institutes across Bhavnagar district.",
    popularDemand: ["2×3 & 3×4 Eco Premium Whiteboards", "Green Matte Chalkboards", "Velvet Pin-Up Notice Boards"]
  },
  {
    slug: "jamnagar",
    city: "Jamnagar",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3610xx",
    regionTag: "West Gujarat Refinery & Brass City",
    dispatchWindow: "2–3 business days from Ahmedabad works",
    isGujarat: true,
    corridor:
      "Supplying industrial township schools, brass GIDC engineering offices, and coaching centers with CGST+SGST invoice delivery.",
    popularDemand: ["Magnetic Whiteboards", "Lockable Circular Notice Boards", "Dry-Wipe Shift Roster Boards"]
  },
  {
    slug: "anand",
    city: "Anand & Vidyanagar",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3880xx / 3881xx",
    regionTag: "Charotar Education Township",
    dispatchWindow: "1–2 business days direct highway link",
    isGujarat: true,
    corridor:
      "Just 80 km down NH-48 from our Narolgam factory, supplying Vallabh Vidyanagar hostels, colleges, and dairy/agri institutes.",
    popularDemand: ["Hostel Study 2×3 Boards", "College 4×8 Lecture Hall Boards", "Cork & Velvet Notice Boards"]
  },
  {
    slug: "bharuch",
    city: "Bharuch & Ankleshwar",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3920xx / 3930xx",
    regionTag: "Dahej–Ankleshwar Chemical & Pharma Belt",
    dispatchWindow: "2–3 business days",
    isGujarat: true,
    corridor:
      "Serving Ankleshwar/Panoli/Dahej chemical & pharma factories, safety rooms, and company townships.",
    popularDemand: ["ISO / 5S Acrylic Folder Boards", "Safety Scoreboard Magnetic Planners", "Classroom Green Chalkboards"]
  },
  {
    slug: "mehsana",
    city: "Mehsana & North Gujarat",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3840xx / 385xxx",
    regionTag: "North Gujarat Dairy, Auto & Campus Corridor",
    dispatchWindow: "1–2 business days",
    isGujarat: true,
    corridor:
      "Fast corridor dispatch for Mehsana, Patan, Palanpur, and Visnagar colleges, coaching institutes, and industrial estates.",
    popularDemand: ["4×6 Classroom Whiteboards", "School Dual Benches", "Kids 2-in-1 Double-Sided Boards"]
  },
  {
    slug: "vapi",
    city: "Vapi & Valsad",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3961xx / 3960xx",
    regionTag: "South Gujarat GIDC Packaging & Paper Belt",
    dispatchWindow: "2–3 business days",
    isGujarat: true,
    corridor:
      "Covering Vapi GIDC factories, Daman/Silvassa corporate offices, and English-medium schools.",
    popularDemand: ["Production Schedule Printed Boards", "Metallic Premium Magnetic Boards", "ADC Lockable Notice Boards"]
  },
  {
    slug: "junagadh",
    city: "Junagadh",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3620xx",
    regionTag: "Sorath Education & Agri University Belt",
    dispatchWindow: "2–3 business days from Ahmedabad",
    isGujarat: true,
    corridor:
      "Direct Saurashtra parcel service to Junagadh coaching centers, agricultural university departments, and residential schools.",
    popularDemand: ["4×6 Whiteboards", "Matte Green Classroom Chalkboards", "2×3 Student Study Boards"]
  },
  {
    slug: "morbi",
    city: "Morbi",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3636xx",
    regionTag: "India Ceramic & Clock Manufacturing Capital",
    dispatchWindow: "1–3 business days via Sanand–Morbi highway",
    isGujarat: true,
    corridor:
      "Supplying Morbi tile showrooms, export factory dispatch offices, quality labs, and regional schools with CGST+SGST billing.",
    popularDemand: ["Production & Quality Control Schedule Boards", "5S Acrylic Pocket Displays", "Magnetic Showroom Planners"]
  },
  {
    slug: "navsari",
    city: "Navsari",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3964xx",
    regionTag: "South Gujarat Coastal Academic Hub",
    dispatchWindow: "2–3 business days",
    isGujarat: true,
    corridor:
      "Covering Navsari schools, agricultural university campuses, and cooperative societies along NH-48.",
    popularDemand: ["Velvet Notice Boards", "School Dual Desk Benches", "Eco Premium Whiteboards"]
  },
  {
    slug: "gandhidham",
    city: "Gandhidham & Kutch",
    state: "Gujarat",
    zone: "Gujarat",
    pincodeHint: "3702xx / 3700xx",
    regionTag: "Kandla–Mundra Port Logistics & Industry Hub",
    dispatchWindow: "2–3 business days Kutch highway transit",
    isGujarat: true,
    corridor:
      "Serving port logistics offices in Gandhidham/Bhuj, Mundra SEZ industrial plants, and township schools across Kutch.",
    popularDemand: ["Shipping Dispatch Magnetic Boards", "4×8 Classroom Whiteboards", "Lockable Society ADC Cabinets"]
  },

  // ── Maharashtra & Goa (10 cities) ───────────────────────────────────────────
  {
    slug: "mumbai",
    city: "Mumbai",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4000xx",
    regionTag: "Western India Corporate & Education Metro",
    dispatchWindow: "2–4 business days edge-protected courier",
    corridor:
      "Shipping daily down the Western corridor to Andheri, Lower Parel, BKC offices, coaching academies, and suburban housing societies.",
    popularDemand: ["Society Lockable Acrylic Notice Boards", "Compact 2×3 & 3×4 Magnetic Boards", "Corporate Conference Ceramic Boards"]
  },
  {
    slug: "pune",
    city: "Pune",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4110xx / 412xxx",
    regionTag: "IT Parks, EdTech & Automobile Hub",
    dispatchWindow: "2–4 business days",
    corridor:
      "Trusted by Hinjewadi/Kharadi IT teams, Kothrud coaching institutes, Pimpri-Chinchwad factories, and student hostels.",
    popularDemand: ["Agile Sprint Magnetic Whiteboards", "Chakan/PCMC SOP Folder Boards", "2×3 Student Study Boards"]
  },
  {
    slug: "thane",
    city: "Thane & Navi Mumbai",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4006xx / 4007xx",
    regionTag: "MMR Residential & Logistics Hub",
    dispatchWindow: "2–4 business days",
    corridor:
      "Delivering to Vashi/Belapur offices, cooperative housing complexes, and IIT/medical coaching centers across MMR.",
    popularDemand: ["Housing Society ADC Double-Door Boards", "3×4 Coaching Whiteboards", "Three-Leg & Telescopic Easels"]
  },
  {
    slug: "nashik",
    city: "Nashik",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4220xx",
    regionTag: "North Maharashtra Auto & Industrial Belt",
    dispatchWindow: "3–5 business days",
    corridor:
      "Serving Satpur/Ambad MIDC factories, schools, and competitive exam hostels with direct factory pricing.",
    popularDemand: ["Factory KPI Magnetic Boards", "Classroom Green Chalkboards", "2×3 Home Study Boards"]
  },
  {
    slug: "nagpur",
    city: "Nagpur",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4400xx",
    regionTag: "Central India MIHAN Logistics Hub",
    dispatchWindow: "3–5 business days",
    corridor:
      "Shipping central-India orders for Dharampeth coaching batches, MIHAN offices, and schools.",
    popularDemand: ["4×6 & 4×8 Coaching Whiteboards", "Porcelain Ceramic Boards", "Exam Clipboards"]
  },
  {
    slug: "aurangabad",
    city: "Chhatrapati Sambhajinagar",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4310xx",
    regionTag: "Marathwada Auto & Engineering Belt",
    dispatchWindow: "3–5 business days",
    corridor:
      "Supplying Waluj/Chikalthana MIDC auto component factories, colleges, and regional coaching academies.",
    popularDemand: ["5S Acrylic Pocket Display Boards", "School Dual Benches", "4×6 Green Chalkboards"]
  },
  {
    slug: "kolhapur",
    city: "Kolhapur",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4160xx / 4161xx",
    regionTag: "Western Maharashtra Foundry & Sugar Belt",
    dispatchWindow: "3–5 business days",
    corridor:
      "Serving Shiroli/Gokul Shirgaon industrial estates, university hostels, and CBSE schools across South Maharashtra.",
    popularDemand: ["Industrial Schedule Whiteboards", "Heavy-Duty School Benches", "Notice Pin Boards"]
  },
  {
    slug: "solapur",
    city: "Solapur",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4130xx",
    regionTag: "South Maharashtra Textile & Education Center",
    dispatchWindow: "3–5 business days",
    corridor:
      "Direct IGST wholesale and retail delivery for Solapur engineering colleges, coaching classes, and textile units.",
    popularDemand: ["Eco Premium Whiteboards", "Green Matte Chalkboards", "Bulk Exam Clipboards"]
  },
  {
    slug: "amravati",
    city: "Amravati",
    state: "Maharashtra",
    zone: "Maharashtra & Goa",
    pincodeHint: "4446xx",
    regionTag: "Vidarbha Coaching & University City",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Amravati coaching academies, Sant Gadge Baba university-zone institutions, and residential schools.",
    popularDemand: ["4×6 Coaching Whiteboards", "Revolving White + Green Combo Boards", "Velvet Notice Boards"]
  },
  {
    slug: "goa",
    city: "Panaji & Goa",
    state: "Goa",
    zone: "Maharashtra & Goa",
    pincodeHint: "4030xx / 403xxx",
    regionTag: "Konkan Hospitality, Pharma & Campus Belt",
    dispatchWindow: "3–5 business days",
    corridor:
      "Shipping corrosion-resistant anodized boards to Verna pharma plants, coastal hotels, and schools across North & South Goa.",
    popularDemand: ["Grooved Hotel Welcome Letter Boards", "Cleanroom Ceramic Whiteboards", "Lockable Society ADC Notice Boards"]
  },

  // ── Delhi NCR, Haryana, Punjab, HP, Uttarakhand & J&K (12 cities) ───────────
  {
    slug: "delhi-ncr",
    city: "Delhi NCR",
    state: "Delhi",
    zone: "Delhi NCR & North India",
    pincodeHint: "1100xx",
    regionTag: "National Capital, Education & Corporate Center",
    dispatchWindow: "3–5 business days insured surface delivery",
    corridor:
      "Serving Mukherjee Nagar/Rajendra Place coaching centers, Connaught Place/Okhla offices, schools, and studio creators.",
    popularDemand: ["Low-Glare Ceramic Teaching Boards", "4×8 Classroom Whiteboards", "Revolving Stand Combo Boards"]
  },
  {
    slug: "gurugram",
    city: "Gurugram",
    state: "Haryana",
    zone: "Delhi NCR & North India",
    pincodeHint: "1220xx",
    regionTag: "Cyber City Corporate & Industrial Corridor",
    dispatchWindow: "3–5 business days",
    corridor:
      "Direct GST-billed dispatch for Cyber Hub offices, Udyog Vihar startups, Manesar automotive plants, and condominiums.",
    popularDemand: ["Sleek Metallic Premium Magnetic Boards", "Condo Lobby ADC Notice Boards", "Telescopic Conference Easels"]
  },
  {
    slug: "noida",
    city: "Noida & Greater Noida",
    state: "Uttar Pradesh",
    zone: "Delhi NCR & North India",
    pincodeHint: "2013xx",
    regionTag: "NCR IT, EdTech & University Hub",
    dispatchWindow: "3–5 business days",
    corridor:
      "Built for Knowledge Park university campuses, Sector-62 EdTech studios, high-rise societies, and WFH apartments.",
    popularDemand: ["Studio Camera Ceramic Boards", "2×3 Work-From-Home Magnetic Boards", "Double-Door Society Notice Cabinets"]
  },
  {
    slug: "faridabad",
    city: "Faridabad",
    state: "Haryana",
    zone: "Delhi NCR & North India",
    pincodeHint: "1210xx",
    regionTag: "NCR Manufacturing & Industrial Hub",
    dispatchWindow: "3–5 business days",
    corridor:
      "Supplying DLF Industrial Area plants, engineering colleges, and Greater Faridabad residential societies.",
    popularDemand: ["5S Acrylic Display Boards", "Factory KPI Schedule Planners", "School Classroom Dual Benches"]
  },
  {
    slug: "ghaziabad",
    city: "Ghaziabad",
    state: "Uttar Pradesh",
    zone: "Delhi NCR & North India",
    pincodeHint: "2010xx",
    regionTag: "Indirapuram Residential & Sahibabad Industry Belt",
    dispatchWindow: "3–5 business days",
    corridor:
      "Serving Sahibabad factories, Indirapuram/Vaishali housing societies, and coaching institutes.",
    popularDemand: ["Lockable ADC Society Notice Boards", "Metallic Premium Magnetic Boards", "4×6 Coaching Boards"]
  },
  {
    slug: "chandigarh",
    city: "Chandigarh & Mohali",
    state: "Chandigarh",
    zone: "Delhi NCR & North India",
    pincodeHint: "1600xx / 1403xx",
    regionTag: "Tri-City Coaching, IT & Govt Institutions",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving Sector 34 coaching academies, Mohali IT Park startups, Panchkula schools, and university departments.",
    popularDemand: ["Ceramic Projection Whiteboards", "Magnetic Sprint & Roster Planks", "Telescopic & Revolving Stands"]
  },
  {
    slug: "ludhiana",
    city: "Ludhiana",
    state: "Punjab",
    zone: "Delhi NCR & North India",
    pincodeHint: "1410xx",
    regionTag: "Punjab Knitwear, Cycle & Engineering Belt",
    dispatchWindow: "4–6 business days",
    corridor:
      "Supplying Focal Point factory production walls, PAU-zone hostels, and coaching institutes across Ludhiana.",
    popularDemand: ["Production Shift Schedule Whiteboards", "2×3 Student Boards", "Heavy Classroom Benches"]
  },
  {
    slug: "amritsar",
    city: "Amritsar",
    state: "Punjab",
    zone: "Delhi NCR & North India",
    pincodeHint: "1430xx",
    regionTag: "North Punjab Education & Hospitality Center",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Amritsar schools, GNDU-area academies, hotels, and commercial establishments.",
    popularDemand: ["Grooved Reception Directory Boards", "Green Matte Chalkboards", "3×4 Magnetic Whiteboards"]
  },
  {
    slug: "jalandhar",
    city: "Jalandhar",
    state: "Punjab",
    zone: "Delhi NCR & North India",
    pincodeHint: "1440xx",
    regionTag: "Doaba Sports Industry & Coaching Belt",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving Jalandhar Model Town tuition centers, engineering campuses, and manufacturing offices.",
    popularDemand: ["Deluxe Standard Whiteboards", "Four-Leg Portable Easel Stands", "Velvet Pin-Up Boards"]
  },
  {
    slug: "dehradun",
    city: "Dehradun",
    state: "Uttarakhand",
    zone: "Delhi NCR & North India",
    pincodeHint: "2480xx",
    regionTag: "Boarding School & Defence Prep Capital",
    dispatchWindow: "4–6 business days",
    corridor:
      "Supplying Dehradun's ICSE/CBSE boarding schools, NDA/UPSC coaching centers, and IT Park offices.",
    popularDemand: ["4×8 Classroom Ceramic & Chalk Boards", "Hostel Notice Cabinets", "School Dual Benches PDS-SB"]
  },
  {
    slug: "haridwar",
    city: "Haridwar & Roorkee",
    state: "Uttarakhand",
    zone: "Delhi NCR & North India",
    pincodeHint: "2494xx / 2476xx",
    regionTag: "SIDCUL Pharma & IIT Campus Belt",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to SIDCUL Haridwar pharma/FMCG plants, Roorkee campus labs, and industrial training halls.",
    popularDemand: ["Cleanroom Metallic Magnetic Boards", "ISO 5S Pocket Displays", "4×6 Conference Whiteboards"]
  },
  {
    slug: "jammu",
    city: "Jammu & Srinagar",
    state: "Jammu & Kashmir",
    zone: "Delhi NCR & North India",
    pincodeHint: "1800xx / 1900xx",
    regionTag: "Northern Hills Schools & Govt Institutions",
    dispatchWindow: "5–7 business days edge-crated parcel",
    corridor:
      "Edge-armoured pan-India courier to Jammu coaching centers, Bari Brahmana industrial units, and hill schools.",
    popularDemand: ["Eco Premium Classroom Whiteboards", "Lockable Acrylic Notice Boards", "Exam Hardboard Clipboards"]
  },

  // ── Rajasthan, Madhya Pradesh & Chhattisgarh (11 cities) ────────────────────
  {
    slug: "jaipur",
    city: "Jaipur",
    state: "Rajasthan",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "3020xx",
    regionTag: "Rajasthan Capital & Coaching Hub",
    dispatchWindow: "2–4 business days along NH-48",
    corridor:
      "Serving Tonk Road/Gopalpura coaching institutes, Sitapura/RIICO factories, and schools with fast overnight highway transit.",
    popularDemand: ["Matte Green Classroom Chalkboards", "4×8 Ceramic Steel Boards", "Bulk School Benches"]
  },
  {
    slug: "udaipur",
    city: "Udaipur",
    state: "Rajasthan",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "3130xx",
    regionTag: "Southern Rajasthan Hospitality & Mining Hub",
    dispatchWindow: "1–3 business days (3–4 hrs from Ahmedabad)",
    corridor:
      "Close highway neighbor to Ahmedabad serving resorts, granite/industrial offices, coaching institutes, and CBSE schools.",
    popularDemand: ["Grooved Hotel Welcome Letter Boards", "Deluxe Standard Whiteboards", "Cork & Velvet Notice Boards"]
  },
  {
    slug: "kota",
    city: "Kota",
    state: "Rajasthan",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "3240xx",
    regionTag: "India JEE/NEET Coaching & Hostel Capital",
    dispatchWindow: "2–4 business days",
    corridor:
      "Dedicated direct factory supply for Talwandi/Landmark City coaching classes, student hostels, and 2×3 / 4×8 classroom setups.",
    popularDemand: ["2×3 Student Hostel Whiteboards", "4×8 Studio Low-Glare Ceramic Boards", "Heavy Exam Clipboards"]
  },
  {
    slug: "jodhpur",
    city: "Jodhpur",
    state: "Rajasthan",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "3420xx",
    regionTag: "Western Rajasthan University & Handicraft Hub",
    dispatchWindow: "2–4 business days via Palanpur highway",
    corridor:
      "Fast Western Rajasthan dispatch for Jodhpur IIT/NLU campuses, coaching hubs, and export warehouses.",
    popularDemand: ["4×6 Metallic Whiteboards", "Double-Sided 2-in-1 Boards", "5S Warehouse Display Boards"]
  },
  {
    slug: "ajmer",
    city: "Ajmer & Kishangarh",
    state: "Rajasthan",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "3050xx / 3058xx",
    regionTag: "Rajasthan Heritage Schools & Marble Hub",
    dispatchWindow: "2–4 business days along NH-48",
    corridor:
      "Serving Ajmer residential boarding schools and Kishangarh marble export showrooms & yards.",
    popularDemand: ["Classroom Dual Benches", "Lockable Campus Notice Cabinets", "Marble Dispatch Schedule Whiteboards"]
  },
  {
    slug: "indore",
    city: "Indore",
    state: "Madhya Pradesh",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "4520xx",
    regionTag: "Central India EdTech, Coaching & Pithampur Hub",
    dispatchWindow: "2–4 business days",
    corridor:
      "Delivering to Bhawarkua/Vijay Nagar coaching centers, Pithampur industrial units, and residential schools.",
    popularDemand: ["4×6 & 4×8 Studio Ceramic Boards", "Anti-Glare Green Chalkboards", "Factory SOP Pocket Displays"]
  },
  {
    slug: "bhopal",
    city: "Bhopal",
    state: "Madhya Pradesh",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "4620xx",
    regionTag: "MP Institutional & Education Hub",
    dispatchWindow: "3–5 business days",
    corridor:
      "Serving MP Nagar coaching hubs, colleges, government institutions, and residential neighborhoods.",
    popularDemand: ["Deluxe 45mm ADC Notice Boards", "School Classroom Whiteboards", "Dry Wipe Timetable Planners"]
  },
  {
    slug: "jabalpur",
    city: "Jabalpur",
    state: "Madhya Pradesh",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "4820xx",
    regionTag: "Mahakoshal Academic & Cantonment Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Jabalpur medical/engineering campuses, Wright Town coaching classes, and public-sector offices.",
    popularDemand: ["4×6 Magnetic Whiteboards", "Green Matte Chalkboards", "Revolving Classroom Stands"]
  },
  {
    slug: "gwalior",
    city: "Gwalior",
    state: "Madhya Pradesh",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "4740xx",
    regionTag: "Northern MP School & Defence Corridor",
    dispatchWindow: "3–5 business days",
    corridor:
      "Serving Gwalior boarding schools, Malanpur industrial factories, and competitive exam centers.",
    popularDemand: ["Classroom Whiteboards & Chalkboards", "School Dual Benches", "Lockable Notice Cabinets"]
  },
  {
    slug: "raipur",
    city: "Raipur",
    state: "Chhattisgarh",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "4920xx",
    regionTag: "Chhattisgarh Capital, Steel & Coaching Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Supplying Urla/Siltara steel & power plants, Naya Raipur offices, and coaching academies across Chhattisgarh.",
    popularDemand: ["Heavy Industrial Magnetic Boards", "4×8 Lecture Hall Boards", "Factory 5S Folder Displays"]
  },
  {
    slug: "bilaspur",
    city: "Bilaspur",
    state: "Chhattisgarh",
    zone: "Rajasthan, MP & Chhattisgarh",
    pincodeHint: "4950xx",
    regionTag: "East MP/CG Railway & Education Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Bilaspur state-exam coaching hubs, central university campuses, and railway administrative offices.",
    popularDemand: ["Deluxe 45mm Notice Boards", "4×6 Whiteboards", "Exam Hardboard Clipboards"]
  },

  // ── Uttar Pradesh, Bihar & Jharkhand (10 cities) ────────────────────────────
  {
    slug: "lucknow",
    city: "Lucknow",
    state: "Uttar Pradesh",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "2260xx",
    regionTag: "UP Capital & Civil-Services Coaching Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Trusted by Hazratganj/Aliganj UPSC & NEET coaching institutes, Gomti Nagar offices, and residential schools.",
    popularDemand: ["4×6 & 4×8 Lecture Room Whiteboards", "2×3 Student Study Whiteboards", "Acrylic Door Circular Notice Boards"]
  },
  {
    slug: "kanpur",
    city: "Kanpur",
    state: "Uttar Pradesh",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "2080xx",
    regionTag: "UP IIT Coaching & Industrial Belt",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving Kakadeo coaching street, IIT campus zone, and Panki/Dadanagar industrial estates with GST invoicing.",
    popularDemand: ["Kakadeo 4×8 Coaching Boards", "2×3 Hostel Whiteboards", "Bulk Student Clipboards"]
  },
  {
    slug: "varanasi",
    city: "Varanasi",
    state: "Uttar Pradesh",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "2210xx",
    regionTag: "Purvanchal Education & Temple City",
    dispatchWindow: "4–6 business days",
    corridor:
      "Supplying Durgakund/Lanka coaching academies, BHU campus hostels, hospitality properties, and schools.",
    popularDemand: ["4×6 & 4×8 Whiteboards", "Matte Green Chalkboards", "Grooved Hospitality Notice Boards"]
  },
  {
    slug: "prayagraj",
    city: "Prayagraj",
    state: "Uttar Pradesh",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "2110xx",
    regionTag: "UP Civil-Services & Student Preparation Capital",
    dispatchWindow: "4–6 business days",
    corridor:
      "Built for Civil Lines/Katra competitive coaching institutes, university hostels, and student study rooms.",
    popularDemand: ["1.5×2 & 2×3 Eco Regular Student Boards", "4×8 Classroom Boards", "Bulk Exam Writing Pads"]
  },
  {
    slug: "agra",
    city: "Agra",
    state: "Uttar Pradesh",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "2820xx",
    regionTag: "Western UP Footwear, Hospitality & Schools",
    dispatchWindow: "3–5 business days",
    corridor:
      "Delivering to Sanjay Place coaching hubs, hotels, CBSE schools, and industrial units across Agra.",
    popularDemand: ["Hotel Welcome Directory Boards", "3×4 & 4×6 Whiteboards", "Velvet Pin-Up Notice Boards"]
  },
  {
    slug: "meerut",
    city: "Meerut",
    state: "Uttar Pradesh",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "2500xx",
    regionTag: "Upper Doab Cantt Schools & Sports Belt",
    dispatchWindow: "3–5 business days",
    corridor:
      "Serving Meerut engineering colleges, residential schools, and manufacturing offices along Delhi–Meerut Expressway.",
    popularDemand: ["School Dual Benches", "4×6 Ceramic Whiteboards", "4-Leg & Revolving Easel Stands"]
  },
  {
    slug: "patna",
    city: "Patna",
    state: "Bihar",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "8000xx",
    regionTag: "Eastern Coaching & Exam Prep Center",
    dispatchWindow: "4–7 business days",
    corridor:
      "Built for Boring Road/Kankarbagh coaching centers, engineering/medical batches, and student hostels across Bihar.",
    popularDemand: ["4×8 Classroom Whiteboards & Green Boards", "2×3 Affordable Eco Premium Boards", "Bulk Exam Clipboards"]
  },
  {
    slug: "gaya",
    city: "Gaya & Muzaffarpur",
    state: "Bihar",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "8230xx / 8420xx",
    regionTag: "North & Central Bihar Schools & Hostels",
    dispatchWindow: "5–7 business days",
    corridor:
      "Pan-Bihar parcel service reaching residential schools, tuition hubs, and central university campuses.",
    popularDemand: ["Eco Premium Whiteboards", "Green Matte Chalkboards", "Institutional Dual Desk Benches"]
  },
  {
    slug: "ranchi",
    city: "Ranchi",
    state: "Jharkhand",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "8340xx",
    regionTag: "Jharkhand Capital & Mining Institutions",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Lalpur coaching institutes, campus departments, PSU headquarters, and residential schools.",
    popularDemand: ["4×6 Metallic Magnetic Boards", "Lockable Society & Campus Notice Cabinets", "School Benches"]
  },
  {
    slug: "jamshedpur",
    city: "Jamshedpur & Dhanbad",
    state: "Jharkhand",
    zone: "UP, Bihar & Jharkhand",
    pincodeHint: "8310xx / 8260xx",
    regionTag: "Jharkhand Steel & Mining Engineering Belt",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving Adityapur industrial plants, engineering colleges, and industrial township schools with GST invoice.",
    popularDemand: ["5S Acrylic SOP Folder Boards", "Production Magnetic Planners", "Ceramic Classroom Whiteboards"]
  },

  // ── South India — KA, TS, AP, TN & KL (14 cities) ───────────────────────────
  {
    slug: "bengaluru",
    city: "Bengaluru",
    state: "Karnataka",
    zone: "South India",
    pincodeHint: "5600xx",
    regionTag: "India Startup, SaaS & Aerospace Corridor",
    dispatchWindow: "4–6 business days edge-armoured transit",
    corridor:
      "Supplying Koramangala/Indiranagar startups, Electronic City R&D labs, Whitefield tech parks, and apartments across Bengaluru.",
    popularDemand: ["Metallic Premium Magnetic Sprint Boards", "Custom Printed Kanban Planners", "Apartment Society Notice Cabinets"]
  },
  {
    slug: "mysuru",
    city: "Mysuru",
    state: "Karnataka",
    zone: "South India",
    pincodeHint: "5700xx",
    regionTag: "Karnataka IT, Education & Heritage Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving Hebbal/IT campuses, coaching hostels, and residential academies across Mysuru.",
    popularDemand: ["3×4 Magnetic Whiteboards", "Green Chalkboards", "Velvet Notice Boards"]
  },
  {
    slug: "mangaluru",
    city: "Mangaluru",
    state: "Karnataka",
    zone: "South India",
    pincodeHint: "5750xx",
    regionTag: "Coastal Karnataka Medical & Port Education Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Humidity-resistant anodized boards crafted for medical hostels, coastal colleges, and port logistics offices.",
    popularDemand: ["Stainless & Anodized Notice Cabinets", "2×3 Magnetic Whiteboards", "Double-Sided Easel Stands"]
  },
  {
    slug: "hubballi",
    city: "Hubballi-Dharwad",
    state: "Karnataka",
    zone: "South India",
    pincodeHint: "5800xx / 5801xx",
    regionTag: "North Karnataka University & Coaching Hub",
    dispatchWindow: "3–5 business days",
    corridor:
      "Delivering to Dharwad Vidyagiri coaching academies, engineering institutes, and commercial centers.",
    popularDemand: ["4×6 & 4×8 Coaching Whiteboards", "Eco Regular Student Boards", "School Dual Benches"]
  },
  {
    slug: "hyderabad",
    city: "Hyderabad",
    state: "Telangana",
    zone: "South India",
    pincodeHint: "5000xx",
    regionTag: "HITEC City IT, Pharma & Coaching Hub",
    dispatchWindow: "3–5 business days",
    corridor:
      "Serving Ameerpet/Dilsukhnagar coaching academies, HITEC City tech offices, Genome Valley pharma plants, and schools.",
    popularDemand: ["4×8 Classroom Ceramic Boards", "Pharma QC Acrylic Folder Displays", "Revolving Double-Sided Stands"]
  },
  {
    slug: "warangal",
    city: "Warangal",
    state: "Telangana",
    zone: "South India",
    pincodeHint: "5060xx",
    regionTag: "Telangana Engineering Campus & Textile Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Supplying Kazipet/Hanamkonda college zones, coaching institutes, and regional schools.",
    popularDemand: ["4×6 Classroom Whiteboards", "Matte Green Chalkboards", "Hostel 2×3 Marker Boards"]
  },
  {
    slug: "visakhapatnam",
    city: "Visakhapatnam",
    state: "Andhra Pradesh",
    zone: "South India",
    pincodeHint: "5300xx",
    regionTag: "Coastal AP Port, Pharma & IIT Zone",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Dwaraka Nagar coaching hubs, Pharma City plants, port offices, and Vizag schools.",
    popularDemand: ["Metallic Magnetic Boards", "Factory SOP Pocket Displays", "4×8 Lecture Room Whiteboards"]
  },
  {
    slug: "vijayawada",
    city: "Vijayawada",
    state: "Andhra Pradesh",
    zone: "South India",
    pincodeHint: "5200xx",
    regionTag: "Krishna Valley JEE/NEET Coaching Belt",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving Vijayawada/Guntur mega-coaching campuses, residential junior colleges, and commercial centers.",
    popularDemand: ["Bulk 4×8 Green Chalkboards", "Ceramic Lecture Boards", "School Classroom Dual Benches"]
  },
  {
    slug: "tirupati",
    city: "Tirupati",
    state: "Andhra Pradesh",
    zone: "South India",
    pincodeHint: "5175xx",
    regionTag: "Rayalaseema Electronics & University Corridor",
    dispatchWindow: "4–6 business days",
    corridor:
      "Supplying Sri City industrial units, IIT/university departments, hospitality venues, and coaching classes.",
    popularDemand: ["5S Acrylic Display Boards", "Grooved Directory Boards", "Deluxe Whiteboards"]
  },
  {
    slug: "chennai",
    city: "Chennai",
    state: "Tamil Nadu",
    zone: "South India",
    pincodeHint: "6000xx",
    regionTag: "South India Industrial, Auto & Academic Metro",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to OMR tech parks, Anna Nagar coaching centers, Sriperumbudur plants, and engineering institutions.",
    popularDemand: ["Heavy Industrial Magnetic Boards", "Low-Glare E3 Ceramic Projection Boards", "Four-Line & Kids Study Boards"]
  },
  {
    slug: "coimbatore",
    city: "Coimbatore",
    state: "Tamil Nadu",
    zone: "South India",
    pincodeHint: "6410xx",
    regionTag: "Kongu Engineering, Textile & College Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving Peelamedu engineering campuses, pump/textile factories, schools, and design studios across Coimbatore.",
    popularDemand: ["Dry-Wipe Factory Production Planners", "Ceramic Smart-Class Boards", "Double-Door Notice Cabinets"]
  },
  {
    slug: "madurai",
    city: "Madurai & Trichy",
    state: "Tamil Nadu",
    zone: "South India",
    pincodeHint: "6250xx / 6200xx",
    regionTag: "Central & South Tamil Nadu Academic Belt",
    dispatchWindow: "4–7 business days",
    corridor:
      "Delivering to Anna Nagar Madurai coaching hubs, Trichy engineering colleges, and CBSE/Matriculation schools.",
    popularDemand: ["4×6 Whiteboards & Green Boards", "Telescopic & 4-Leg Stands", "Velvet Notice Boards"]
  },
  {
    slug: "kochi",
    city: "Kochi",
    state: "Kerala",
    zone: "South India",
    pincodeHint: "6820xx",
    regionTag: "Kerala Commercial & Tuition Belt",
    dispatchWindow: "4–7 business days",
    corridor:
      "Serving Infopark teams, Pala/Kochi entrance academies, schools, and marine/commercial offices.",
    popularDemand: ["Moisture-Shielded ADC Notice Boards", "Green & Ceramic Chalkboards", "2×3 & 3×4 Magnetic Whiteboards"]
  },
  {
    slug: "thiruvananthapuram",
    city: "Thiruvananthapuram",
    state: "Kerala",
    zone: "South India",
    pincodeHint: "6950xx",
    regionTag: "Technopark IT & Space Research Corridor",
    dispatchWindow: "5–7 business days",
    corridor:
      "Supplying Technopark agile engineering teams, entrance academies, and coastal institutions across South Kerala.",
    popularDemand: ["Metallic Magnetic Kanban Boards", "Lockable Acrylic Notice Cabinets", "2×3 Study Whiteboards"]
  },

  // ── East & North-East India — WB, Odisha, Assam & NE (8 cities) ─────────────
  {
    slug: "kolkata",
    city: "Kolkata",
    state: "West Bengal",
    zone: "East & North-East India",
    pincodeHint: "7000xx",
    regionTag: "Eastern India Academic & Commercial Hub",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Salt Lake Sector V offices, College Street/Sealdah tuition academies, schools, and Howrah enterprises.",
    popularDemand: ["Deluxe Whiteboards & Chalkboards", "Housing Complex Acrylic Notice Boards", "Cork & Combination Desk Boards"]
  },
  {
    slug: "siliguri",
    city: "Siliguri & North Bengal",
    state: "West Bengal",
    zone: "East & North-East India",
    pincodeHint: "7340xx",
    regionTag: "Gateway to North Bengal, Sikkim & Hills",
    dispatchWindow: "5–7 business days",
    corridor:
      "Supplying Siliguri coaching corridors, Darjeeling/Kurseong hill boarding schools, and tea-estate offices.",
    popularDemand: ["4×6 Classroom Whiteboards", "Lockable Timber-Free ADC Notice Cabinets", "School Dual Benches"]
  },
  {
    slug: "durgapur",
    city: "Durgapur & Asansol",
    state: "West Bengal",
    zone: "East & North-East India",
    pincodeHint: "7132xx / 7133xx",
    regionTag: "Bengal Steel, Power & NIT Academic Belt",
    dispatchWindow: "4–6 business days",
    corridor:
      "Serving City Centre educational institutes, heavy plant safety rooms, and residential schools.",
    popularDemand: ["5S Acrylic SOP Folder Displays", "Heavy Magnetic KPI Boards", "Classroom Green Chalkboards"]
  },
  {
    slug: "bhubaneswar",
    city: "Bhubaneswar",
    state: "Odisha",
    zone: "East & North-East India",
    pincodeHint: "7510xx",
    regionTag: "Odisha IT, University & Coaching Capital",
    dispatchWindow: "4–6 business days",
    corridor:
      "Delivering to Jayadev Vihar/Patia coaching hubs, Infocity IT firms, and residential school campuses.",
    popularDemand: ["4×8 Ceramic Lecture Whiteboards", "Metallic Magnetic Office Boards", "Bulk School Benches"]
  },
  {
    slug: "cuttack",
    city: "Cuttack & Rourkela",
    state: "Odisha",
    zone: "East & North-East India",
    pincodeHint: "7530xx / 7690xx",
    regionTag: "Odisha Legal, Coaching & Steel Hub",
    dispatchWindow: "4–7 business days",
    corridor:
      "Supplying Badambadi tuition belts, Rourkela steel/engineering corridors, and commercial offices across Odisha.",
    popularDemand: ["Deluxe Whiteboards", "Factory Shift Roster Planks", "Exam Writing Clipboards"]
  },
  {
    slug: "guwahati",
    city: "Guwahati & Assam",
    state: "Assam",
    zone: "East & North-East India",
    pincodeHint: "7810xx",
    regionTag: "North-East Gateway, Commerce & IIT Hub",
    dispatchWindow: "5–8 business days edge-armoured transit",
    corridor:
      "Pan-India insured express parcel & surface freight to Dispur/GS Road offices, coaching academies, and Assam schools.",
    popularDemand: ["Moisture-Shielded Anodized Whiteboards", "Acrylic Door Notice Cabinets", "Revolving Combo Stands"]
  },
  {
    slug: "agartala",
    city: "Agartala & North-East",
    state: "Tripura",
    zone: "East & North-East India",
    pincodeHint: "7990xx",
    regionTag: "Tripura, Shillong & NE Institutional Belt",
    dispatchWindow: "6–9 business days edge-protected courier",
    corridor:
      "Supplying central & state schools, university departments, and government offices across Tripura, Meghalaya & North-East India.",
    popularDemand: ["Eco Premium Whiteboards", "Matte Green Chalkboards", "Velvet & Cork Pin-Up Notice Boards"]
  },
  {
    slug: "shillong",
    city: "Shillong",
    state: "Meghalaya",
    zone: "East & North-East India",
    pincodeHint: "7930xx",
    regionTag: "Hill Boarding Schools & NE University Center",
    dispatchWindow: "6–9 business days",
    corridor:
      "Delivering warp-resistant anodized writing and notice boards to Shillong hill schools, colleges, and institutional offices.",
    popularDemand: ["Lockable Weather-Sealed Notice Boards", "Double-Sided Stand Boards", "Deluxe 45mm Green Chalkboards"]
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
    zone: s.zone,
    pincodeHint: s.pincodeHint,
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

/**
 * Nearby or peer hubs within the same Indian logistics zone so city & combination
 * pages form a clean regional internal-link web without keyword cannibalization.
 */
export function getPeerCitiesInZone(city: CitySupplyHub, limit = 8): CitySupplyHub[] {
  const sameZone = CITY_SUPPLY_HUBS.filter((c) => c.zone === city.zone && c.slug !== city.slug);
  if (sameZone.length >= limit) return sameZone.slice(0, limit);
  const metros = CITY_SUPPLY_HUBS.filter(
    (c) =>
      c.slug !== city.slug &&
      c.zone !== city.zone &&
      ["ahmedabad", "mumbai", "delhi-ncr", "bengaluru", "hyderabad", "chennai", "jaipur", "kolkata"].includes(c.slug)
  );
  return [...sameZone, ...metros].slice(0, limit);
}
