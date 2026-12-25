import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LivePolicyDetail } from "@/components/static/LivePolicyView";
import { ensureStorefrontPolicies } from "@/lib/backend/server";
import { POLICY_SLUGS, getPolicyBySlug, type PolicySlug } from "@/lib/storefront-policies";
import { pageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return POLICY_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = (await params).slug;
  const map = await ensureStorefrontPolicies();
  const policy = getPolicyBySlug(slug, map);
  return policy
    ? pageMetadata({
        title: policy.title,
        path: `/policies/${policy.slug}`,
        description: policy.summary
      })
    : {};
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  if (!POLICY_SLUGS.includes(slug as PolicySlug)) notFound();
  const initialMap = await ensureStorefrontPolicies();
  return <LivePolicyDetail slug={slug as PolicySlug} initialMap={initialMap} />;
}
