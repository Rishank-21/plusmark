import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CheckCircle2, FileText, MapPin, Truck } from "lucide-react";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { PageHeader, Section } from "@/components/static/Editorial";
import { products } from "@/lib/catalog";
import { formatInr } from "@/lib/format";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, getCitySupplyHub, getPeerCitiesInZone } from "@/lib/seo-cities";
import {
  BOARD_MANUFACTURER_TYPES,
  buildManufacturerCityCopy,
  getManufacturerType,
  summarizeTypeCatalog
} from "@/lib/seo-manufacturers";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const dynamicParams = false;

export function generateStaticParams() {
  return BOARD_MANUFACTURER_TYPES.flatMap((t) =>
    CITY_SUPPLY_HUBS.map((c) => ({
      type: t.slug,
      city: c.slug
    }))
  );
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ type: string; city: string }>;
}): Promise<Metadata> {
  const { type: typeSlug, city: citySlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  const cityHub = getCitySupplyHub(citySlug);
  if (!boardType || !cityHub) return {};

  const matched = products.filter((p) => p.published && boardType.matchesProduct(p));
  const copy = buildManufacturerCityCopy(boardType, cityHub, summarizeTypeCatalog(matched));

  return pageMetadata({
    title: copy.seoTitle,
    path: `/manufacturers/${boardType.slug}/${cityHub.slug}`,
    description: copy.seoDescription,
    keywords: copy.keywords
  });
}

export default async function ManufacturerCityPage({
  params
}: {
  params: Promise<{ type: string; city: string }>;
}) {
  await ensureLiveCatalog();
  const { type: typeSlug, city: citySlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  const cityHub = getCitySupplyHub(citySlug);
  if (!boardType || !cityHub) notFound();

  const matchedProducts = products
    .filter((p) => p.published && boardType.matchesProduct(p))
    .sort(compareShowcaseProducts);
  const stats = summarizeTypeCatalog(matchedProducts);
  const copy = buildManufacturerCityCopy(boardType, cityHub, stats);

  const peerCities = getPeerCitiesInZone(cityHub, 10);
  const otherTypes = BOARD_MANUFACTURER_TYPES.filter((t) => t.slug !== boardType.slug);

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Manufacturers", path: "/manufacturers" },
    { name: boardType.name, path: `/manufacturers/${boardType.slug}` },
    { name: cityHub.city, path: `/manufacturers/${boardType.slug}/${cityHub.slug}` }
  ]);
  const faqSchema = faqJsonLd(copy.faqs);
  const itemListSchema = buildItemListJsonLd({
    name: copy.headline,
    path: `/manufacturers/${boardType.slug}/${cityHub.slug}`,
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
          { label: boardType.shortLabel, href: `/manufacturers/${boardType.slug}` },
          { label: cityHub.city }
        ]}
        title={copy.headline}
        lead={copy.subLead}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/shop/${boardType.categorySlug}`}
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Order {boardType.shortLabel} to {cityHub.city}
            </Link>
            <Link
              href="/contact"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Bulk &amp; Institutional Quote
            </Link>
          </div>
        }
      />

      <Section id="city-specs" title={`${boardType.name} supply & engineering in ${cityHub.city}`}>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <Truck className="size-4 text-primary" aria-hidden />
              <span>Dispatch &amp; Packaging</span>
            </div>
            <p className="mt-2 font-display text-body font-bold text-ink">{cityHub.dispatchWindow}</p>
            <p className="mt-1.5 text-caption leading-relaxed text-muted">{copy.freightNote}</p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <FileText className="size-4 text-primary" aria-hidden />
              <span>GST Billing &amp; Factory Pricing</span>
            </div>
            <p className="mt-2 font-display text-body font-bold text-ink">
              {stats.minPriceInr !== null ? `From ${formatInr(stats.minPriceInr)}` : "Factory Direct"}
              {stats.maxPriceInr !== null && stats.maxPriceInr > (stats.minPriceInr ?? 0)
                ? ` – ${formatInr(stats.maxPriceInr)}`
                : ""}
            </p>
            <p className="mt-1.5 text-caption leading-relaxed text-muted">
              {copy.billingSummary}. Enter your {cityHub.state} GSTIN at checkout for input credit.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-muted">
              <Building2 className="size-4 text-primary" aria-hidden />
              <span>Key Buyers in {cityHub.city}</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-caption text-ink-soft">
              {boardType.typicalBuyers.map((buyer) => (
                <li key={buyer} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                  <span>{buyer}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-surface p-5">
          <p className="text-caption font-semibold uppercase tracking-wider text-muted">
            Factory Quality &amp; Material Highlights
          </p>
          <p className="mt-1.5 text-body-sm text-ink">{boardType.surfaceSpec}</p>
          <p className="mt-1 text-caption text-muted">Frame: {boardType.frameSpec}</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-3">
            {boardType.engineeringChecklist.map((pt) => (
              <li key={pt} className="flex items-start gap-1.5 text-caption text-ink-soft">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="city-type-products" title={`Order ${boardType.pluralName.toLowerCase()} for ${cityHub.city} (${matchedProducts.length})`}>
        <HubProductGrid products={matchedProducts} />
      </Section>

      <Section id="cross-links" title={`Explore more boards in ${cityHub.city} & nearby hubs`}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <h3 className="font-display text-body font-bold text-ink">
              Other boards &amp; equipment supplied to {cityHub.city}
            </h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {otherTypes.map((ot) => (
                <Link
                  key={ot.slug}
                  href={`/manufacturers/${ot.slug}/${cityHub.slug}`}
                  className="rounded-full border border-line bg-page px-3 py-1 text-caption font-medium text-ink transition-colors hover:border-primary hover:text-primary"
                >
                  {ot.shortLabel} in {cityHub.city}
                </Link>
              ))}
              <Link
                href={`/boards-in/${cityHub.slug}`}
                className="rounded-full bg-subtle px-3 py-1 text-caption font-semibold text-primary hover:underline"
              >
                All {cityHub.city} Boards Hub →
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <h3 className="flex items-center gap-1.5 font-display text-body font-bold text-ink">
              <MapPin className="size-4 text-primary" aria-hidden />
              <span>
                {boardType.shortLabel} across {cityHub.zone} &amp; Metros
              </span>
            </h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {peerCities.map((pc) => (
                <Link
                  key={pc.slug}
                  href={`/manufacturers/${boardType.slug}/${pc.slug}`}
                  className="rounded-full border border-line bg-page px-3 py-1 text-caption font-medium text-ink transition-colors hover:border-primary hover:text-primary"
                >
                  {boardType.shortLabel} in {pc.city}
                </Link>
              ))}
              <Link
                href={`/manufacturers/${boardType.slug}`}
                className="rounded-full bg-subtle px-3 py-1 text-caption font-semibold text-primary hover:underline"
              >
                All {CITY_SUPPLY_HUBS.length} Cities →
              </Link>
            </div>
          </div>
        </div>
      </Section>

      <Section id="city-type-faq" title={`${boardType.name} delivery & GST FAQ — ${cityHub.city}`} bordered={false}>
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface px-5 sm:px-6">
          {copy.faqs.map((item) => (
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
