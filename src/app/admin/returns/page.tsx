"use client";

import { useState } from "react";
import Link from "next/link";
import { Settings } from "lucide-react";
import { RefundRulesInfoBox } from "@/components/admin/AdminRefundControls";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { ErrorLine, Loading, Pick, Pill, SimpleTable, statusTone } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { db, inr, when, type Json } from "@/lib/backend/admin";
import { PREPAID_CANCEL_POLICY_KEY, normalizePrepaidCancellationPolicy } from "@/lib/storefront-flags";

export default function AdminReturnsPage() {
  const [status, setStatus] = useState("open");
  const q = useAdminQuery(async () => {
    const [{ data, error }, { data: polRow }, { data: storeRow }] = await Promise.all([
      db()
        .from("returns")
        .select("id,return_number,status,reason,reason_code,resolution,refund_inr,created_at,orders(id,order_number,email,customer_name),return_items(quantity)")
        .order("created_at", { ascending: false })
        .limit(500),
      db().from("site_content").select("value").eq("key", PREPAID_CANCEL_POLICY_KEY).maybeSingle(),
      db().from("store_settings").select("return_window_days").single()
    ]);
    if (error) throw new Error(error.message);
    return {
      rows: (data ?? []) as Json[],
      cancelPolicy: normalizePrepaidCancellationPolicy(polRow?.value),
      returnWindowDays: Math.max(0, Number(storeRow?.return_window_days ?? 7))
    };
  });
  const open = ["requested", "approved", "pickup_scheduled", "received"];
  const rows = (q.data?.rows ?? []).filter((r) => status === "all" || (status === "open" ? open.includes(r.status) : r.status === status));
  return (
    <>
      <AdminPageHeader
        title="Returns"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Returns" }]}
        actions={
          <Link
            href="/admin/settings?tab=cancel"
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3.5 text-caption font-medium text-ink ring-1 ring-line/80 hover:bg-subtle"
          >
            <Settings className="size-3.5" aria-hidden />
            Return &amp; Refund Settings
          </Link>
        }
      />
      {q.data && (
        <div className="mb-4">
          <RefundRulesInfoBox cancelPolicy={q.data.cancelPolicy} returnWindowDays={q.data.returnWindowDays} compact />
        </div>
      )}
      <div className="mb-4 max-w-xs rounded-2xl bg-subtle/50 p-3.5">
        <Pick label="Filter" value={status} onChange={setStatus} options={[["open", "Open"], ["requested", "Requested"], ["received", "Received"], ["refunded", "Refunded"], ["rejected", "Rejected"], ["all", "All"]]} />
      </div>
      {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}
      {q.loading && !q.data ? <Loading what="Loading returns" /> : (
        <div className="rounded-2xl bg-subtle/50 p-2">
          <SimpleTable
            head={["Return", "Order", "Customer", "Reason", "Units", "Resolution", "Status", "Refund"]}
            empty="No returns in this list."
            rows={rows.map((r) => [
              <div key="n"><span className="font-medium">{r.return_number}</span><div className="text-caption text-muted">{when(r.created_at)}</div></div>,
              <Link key="o" href={`/admin/orders/${r.orders?.id}`} className="text-primary underline-offset-4 hover:underline">{r.orders?.order_number}</Link>,
              <div key="c">{r.orders?.customer_name || "—"}<div className="text-caption text-muted">{r.orders?.email}</div></div>,
              <span key="r" className="line-clamp-2 max-w-xs">{r.reason}</span>,
              (r.return_items ?? []).reduce((s: number, i: Json) => s + i.quantity, 0),
              r.resolution,
              <Pill key="s" tone={statusTone(r.status)}>{r.status.replace(/_/g, " ")}</Pill>,
              r.refund_inr ? inr(r.refund_inr) : ""
            ])}
          />
        </div>
      )}
    </>
  );
}
