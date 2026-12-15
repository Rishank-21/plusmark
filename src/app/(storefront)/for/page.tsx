import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader, Section } from "@/components/static/Editorial";
import { USE_CASE_HUBS } from "@/lib/seo-use-cases";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Shop Boards by Application — Kids, Schools, Coaching, Offices & Factories",
  path: "/for",
  description:
    "Explore Plusmark whiteboards, ceramic boards, green chalkboards, notice boards, easel stands and school benches curated by real application and room size.",
  keywords: USE_CASE_HUBS.flatMap((h) => h.keywords.slice(0, 3))
});

export default function UseCaseDirectoryPage() {
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Boards by Application", path: "/for" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Boards by Application" }]}
        title="Find the right board for kids, classrooms, coaching or offices"
        lead="Not sure which Plusmark series name fits your wall? Browse by real room setting, surface performance, and standard Indian sizes."
      />
      <Section id="use-cases" title="Choose your setup" bordered={false}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {USE_CASE_HUBS.map((hub) => (
            <Link
              key={hub.slug}
              href={`/for/${hub.slug}`}
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-6 transition-colors hover:border-primary/50"
            >
              <div className="flex flex-col gap-2">
                <span className="w-fit rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                  {hub.badge}
                </span>
                <h2 className="font-display text-h3 font-bold text-ink group-hover:text-primary">
                  {hub.title}
                </h2>
                <p className="text-body-sm leading-relaxed text-muted">{hub.lead}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
                View recommended boards <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}
