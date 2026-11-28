import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeader, Section } from "@/components/static/Editorial";
import { DraftPolicyNotice } from "@/components/static/Policy";
import { policies } from "@/components/static/policy-data";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Policies",
  path: "/policies",
  description: "Plusmark shipping, returns, privacy and terms of sale for boards and furniture ordered online across India."
});

export default function PoliciesPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Home", href: "/" }, { label: "Policies" }]} title="Storefront policies" lead="Dispatch, return eligibility, privacy and commercial terms for online orders built and shipped from our Ahmedabad works." />
      <Section id="policy-index" title="Read our policies">
        <div className="mb-8"><DraftPolicyNotice page="The policy index" /></div>
        <ul className="grid gap-px overflow-hidden rounded-sm border border-line bg-hair md:grid-cols-2">
          {policies.map((policy) => (
            <li key={policy.slug} className="bg-surface">
              <Link href={`/policies/${policy.slug}`} className="group flex h-full min-h-52 flex-col p-6 hover:bg-subtle/35">
                <div className="flex items-start justify-between gap-4"><h2 className="font-display text-h3">{policy.title}</h2><ArrowUpRight className="size-4 text-muted" aria-hidden /></div>
                <p className="pt-3 text-body-sm leading-relaxed text-muted">{policy.summary}</p>
                <span className="mt-auto pt-5 text-caption font-medium text-ink">Read policy</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
