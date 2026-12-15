import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader, Section } from "@/components/static/Editorial";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { COLOR_VARIANT_HUBS } from "@/lib/seo-colors";

export const metadata: Metadata = pageMetadata({
  title: "Shop Notice & Writing Boards by Colour — Blue, Green, Maroon, Red, Navy & Grey",
  path: "/colors",
  description:
    "Browse Plusmark velvet pin-up notice boards, lockable ADC cabinets, and matte green chalkboards by cloth & surface colour across every size and series.",
  keywords: COLOR_VARIANT_HUBS.flatMap((c) => c.keywords.slice(0, 2))
});

export default function ColorDirectoryPage() {
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Colours & Finishes", path: "/colors" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Colours" }]}
        title="Shop notice boards & writing surfaces by colour"
        lead="Match your apartment lobby, school corridor, office brand theme, or classroom lighting cleanly across velvet cloth softboards and matte chalk surfaces."
      />
      <Section id="color-grid" title="Available Plusmark colours" bordered={false}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {COLOR_VARIANT_HUBS.map((hub) => (
            <Link
              key={hub.slug}
              href={`/colors/${hub.slug}`}
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-6 transition-colors hover:border-primary/50"
            >
              <div>
                <div className="flex items-center gap-3">
                  <span
                    className="size-8 shrink-0 rounded-full border border-black/15 shadow-sm"
                    style={{ backgroundColor: hub.hex }}
                    aria-hidden
                  />
                  <div>
                    <h2 className="font-display text-h3 font-bold text-ink group-hover:text-primary">
                      {hub.name}
                    </h2>
                    <p className="text-caption text-muted">{hub.finishType}</p>
                  </div>
                </div>
                <p className="mt-3 text-body-sm leading-relaxed text-ink-soft">{hub.contrastNote}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
                Browse {hub.name} boards <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}
