import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, FileText, MapPin, Truck } from "lucide-react";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { PageHeader, Section } from "@/components/static/Editorial";
import { products } from "@/lib/catalog";
import { compareShowcaseProducts } from "@/lib/showcase-order";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, getCitySupplyHub, getPeerCitiesInZone } from "@/lib/seo-cities";
import { BOARD_MANUFACTURER_TYPES } from "@/lib/seo-manufacturers";
import { buildItemListJsonLd } from "@/lib/seo-schema";

export const dynamicParams = false;

export function generateStaticParams() {
  return CITY_SUPPLY_HUBS.map((city) => ({ city: city.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ city: string }>;
}): Promise<Metadata> {
  const { city } = await params;
  const hub = getCitySupplyHub(city);
  if (!hub) return {};
  const cityLower = hub.city.toLowerCase();
  return pageMetadata({
    title: hub.seoTitle,
    path: `/boards-in/${hub.slug}`,
    description: hub.seoDescription,
    keywords: [
      `whiteboard in ${cityLower}`,
      `buy white board ${cityLower}`,
      `green chalkboard ${cityLower}`,
      `notice board ${cityLower}`,
      `magnetic whiteboard ${cityLower}`,
      `school benches ${cityLower}`,
      `plusmark boards ${hub.state.toLowerCase()}`
    ]
  });
}

export default async function CityDetailPage({
  params
}: {
  params: Promise<{ city: string }>;
}) {
  await ensureLiveCatalog();
  const { city } = await params;
  const hub = getCitySupplyHub(city);
  if (!hub) notFound();

  const featuredBoards = products
    .filter((p) => p.published && ["white-boards", "chalk-boards", "notice-boards", "acrylic-door-cover-notice-boards"].includes(p.categoryId))
    .sort(compareShowcaseProducts)
    .slice(0, 12);

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Cities", path: "/boards-in" },
    { name: hub.city, path: `/boards-in/${hub.slug}` }
  ]);
  const faqSchema = faqJsonLd(hub.faqs);
  const itemListSchema = buildItemListJsonLd({
    name: hub.headline,
    path: `/boards-in/${hub.slug}`,
    products: featuredBoards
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
          { label: "Cities", href: "/boards-in" },
          { label: hub.city }
        ]}
        title={hub.headline}
        lead={hub.localContext}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/shop"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Order Online to {hub.city}
            </Link>
            <Link
              href="/contact"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Request Bulk B2B Quote
            </Link>
          </div>
        }
      />

      <Section id="city-fulfilment" title={`Supply & logistics for ${hub.city}`}>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <Truck className="size-4 text-primary" aria-hidden />
              <span>Dispatch SLA</span>
            </div>
            <p className="mt-2 font-display text-body font-bold text-ink">{hub.dispatchWindow}</p>
            <p className="mt-1 text-caption text-muted">
              Dispatched from Narolgam, Ahmedabad with corner &amp; acrylic face protection.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <FileText className="size-4 text-primary" aria-hidden />
              <span>GST Tax Invoice</span>
            </div>
            <p className="mt-2 font-display text-body font-bold text-ink">{hub.gstMode}</p>
            <p className="mt-1 text-caption text-muted">
              HSN 96100000 · Add your {hub.state} GSTIN at checkout for full input tax credit.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <MapPin className="size-4 text-primary" aria-hidden />
              <span>Most Ordered in {hub.city}</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-caption text-ink-soft">
              {hub.popularDemand.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section id="city-board-types" title={`All manufactured board & furniture lines supplied in ${hub.city}`}>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {BOARD_MANUFACTURER_TYPES.map((type) => (
            <Link
              key={type.slug}
              href={`/manufacturers/${type.slug}/${hub.slug}`}
              className="group flex flex-col justify-between gap-1 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-primary/50"
            >
              <span className="font-display text-body-sm font-bold text-ink group-hover:text-primary">
                {type.name} in {hub.city}
              </span>
              <span className="text-caption text-muted">
                {type.gstRateLabel} · HSN {type.hsnCode}
              </span>
            </Link>
          ))}
        </div>
      </Section>

      <Section id="top-products-city" title={`Popular boards shipped to ${hub.city}`}>
        <HubProductGrid products={featuredBoards} />
      </Section>

      <Section id="nearby-city-hubs" title={`Nearby supply cities in ${hub.zone}`}>
        <div className="flex flex-wrap gap-2">
          {getPeerCitiesInZone(hub, 12).map((peer) => (
            <Link
              key={peer.slug}
              href={`/boards-in/${peer.slug}`}
              className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-caption font-medium text-ink transition-colors hover:border-primary hover:text-primary"
            >
              {peer.city}, {peer.state}
            </Link>
          ))}
        </div>
      </Section>

      <Section id="city-faq" title={`${hub.city} delivery & GST FAQ`} bordered={false}>
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface px-5 sm:px-6">
          {hub.faqs.map((item) => (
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
