"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { PageHeader, Prose, Section } from "@/components/static/Editorial";
import { DraftPolicyNotice, PolicySection, PolicyStatusPanel } from "@/components/static/Policy";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  STOREFRONT_POLICIES_KEY,
  formatPolicyUpdatedAt,
  normalizeStorefrontPolicies,
  policiesListFromMap,
  type PolicyDefinition,
  type PolicySlug,
  type StorefrontPoliciesMap
} from "@/lib/storefront-policies";

function useLivePolicies(initialMap: StorefrontPoliciesMap) {
  const [map, setMap] = useState<StorefrontPoliciesMap>(initialMap);

  useEffect(() => {
    setMap(initialMap);
  }, [initialMap]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let alive = true;
    void supabase
      .from("site_content")
      .select("value")
      .eq("key", STOREFRONT_POLICIES_KEY)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive || error || !data?.value) return;
        setMap(normalizeStorefrontPolicies(data.value));
      });
    return () => {
      alive = false;
    };
  }, []);

  return map;
}

export function LivePolicyDetail({
  slug,
  initialMap
}: {
  slug: PolicySlug;
  initialMap: StorefrontPoliciesMap;
}) {
  const map = useLivePolicies(initialMap);
  const policy: PolicyDefinition = map[slug];
  const updatedLabel = formatPolicyUpdatedAt(policy.updatedAt);

  return (
    <>
      <PageHeader
        compact
        trail={[
          { label: "Home", href: "/" },
          { label: "Policies", href: "/policies" },
          { label: policy.title }
        ]}
        title={policy.title}
        lead={policy.summary}
      />
      <Section id="policy-status" title="Key highlights" narrow>
        <div className="flex flex-col gap-6">
          {updatedLabel && (
            <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1 font-medium text-ink">
                <Clock className="size-3.5 text-muted" aria-hidden />
                Last updated: {updatedLabel}
              </span>
            </div>
          )}
          <DraftPolicyNotice page={policy.title} />
          {policy.confirmed.length > 0 && <PolicyStatusPanel confirmed={policy.confirmed} />}
          <div className="flex flex-col gap-8">
            {policy.sections.map((section, index) => (
              <PolicySection
                key={`${section.title}-${index}`}
                id={`policy-section-${index + 1}`}
                number={String(index + 1).padStart(2, "0")}
                title={section.title}
              >
                <Prose>
                  {section.paragraphs?.map((paragraph, pIdx) => (
                    <p key={pIdx}>{paragraph}</p>
                  ))}
                  {section.bullets && section.bullets.length > 0 && (
                    <ul>
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </Prose>
              </PolicySection>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}

export function LivePoliciesIndex({ initialMap }: { initialMap: StorefrontPoliciesMap }) {
  const map = useLivePolicies(initialMap);
  const list = policiesListFromMap(map);

  return (
    <>
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Policies" }]}
        title="Storefront policies"
        lead="Free shipping timelines, 7-day replacement & cancellation rules, privacy policy and terms for orders from our Ahmedabad works."
      />
      <Section id="policy-index" title="Read our policies">
        <div className="mb-8">
          <DraftPolicyNotice page="The policy index" />
        </div>
        <ul className="grid gap-px overflow-hidden rounded-sm border border-line bg-hair md:grid-cols-2">
          {list.map((policy) => {
            const updatedLabel = formatPolicyUpdatedAt(policy.updatedAt);
            return (
              <li key={policy.slug} className="bg-surface">
                <Link
                  href={`/policies/${policy.slug}`}
                  className="group flex h-full min-h-52 flex-col p-6 hover:bg-subtle/35"
                >
                  <div className="flex items-start justify-between gap-4">
                    <h2 className="font-display text-h3">{policy.title}</h2>
                    <ArrowUpRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </div>
                  <p className="pt-3 text-body-sm leading-relaxed text-muted">{policy.summary}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-5 text-caption">
                    <span className="font-medium text-ink">Read policy</span>
                    {updatedLabel && <span className="text-muted">Updated {updatedLabel}</span>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}
