import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Ruler } from "lucide-react";
import { PageHeader, Section } from "@/components/static/Editorial";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { SIZE_VARIANT_HUBS } from "@/lib/seo-sizes";

export const metadata: Metadata = pageMetadata({
  title: "Shop Boards by Size — 1x1 ft up to 4x8 ft (With CM & Price Comparison)",
  path: "/sizes",
  description:
    "Compare Plusmark writing boards, ceramic boards, green chalkboards & notice boards across 13 standard Indian sizes (1x1 ft, 1.5x2 ft, 2x3 ft, 3x4 ft, 4x6 ft, 4x8 ft).",
  keywords: SIZE_VARIANT_HUBS.flatMap((s) => s.keywords.slice(0, 2))
});

export default function SizeDirectoryPage() {
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Shop by Size", path: "/sizes" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Shop by Size" }]}
        title="Compare boards & prices by exact room size"
        lead="Pick any size below to compare every Eco, Deluxe, Metallic, Magnetic, Ceramic, Chalkboard & Notice Board built in that exact footprint."
      />
      <Section id="size-grid" title="13 Standard Indian Board Sizes" bordered={false}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SIZE_VARIANT_HUBS.map((hub) => (
            <Link
              key={hub.slug}
              href={`/sizes/${hub.slug}`}
              className="group flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-primary/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-primary">
                    <Ruler className="size-3.5" aria-hidden />
                    {hub.cmLabel}
                  </span>
                  <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted">
                    {hub.sqFt} sq.ft · {hub.viewingDistance}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-h3 font-bold text-ink group-hover:text-primary">
                  {hub.label}
                </h2>
                <p className="mt-1 text-caption text-muted">{hub.altLabels.slice(0, 2).join(" · ")}</p>
                <p className="mt-2 text-body-sm leading-relaxed text-ink-soft">{hub.idealRoom}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 pt-1 text-caption font-semibold text-ink">
                Compare prices in {hub.label} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}
