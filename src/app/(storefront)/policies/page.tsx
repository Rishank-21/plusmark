import type { Metadata } from "next";
import { LivePoliciesIndex } from "@/components/static/LivePolicyView";
import { ensureStorefrontPolicies } from "@/lib/backend/server";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Policies",
  path: "/policies",
  description: "Plusmark free shipping timelines, 7-day replacement & cancellation rules, privacy policy and terms of sale."
});

export default async function PoliciesPage() {
  const initialMap = await ensureStorefrontPolicies();
  return <LivePoliciesIndex initialMap={initialMap} />;
}
