export type PolicySlug = "shipping" | "returns" | "privacy" | "terms";

export interface PolicySectionData {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface PolicyDefinition {
  slug: PolicySlug;
  title: string;
  summary: string;
  confirmed: string[];
  sections: PolicySectionData[];
  updatedAt: string | null;
}

export type StorefrontPoliciesMap = Record<PolicySlug, PolicyDefinition>;

export const STOREFRONT_POLICIES_KEY = "storefront_policies";
export const POLICY_SLUGS: PolicySlug[] = ["privacy", "terms", "returns", "shipping"];
export const POLICY_CONTACT_EMAIL = "plusmarkretail@gmail.com";
const DEFAULT_UPDATED_AT = "2026-12-25T04:40:00.000Z";

export const DEFAULT_POLICIES: PolicyDefinition[] = [
  {
    slug: "shipping",
    title: "Shipping & dispatch policy",
    summary: "Free delivery across India with working-day dispatch timelines from our Narolgam, Ahmedabad workshop.",
    confirmed: [
      "Standard delivery across India is free on all online orders.",
      "Dispatch within 1–3 working days for standard boards; delivery in 3–7 working days.",
      "Free factory pickup is available directly from our Narolgam, Ahmedabad works."
    ],
    updatedAt: DEFAULT_UPDATED_AT,
    sections: [
      {
        title: "Dispatch & delivery timelines",
        paragraphs: [
          "Standard framed writing boards, chalkboards and notice boards are inspected and packed with protective corners at our Narolgam, Ahmedabad workshop before dispatch.",
          "Orders are typically dispatched within 1–3 working days after confirmation. Estimated delivery time is 3–7 working days for standard sizes and 5–10 working days for large 6 × 4 ft and 8 × 4 ft boards, depending on the destination PIN code.",
          "Once dispatched, courier and tracking details are emailed to the address used at checkout and are also available under Track Order."
        ]
      },
      {
        title: "Shipping fees",
        paragraphs: [
          "Delivery charges are free across India on online orders placed through our storefront. Factory pickup from Ahmedabad is also free.",
          "GST is itemised with applicable HSN codes on your Plusmark tax invoice."
        ],
        bullets: [
          "Ensure clear building access and unloading arrangements for large 6 × 4 ft and 8 × 4 ft boards.",
          "Inspect outer packaging at delivery and note any visible transit damage with the carrier.",
          "Keep your order reference and invoice ready for any delivery support query."
        ]
      },
      {
        title: "Transit damage or missing parts",
        paragraphs: [
          "If a board arrives damaged or with missing mounting hardware, email plusmarkretail@gmail.com (or call +91 99139 67888 / WhatsApp) with your order reference and clear photos of the carton and board so our team can arrange a replacement."
        ]
      }
    ]
  },
  {
    slug: "returns",
    title: "Replacement, cancellation & refund policy",
    summary: "7-day replacement for transit damage, manufacturing defects or wrong items — no returns for change of mind.",
    confirmed: [
      "We offer a 7-day replacement policy only — no returns or change-of-mind refunds.",
      "Eligible issues: transit damage, manufacturing defects, or wrong item delivered.",
      "Cancellation charges may apply depending on order stage; prepaid refunds take 5–7 working days."
    ],
    updatedAt: DEFAULT_UPDATED_AT,
    sections: [
      {
        title: "7-day replacement policy (no returns)",
        paragraphs: [
          "We do not accept returns or change-of-mind refunds. Instead, we provide a 7-day replacement policy from the date of delivery for orders that arrive with transit damage, manufacturing defects, or the wrong product.",
          "Custom dimensions, printed schedules, line-marked layouts and non-standard boards are built specifically to specification and are covered for transit damage or manufacturing defects only."
        ],
        bullets: [
          "Submit your replacement request within 7 days of delivery from My Account or by emailing plusmarkretail@gmail.com.",
          "Share clear photos of the outer packaging, corner protectors, invoice label and affected area.",
          "Retain all original corner protectors and wrapping until our support desk confirms pickup or resolution.",
          "Do not ship any board back without prior approval from our support desk."
        ]
      },
      {
        title: "Replacement timeline & fees",
        paragraphs: [
          "Once verified, replacement pickup and dispatch are arranged free of charge. Replacement boards follow our standard working-day shipping timeline: typically 1–3 working days for dispatch and 3–7 working days for delivery (5–10 working days for large 6 × 4 ft and 8 × 4 ft boards)."
        ]
      },
      {
        title: "Order cancellations & charges",
        paragraphs: [
          "Orders may be cancelled through My Account or by contacting our support desk. Cancellation charges may apply depending on the order stage (for example, once an order has been packed or dispatched). Any applicable charge is displayed clearly before you confirm cancellation."
        ]
      },
      {
        title: "Refunds for cancelled prepaid orders",
        paragraphs: [
          "When a prepaid online order is cancelled and eligible for refund (after any applicable cancellation charges), the refund is processed back to the original payment method via Razorpay. Bank settlements typically reflect within 5–7 working days."
        ]
      }
    ]
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    summary: "How Plusmark collects, uses, stores and protects customer data across orders, payments, delivery and storefront analytics.",
    confirmed: [
      "Payments are handled securely inside Razorpay; we never store raw card numbers, CVVs or banking passwords.",
      "Storefront analytics use an anonymous browser session ID with no IP addresses or third-party ad cookies.",
      "Privacy, data correction or deletion requests can be sent anytime to plusmarkretail@gmail.com."
    ],
    updatedAt: DEFAULT_UPDATED_AT,
    sections: [
      {
        title: "Information we collect",
        paragraphs: [
          "When you browse, sign in, or place an order on Plusmark, we collect only the information needed to operate the storefront, fulfil orders, and issue valid GST tax invoices."
        ],
        bullets: [
          "Account & order details: full name, mobile number, email address, delivery/billing address and order history.",
          "Optional business billing details: GSTIN and business name when you request a GST invoice at checkout.",
          "Support correspondence: messages and photos sent via email, phone, WhatsApp or our contact form."
        ]
      },
      {
        title: "Analytics, recommendations & browser storage",
        paragraphs: [
          "To understand trending products, cart demand and site performance, our storefront records basic anonymous events (page views, product views, add-to-cart and checkout starts), device type and referrer domain using a random browser session ID stored in localStorage. We do not store IP addresses in analytics logs and do not use third-party advertising cookies.",
          "For signed-in users, up to 40 recently viewed products are stored in your account to show personalized recommendations. Essential browser storage and authentication cookies keep you signed in and preserve your cart, wishlist, theme preference and in-progress checkout details."
        ]
      },
      {
        title: "Payments & third-party service providers",
        paragraphs: [
          "We share only the minimum required data with trusted partners to run the store, complete payments, deliver boards and send order notifications:"
        ],
        bullets: [
          "Razorpay — hosted online payment processing, verification and refunds.",
          "Shiprocket & courier partners — recipient name, phone number, delivery address and parcel details for shipping and tracking.",
          "Supabase — secure database, authentication, storage and backend edge functions.",
          "Resend — transactional order confirmation, invoice and refund emails.",
          "Cloudflare — hosting, CDN performance and Turnstile bot protection on sign-in and checkout.",
          "India Post / PIN lookup services — optional PIN code city and state autofill during checkout."
        ]
      },
      {
        title: "Data retention, security & deletion",
        paragraphs: [
          "Access to customer records is protected by strict row-level security controls and encrypted HTTPS connections. Infrastructure providers such as Supabase, Cloudflare and Resend may process data on servers located outside India under industry-standard safeguards.",
          "You can update your profile and saved addresses anytime inside My Account. To request a correction or account/data deletion, email plusmarkretail@gmail.com. Please note that tax invoices and statutory transaction records may be retained as required under Indian GST and accounting laws."
        ]
      },
      {
        title: "Children's privacy & policy updates",
        paragraphs: [
          "Our online storefront is intended for adults, schools, offices and businesses placing purchases. We do not knowingly collect personal data from children under 18 without parental or institutional consent.",
          "We may update this policy from time to time to reflect store features or legal requirements. The latest revision date and time are always displayed at the top of this page."
        ]
      },
      {
        title: "Privacy & grievance contact",
        paragraphs: [
          "For any privacy question, data access request or grievance under applicable Indian law, contact Plusmark Display System at plusmarkretail@gmail.com or +91 99139 67888 (Narolgam, Ahmedabad, Gujarat 382405). We aim to acknowledge requests within 48 hours and resolve them within 30 days."
        ]
      }
    ]
  },
  {
    slug: "terms",
    title: "Terms & conditions",
    summary: "Commercial terms governing pricing, GST billing, free delivery, 7-day replacement and orders placed on Plusmark.",
    confirmed: [
      "Listed product prices are inclusive of applicable GST unless explicitly noted otherwise.",
      "Standard delivery is free across India; orders follow our 7-day replacement policy (no returns).",
      "Cancellation charges may apply depending on the order stage before dispatch or transit."
    ],
    updatedAt: DEFAULT_UPDATED_AT,
    sections: [
      {
        title: "Catalogue & specifications",
        paragraphs: [
          "Plusmark publishes board series, surface materials, corner construction and nominal dimensions across the catalogue. Minor tolerances in framing dimensions or surface reflectivity follow standard manufacturing norms."
        ]
      },
      {
        title: "Orders, pricing & GST",
        paragraphs: [
          "Product prices shown on the storefront are inclusive of applicable GST unless noted otherwise. Every completed order receives an itemised GST tax invoice with HSN classification. Standard delivery is free across India."
        ]
      },
      {
        title: "Cancellations, replacements & refunds",
        paragraphs: [
          "Orders are governed by our Replacement, Cancellation & Refund Policy: we offer a 7-day replacement for transit damage, manufacturing defects or wrong items (no returns for change of mind). Cancellation charges may apply depending on the order stage, and prepaid cancellation refunds are processed via Razorpay within 5–7 working days."
        ]
      },
      {
        title: "Contact & governing law",
        paragraphs: [
          "For order or policy support, email plusmarkretail@gmail.com or call +91 99139 67888. Commercial transactions and dispatches originating from Plusmark Display System, Narolgam, Ahmedabad (Gujarat, India) are governed by applicable Indian law."
        ]
      }
    ]
  }
];

function cleanLines(value: unknown, maxItems = 120): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .slice(0, maxItems);
}

function cleanSections(value: unknown): PolicySectionData[] {
  if (!Array.isArray(value)) return [];
  const out: PolicySectionData[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const title = typeof obj.title === "string" ? obj.title.trim() : "";
    const paragraphs = cleanLines(obj.paragraphs);
    const bullets = cleanLines(obj.bullets);
    if (!title && paragraphs.length === 0 && bullets.length === 0) continue;
    out.push({
      title: title || "Details",
      ...(paragraphs.length ? { paragraphs } : {}),
      ...(bullets.length ? { bullets } : {})
    });
  }
  return out.slice(0, 40);
}

export function getDefaultPolicy(slug: PolicySlug): PolicyDefinition {
  const found = DEFAULT_POLICIES.find((p) => p.slug === slug) ?? DEFAULT_POLICIES[0];
  return {
    ...found,
    confirmed: [...found.confirmed],
    sections: found.sections.map((s) => ({
      title: s.title,
      ...(s.paragraphs ? { paragraphs: [...s.paragraphs] } : {}),
      ...(s.bullets ? { bullets: [...s.bullets] } : {})
    }))
  };
}

export function buildDefaultPoliciesMap(): StorefrontPoliciesMap {
  return {
    privacy: getDefaultPolicy("privacy"),
    terms: getDefaultPolicy("terms"),
    returns: getDefaultPolicy("returns"),
    shipping: getDefaultPolicy("shipping")
  };
}

export function normalizeStorefrontPolicies(raw: unknown): StorefrontPoliciesMap {
  const defaults = buildDefaultPoliciesMap();
  if (!raw || typeof raw !== "object") return defaults;
  const obj = raw as Record<string, unknown>;
  const items = obj.policies && typeof obj.policies === "object" ? (obj.policies as Record<string, unknown>) : obj;

  for (const slug of POLICY_SLUGS) {
    const entry = items[slug];
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const fallback = defaults[slug];
    const title = typeof row.title === "string" && row.title.trim() ? row.title.trim() : fallback.title;
    const summary = typeof row.summary === "string" ? row.summary.trim() : fallback.summary;
    const confirmed = Array.isArray(row.confirmed) ? cleanLines(row.confirmed, 20) : fallback.confirmed;
    const sections = Array.isArray(row.sections) ? cleanSections(row.sections) : fallback.sections;
    const updatedAt =
      typeof row.updatedAt === "string" && !Number.isNaN(Date.parse(row.updatedAt))
        ? new Date(row.updatedAt).toISOString()
        : fallback.updatedAt;
    defaults[slug] = {
      slug,
      title,
      summary,
      confirmed,
      sections: sections.length > 0 ? sections : fallback.sections,
      updatedAt
    };
  }
  return defaults;
}

export function policiesListFromMap(map: StorefrontPoliciesMap): PolicyDefinition[] {
  return POLICY_SLUGS.map((slug) => map[slug]);
}

export function getPolicyBySlug(slug: string, map?: StorefrontPoliciesMap | null): PolicyDefinition | undefined {
  if (!POLICY_SLUGS.includes(slug as PolicySlug)) return undefined;
  const source = map ?? buildDefaultPoliciesMap();
  return source[slug as PolicySlug];
}

export function formatPolicyUpdatedAt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const formatted = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata"
  }).format(new Date(ms));
  return `${formatted.replace(/\bam\b/i, "AM").replace(/\bpm\b/i, "PM")} IST`;
}

/** Converts one section into plain editable text (blank line = paragraph, "- " = bullet). */
export function sectionToText(section: PolicySectionData): string {
  const parts: string[] = [];
  for (const p of section.paragraphs ?? []) parts.push(p);
  if (section.bullets?.length) {
    parts.push(section.bullets.map((b) => `- ${b}`).join("\n"));
  }
  return parts.join("\n\n");
}

/** Parses one section's plain text back into paragraphs & bullets. */
export function textToSectionBody(text: string): { paragraphs?: string[]; bullets?: string[] } {
  const paragraphs: string[] = [];
  const bullets: string[] = [];
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) continue;
    let currentPara: string[] = [];
    for (const line of lines) {
      if (/^[-*•]\s+/.test(line)) {
        if (currentPara.length) {
          paragraphs.push(currentPara.join(" "));
          currentPara = [];
        }
        bullets.push(line.replace(/^[-*•]\s+/, "").trim());
      } else {
        currentPara.push(line);
      }
    }
    if (currentPara.length) paragraphs.push(currentPara.join(" "));
  }
  return {
    ...(paragraphs.length ? { paragraphs } : {}),
    ...(bullets.length ? { bullets } : {})
  };
}

/** Serializes all sections into a single Full Text block so admin can Ctrl+A, clear, or paste an entire policy. */
export function sectionsToFullText(sections: PolicySectionData[]): string {
  return sections
    .map((s) => {
      const body = sectionToText(s);
      return body ? `## ${s.title}\n${body}` : `## ${s.title}`;
    })
    .join("\n\n");
}

/** Parses a Full Text block ("## Heading" + paragraphs + "- bullets") back into structured sections. */
export function fullTextToSections(raw: string): PolicySectionData[] {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const chunks = normalized.split(/(?:^|\n)##\s+/);
  const sections: PolicySectionData[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i].trim();
    if (!chunk) continue;
    if (i === 0 && !normalized.startsWith("##")) {
      const body = textToSectionBody(chunk);
      if (body.paragraphs?.length || body.bullets?.length) {
        sections.push({ title: "Overview", ...body });
      }
      continue;
    }
    const nl = chunk.indexOf("\n");
    const title = (nl === -1 ? chunk : chunk.slice(0, nl)).trim() || "Section";
    const rest = nl === -1 ? "" : chunk.slice(nl + 1).trim();
    const body = textToSectionBody(rest);
    sections.push({ title, ...body });
  }
  return sections;
}
