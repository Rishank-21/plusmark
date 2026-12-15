import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { PageHeader, Section } from "@/components/static/Editorial";
import { SEO_GUIDES } from "@/lib/seo-guides";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Buying Guides & Blog — Whiteboards, Ceramic, Chalkboards & School Benches",
  path: "/guides",
  description:
    "Plusmark buyer guides on whiteboard sizes, ceramic vs melamine surfaces, green chalkboards, kids boards, lockable society notice cabinets & school furniture.",
  keywords: SEO_GUIDES.flatMap((g) => g.keywords.slice(0, 2))
});

export default function GuidesIndexPage() {
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Buying Guides & Blog", path: "/guides" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Guides & Blog" }]}
        title="Plusmark Buying Guides & Display Knowledge Base"
        lead="Practical comparisons on board surfaces, sizing charts, maintenance, stands, lockable notice cabinets and institutional school supply across India."
      />
      <Section id="guides-list" title="All articles" bordered={false}>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {SEO_GUIDES.map((guide) => (
            <Link
              key={guide.slug}
              href={`/guides/${guide.slug}`}
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-6 transition-colors hover:border-primary/50"
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 text-caption text-muted">
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
                    <BookOpen className="size-3.5" aria-hidden />
                    {guide.category}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden />
                    {guide.readMinutes} min
                  </span>
                </div>
                <h2 className="font-display text-h3 font-bold leading-snug text-ink group-hover:text-primary">
                  {guide.title}
                </h2>
                <p className="text-body-sm leading-relaxed text-muted">{guide.summary}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
                Read full guide <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}
