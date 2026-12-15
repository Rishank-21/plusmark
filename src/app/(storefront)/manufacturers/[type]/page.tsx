import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Factory, FileText, MapPin, PackageCheck } from "lucide-react";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { PageHeader, Section } from "@/components/static/Editorial";
import { products } from "@/lib/catalog";
import { formatInr } from "@/lib/format";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, INDIA_ZONES } from "@/lib/seo-cities";
import { BOARD_MANUFACTURER_TYPES, getManufacturerType, summarizeTypeCatalog } from "@/lib/seo-manufacturers";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const dynamicParams = false;

export function generateStaticParams() {
  return BOARD_MANUFACTURER_TYPES.map((t) => ({ type: t.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ type: string }>;
}): Promise<Metadata> {
  const { type: typeSlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  if (!boardType) return {};

  return pageMetadata({
    title: `${boardType.name} Manufacturer in India — Factory Direct | Plusmark`,
    path: `/manufacturers/${boardType.slug}`,
    description: `Buy ${boardType.pluralName.toLowerCase()} directly from Plusmark Ahmedabad factory. ${boardType.surfaceSpec}. Delivering to ${CITY_SUPPLY_HUBS.length} Indian cities with ${boardType.gstRateLabel} invoice (HSN ${boardType.hsnCode}).`,
    keywords: [
      `${boardType.name.toLowerCase()} manufacturer india`,
      `${boardType.name.toLowerCase()} manufacturer ahmedabad`,
      `${boardType.name.toLowerCase()} wholesale supplier`,
      `${boardType.shortLabel.toLowerCase()} factory price`,
      `plusmark ${boardType.shortLabel.toLowerCase()}`
    ]
  });
}

export default async function ManufacturerTypePage({
  params
}: {
  params: Promise<{ type: string }>;
}) {
  await ensureLiveCatalog();
  const { type: typeSlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  if (!boardType) notFound();

  const matchedProducts = products
    .filter((p) => p.published && boardType.matchesProduct(p))
    .sort(compareShowcaseProducts);
  const stats = summarizeTypeCatalog(matchedProducts);

  const faqs = [
    {
      question: `Does Plusmark manufacture ${boardType.pluralName.toLowerCase()} in-house?`,
      answer: `Yes. Plusmark manufactures ${boardType.pluralName.toLowerCase()} at Shahwadi Gam, Narolgam, Ahmedabad (${boardType.frameSpec}) and dispatches both single retail units and institutional bulk lots pan-India.`
    },
    {
      question: `What is the starting factory-direct price for ${boardType.pluralName.toLowerCase()}?`,
      answer:
        stats.minPriceInr !== null
          ? `Online catalog models start from ${formatInr(stats.minPriceInr)}${stats.maxPriceInr !== null && stats.maxPriceInr > stats.minPriceInr ? ` up to ${formatInr(stats.maxPriceInr)}` : ""} across ${matchedProducts.length} listed product lines, excluding bulk tender discounts.`
          : `Prices depend on size, surface grade, and quantity — submit an enquiry for an immediate factory-direct quote.`
    },
    {
      question: `Which cities across India does Plusmark deliver ${boardType.shortLabel.toLowerCase()} to?`,
      answer: `Plusmark delivers to all major metros, industrial estates, and coaching hubs including Ahmedabad, Surat, Vadodara, Mumbai, Pune, Delhi NCR, Jaipur, Kota, Bengaluru, Hyderabad, Chennai, Kolkata, Lucknow, and Patna.`
    }
  ];

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Manufacturers", path: "/manufacturers" },
    { name: boardType.name, path: `/manufacturers/${boardType.slug}` }
  ]);
  const faqSchema = faqJsonLd(faqs);
  const itemListSchema = buildItemListJsonLd({
    name: `${boardType.pluralName} — Plusmark Manufacturer`,
    path: `/manufacturers/${boardType.slug}`,
    products: matchedProducts
  });

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      <PageHeader
        trail={[
          { label: "Home", href: "/" },
          { label: "Manufacturers", href: "/manufacturers" },
          { label: boardType.name }
        ]}
        title={`${boardType.name} Manufacturer in India — Plusmark`}
        lead={boardType.leadCopy}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/shop/${boardType.categorySlug}`}
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Shop {boardType.shortLabel}
            </Link>
            <Link
              href="/contact"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Request Bulk Factory Quote
            </Link>
          </div>
        }
      />

      <Section id="specs" title="Manufacturing & dispatch specifications">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <Factory className="size-4 text-primary" aria-hidden />
              <span>Surface &amp; Frame</span>
            </div>
            <p className="mt-2 text-body-sm font-semibold text-ink">{boardType.surfaceSpec}</p>
            <p className="mt-1.5 text-caption text-muted">{boardType.frameSpec}</p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <PackageCheck className="size-4 text-primary" aria-hidden />
              <span>Transit Packaging</span>
            </div>
            <p className="mt-2 text-body-sm font-semibold text-ink">{boardType.packagingSpec}</p>
            <p className="mt-1.5 text-caption text-muted">
              Recommended sizes: {boardType.recommendedSizes.join(" · ")}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <FileText className="size-4 text-primary" aria-hidden />
              <span>GST Billing &amp; Pricing</span>
            </div>
            <p className="mt-2 font-display text-body font-bold text-ink">
              {stats.minPriceInr !== null ? `From ${formatInr(stats.minPriceInr)}` : "Factory Quote"} · {boardType.gstRateLabel}
            </p>
            <p className="mt-1.5 text-caption text-muted">
              HSN {boardType.hsnCode} · Full CGST+SGST (Gujarat) &amp; IGST (Pan-India) credit invoice.
            </p>
          </div>
        </div>

        <ul className="mt-5 grid gap-2.5 rounded-2xl border border-line bg-surface p-5 md:grid-cols-3">
          {boardType.engineeringChecklist.map((point) => (
            <li key={point} className="flex items-start gap-2 text-body-sm text-ink-soft">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="catalog-models" title={`Factory-direct ${boardType.pluralName.toLowerCase()} (${matchedProducts.length} models)`}>
        <HubProductGrid products={matchedProducts} />
      </Section>

      <Section id="city-supply-matrix" title={`${boardType.name} manufacturer & supplier in all ${CITY_SUPPLY_HUBS.length} Indian cities`}>
        <div className="grid gap-4 md:grid-cols-2">
          {INDIA_ZONES.map((zone) => {
            const cities = CITY_SUPPLY_HUBS.filter((c) => c.zone === zone);
            return (
              <div key={zone} className="rounded-2xl border border-line bg-surface p-5">
                <h3 className="flex items-center gap-1.5 font-display text-body font-bold text-ink">
                  <MapPin className="size-4 text-primary" aria-hidden />
                  <span>{zone}</span>
                </h3>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {cities.map((c) => (
                    <Link
                      key={c.slug}
                      href={`/manufacturers/${boardType.slug}/${c.slug}`}
                      className="rounded-full border border-line bg-page px-3 py-1 text-caption font-medium text-ink transition-colors hover:border-primary hover:text-primary"
                    >
                      {boardType.shortLabel} in {c.city}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section id="manufacturer-faq" title={`${boardType.name} manufacturing FAQ`} bordered={false}>
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface px-5 sm:px-6">
          {faqs.map((item) => (
            <div key={item.question} className="py-4">
              <h3 className="text-body-sm font-semibold text-ink">{item.question}</h3>
              <p className="pt-1.5 text-body-sm leading-relaxed text-muted">{item.answer}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
