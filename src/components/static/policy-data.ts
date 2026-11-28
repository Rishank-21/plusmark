export interface PolicySectionData {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface PolicyDefinition {
  slug: string;
  title: string;
  summary: string;
  confirmed: string[];
  sections: PolicySectionData[];
}

export const policies: PolicyDefinition[] = [
  {
    slug: "shipping",
    title: "Shipping & dispatch policy",
    summary: "How Plusmark manufactures, packs and dispatches boards from Ahmedabad to addresses across India.",
    confirmed: [
      "Plusmark manufactures in Narolgam, Ahmedabad and dispatches pan-India.",
      "Single boards and bulk institutional orders are both accepted.",
      "Factory pickup in Ahmedabad is available without freight charges."
    ],
    sections: [
      {
        title: "Dispatch & lead times",
        paragraphs: [
          "Standard sizes and framed writing boards are carefully cut, inspected, and crated or wrapped at our Narolgam workshop prior to dispatch. Estimated dispatch timing depends on board dimensions and order volume.",
          "Once your consignment leaves our works, consignment details and courier tracking links are emailed to the address used at checkout and visible under Track Order."
        ]
      },
      {
        title: "Freight charges & GST",
        paragraphs: [
          "Applicable delivery charges are calculated at checkout based on your delivery state and order value. GST is itemised with applicable HSN codes on your Plusmark tax invoice."
        ],
        bullets: [
          "Verify building access and unloading arrangements for large 6 × 4 ft and 8 × 4 ft boards.",
          "Inspect outer packaging at the time of delivery and record any visible transit damage with the carrier.",
          "Keep your order number and invoice handy for all delivery support requests."
        ]
      },
      {
        title: "Transit damage or discrepancies",
        paragraphs: [
          "If a board arrives damaged or with missing hardware, contact our Ahmedabad support desk promptly via phone, email or WhatsApp with your order reference and clear photos of the carton and board so our team can arrange resolution."
        ]
      }
    ]
  },
  {
    slug: "returns",
    title: "Returns & refunds policy",
    summary: "Return eligibility, cancellation rules and refund handling for standard and custom-built Plusmark boards.",
    confirmed: [
      "Returns for manufacturing defects or transit damage can be raised from your Account order view.",
      "Custom dimensions, printed schedules and non-standard layouts are built specifically to order.",
      "Support desk assistance is available directly on phone, email and WhatsApp."
    ],
    sections: [
      {
        title: "Reviewing order specifications",
        paragraphs: [
          "Please verify board series, surface finish, frame dimension and quantity prior to confirming checkout. Made-to-order non-stock dimensions, custom line-marking and printed schedule layouts are manufactured specifically to specification and cannot be returned for change-of-mind."
        ]
      },
      {
        title: "Requesting a return or replacement",
        paragraphs: [
          "Eligible delivered orders can initiate a return request directly from the order detail page inside My Account, or by contacting the support desk with your order reference."
        ],
        bullets: [
          "Retain original corner protectors, wrapping and invoice documentation until support advises pickup.",
          "Do not dispatch items back without an approved return authorisation from the desk.",
          "Cancellations are permitted before dispatch starts; once dispatched, return review applies."
        ]
      },
      {
        title: "Refunds",
        paragraphs: [
          "Once a returned consignment is received and inspected, approved refunds are processed back to the original payment method (via Razorpay for prepaid online orders) or by bank transfer as coordinated with the customer."
        ]
      }
    ]
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    summary: "How customer account details, delivery addresses and order records are handled on the Plusmark storefront.",
    confirmed: [
      "Account details, delivery addresses and order records are stored securely with strict row-level access.",
      "Online payments are handled exclusively inside Razorpay's hosted checkout.",
      "Plusmark never collects, inspects or stores raw card numbers, CVVs or banking passwords."
    ],
    sections: [
      {
        title: "Information we collect",
        paragraphs: [
          "To fulfil orders and issue valid GST tax invoices, we collect your name, mobile number, email address and delivery/billing address. Signed-in customers can view, edit and manage saved addresses and past orders from My Account."
        ]
      },
      {
        title: "Payments & third-party services",
        paragraphs: [
          "Prepaid online checkout runs over Razorpay's encrypted payment gateway and is verified server-side. Choosing WhatsApp or email support links hands your enquiry to those channels under their respective service terms."
        ]
      },
      {
        title: "Data updates & support",
        paragraphs: [
          "You can update profile and address details anytime inside My Account. For data corrections or deletion requests, reach our Ahmedabad support desk via email or phone."
        ]
      }
    ]
  },
  {
    slug: "terms",
    title: "Terms & conditions",
    summary: "Terms governing product specifications, GST billing, payment and delivery through the Plusmark online store.",
    confirmed: [
      "All listed dimensions follow Plusmark's published catalogue series and specifications.",
      "Every completed order receives an itemised GST tax invoice with HSN classification.",
      "Bulk institutional and custom-size enquiries are quoted directly by Plusmark."
    ],
    sections: [
      {
        title: "Catalogue & sizing",
        paragraphs: [
          "Plusmark publishes exact board series, surface materials, corner construction and nominal wall dimensions. Minor tolerances in framing dimensions or surface reflectivity follow standard architectural manufacturing norms."
        ]
      },
      {
        title: "Orders, pricing & taxes",
        paragraphs: [
          "Product prices exclude GST unless noted otherwise; applicable GST and state-wise delivery charges are clearly calculated and displayed before final payment or COD confirmation. Orders enter production upon payment confirmation or COD acceptance."
        ]
      },
      {
        title: "Governing jurisdiction",
        paragraphs: [
          "Commercial transactions and dispatches originating from Plusmark Display System, Narolgam, Ahmedabad (Gujarat, India) are governed by applicable Indian commercial law."
        ]
      }
    ]
  }
];

export function getPolicy(slug: string) {
  return policies.find((policy) => policy.slug === slug);
}
