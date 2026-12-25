import type { Metadata } from "next";
import { FaqExplorer } from "@/components/static/FaqExplorer";
import { PageHeader, Section } from "@/components/static/Editorial";
import { faqItems } from "@/lib/catalog";
import type { FaqItem } from "@/types";
import { faqJsonLd, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Frequently asked questions",
  path: "/faq",
  description: "Plusmark answers on board surfaces, series, magnetic and ceramic faces, sizes, customisation, delivery and returns."
});

const pendingItems: FaqItem[] = [
  { id: "pending-freight", section: "Delivery & policies", question: "What will freight cost and how long will delivery take?", answer: "Standard delivery across India is free on online orders. Orders typically dispatch within 1–3 working days and deliver within 3–7 working days (5–10 working days for large 6 × 4 ft and 8 × 4 ft boards). Free pickup is also available from our Narolgam, Ahmedabad works.", source: "verified" },
  { id: "pending-returns", section: "Delivery & policies", question: "What return or replacement policy and refund timeline apply?", answer: "We offer a 7-day replacement policy only (no returns for change of mind) for transit damage, manufacturing defects or wrong items delivered. Raise a replacement request in My Account or email plusmarkretail@gmail.com. For cancelled prepaid orders, applicable cancellation charges may apply and Razorpay refunds typically reflect within 5–7 working days.", source: "verified" }
];

export default function FaqPage() {
  const items = [...faqItems, ...pendingItems];
  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(items)) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "FAQ" }]}
        title="Questions about boards, sizes and supply"
        lead="Search the Plusmark FAQ by material, size, surface, delivery or returns."
      />
      <Section id="faq-explorer" title="Find an answer">
        <FaqExplorer items={items} />
      </Section>
    </>
  );
}
