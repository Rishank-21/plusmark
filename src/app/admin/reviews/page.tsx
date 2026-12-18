"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { ErrorLine, Loading, Pick, Pill, Section, statusTone } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { when } from "@/lib/backend/admin";
import { productPath } from "@/lib/product-urls";
import { listAllReviews, moderateReview, type ProductReview } from "@/lib/supabase/reviews";
import { useToast } from "@/state/toast";

const FLAG_TEXT: Record<string, string> = {
  duplicate_text: "Same text as another customer's review",
  contains_link: "Contains a link or email",
  contains_phone: "Contains a phone number",
  promotional: "Sounds promotional",
  repeated_chars: "Repeated characters",
  shouting: "Mostly capital letters",
  very_short_extreme: "Very short 1 or 5 star",
  review_burst: "Many reviews in one day",
  shared_network_burst: "Several accounts from one network",
  returned_but_praised: "Item was returned but rated high"
};

export default function AdminReviewsPage() {
  const toast = useToast();
  const [status, setStatus] = useState<"pending" | "published" | "rejected" | "">("pending");
  const q = useAdminQuery(() => listAllReviews(200, status === "" ? null : status));

  useEffect(() => {
    q.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const decide = async (r: ProductReview, next: "published" | "rejected") => {
    try { await moderateReview(r.id, next); toast.push(next === "published" ? "Review published." : "Review rejected.", "success"); q.reload(); }
    catch (e) { toast.push((e as Error).message, "error"); }
  };

  return (
    <>
      <AdminPageHeader
        title="Reviews"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Reviews" }]}
      />
      <div className="mb-4 max-w-xs rounded-2xl bg-subtle/50 p-3.5"><Pick label="Filter" value={status} onChange={(v) => setStatus(v as typeof status)} options={[["pending", "Pending"], ["published", "Published"], ["rejected", "Rejected"], ["", "All"]]} /></div>
      {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}
      {q.loading && !q.data ? <Loading what="Loading reviews" /> : (q.data ?? []).length === 0 ? <Section title="No reviews"><p className="text-body-sm text-muted">Nothing here yet.</p></Section> : (
        <div className="flex flex-col gap-3">
          {(q.data ?? []).map((r) => (
            <article key={r.id} className="rounded-2xl bg-subtle/50 p-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex" aria-label={`${r.rating} stars`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} className={`size-4 ${i < r.rating ? "fill-amber-400 text-amber-400" : "text-muted/30"}`} aria-hidden />)}</span>
                <span className="font-semibold">{r.title}</span>
                <Pill tone={statusTone(r.status ?? "")}>{r.status}</Pill>
                {r.verifiedPurchase && <Pill tone="green">Verified</Pill>}
                {(r.fraudScore ?? 0) > 0 && <Pill tone={(r.fraudScore ?? 0) >= 60 ? "red" : "amber"}>Risk {r.fraudScore}</Pill>}
              </div>
              <p className="py-2 text-body-sm">{r.body}</p>
              <p className="text-caption text-muted">
                {r.authorName} · <Link href={productPath(r.productSlug)} className="underline underline-offset-4">{r.productName}</Link> · {when(r.createdAt)}
              </p>
              {(r.fraudFlags ?? []).length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2 text-caption">{(r.fraudFlags ?? []).map((f) => <li key={f} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-900">{FLAG_TEXT[f] ?? f}</li>)}</ul>
              )}
              <div className="mt-3 flex gap-2">
                {r.status !== "published" && <Button size="sm" className="rounded-full" onClick={() => void decide(r, "published")}>Publish</Button>}
                {r.status !== "rejected" && <Button size="sm" variant="danger" className="rounded-full" onClick={() => void decide(r, "rejected")}>Reject</Button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
