"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, Settings } from "lucide-react";
import { AdminRefundDialog, RefundRulesInfoBox, type RefundOrderContext, type RefundRowItem } from "@/components/admin/AdminRefundControls";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { RazorpayCredentialsCard } from "@/components/admin/RazorpayCredentialsCard";
import { ErrorLine, Loading, Pick, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { callFunction, db, downloadText, inr, toCsv, when, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { PREPAID_CANCEL_POLICY_KEY, normalizePrepaidCancellationPolicy } from "@/lib/storefront-flags";
import { useToast } from "@/state/toast";

type PaymentsTab = "overview" | "keys" | "webhooks";

export default function AdminPaymentsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<PaymentsTab>("overview");
  const [status, setStatus] = useState("");
  const [dialogTarget, setDialogTarget] = useState<{
    order: RefundOrderContext;
    pendingRefund: RefundRowItem;
    isRazorpayOrder: boolean;
    pendingTotalInr: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw === "overview" || raw === "keys" || raw === "webhooks") setTab(raw);
  }, []);

  const switchTab = (next: PaymentsTab) => {
    setTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url.toString());
    }
  };

  const q = useAdminQuery(async () => {
    const [pay, ref, evt, polRes, storeRes] = await Promise.all([
      db()
        .from("payments")
        .select("id,order_id,provider,provider_order_id,provider_payment_id,amount_inr,status,method,signature_verified,error_description,created_at,orders(id,order_number,email)")
        .order("created_at", { ascending: false })
        .limit(500),
      db()
        .from("refunds")
        .select("id,order_id,payment_id,amount_inr,reason,status,error,created_at,orders(id,order_number,email,status,payment_method,payment_status,total_inr,refunded_inr,placed_at,paid_at,cancelled_at,delivered_at)")
        .order("created_at", { ascending: false })
        .limit(200),
      db().from("payment_events").select("id,event,processed,error,received_at").order("received_at", { ascending: false }).limit(30),
      db().from("site_content").select("value").eq("key", PREPAID_CANCEL_POLICY_KEY).maybeSingle(),
      db().from("store_settings").select("return_window_days").single()
    ]);
    if (pay.error) throw new Error(pay.error.message);
    return {
      pay: (pay.data ?? []) as Json[],
      ref: (ref.data ?? []) as Json[],
      evt: (evt.data ?? []) as Json[],
      cancelPolicy: normalizePrepaidCancellationPolicy(polRes.data?.value),
      returnWindowDays: Math.max(0, Number(storeRes.data?.return_window_days ?? 7))
    };
  });

  const run = async (label: string, work: () => Promise<unknown>) => {
    try { await work(); toast.push(label, "success"); q.reload(); } catch (e) { toast.push((e as Error).message, "error"); }
  };
  const pays = (q.data?.pay ?? []).filter((p) => !status || p.status === status);
  const allRefs = q.data?.ref ?? [];
  const todo = allRefs.filter((r) => r.status !== "processed");
  const cancelPolicy = q.data?.cancelPolicy ?? normalizePrepaidCancellationPolicy(null);
  const returnWindowDays = q.data?.returnWindowDays ?? 7;

  const openRefundModal = (r: Json) => {
    const o = r.orders;
    if (!o) return;
    const isRzp = pays.some((p) => p.order_id === o.id && p.provider === "razorpay" && p.provider_payment_id);
    const pendingForOrder = allRefs
      .filter((x) => x.order_id === o.id && x.status === "pending")
      .reduce((s, x) => s + Number(x.amount_inr || 0), 0);
    setDialogTarget({
      order: {
        id: o.id,
        order_number: o.order_number,
        email: o.email,
        status: o.status,
        payment_method: o.payment_method,
        payment_status: o.payment_status,
        placed_at: o.placed_at,
        paid_at: o.paid_at,
        cancelled_at: o.cancelled_at,
        delivered_at: o.delivered_at,
        total_inr: Number(o.total_inr ?? 0),
        refunded_inr: Number(o.refunded_inr ?? 0),
        pendingRefundInr: pendingForOrder
      },
      pendingRefund: {
        id: r.id,
        amount_inr: Number(r.amount_inr ?? 0),
        reason: String(r.reason ?? ""),
        status: r.status,
        error: r.error
      },
      isRazorpayOrder: isRzp || o.payment_method === "razorpay",
      pendingTotalInr: pendingForOrder
    });
  };

  return (
    <>
      <AdminPageHeader
        title="Payments & Razorpay Keys"
        lede="Manage transactions, refunds, and TOTP-protected Razorpay credentials."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Payments" }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line/80 hover:!bg-subtle"
              onClick={() => switchTab("keys")}
            >
              <KeyRound className="size-3.5" aria-hidden />
              Razorpay Keys
            </Button>
            <Link
              href="/admin/settings?tab=cancel"
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3.5 text-caption font-medium text-ink ring-1 ring-line/80 hover:bg-subtle"
            >
              <Settings className="size-3.5" aria-hidden />
              Refund Rules
            </Link>
            <Button size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair" onClick={() => downloadText("payments.csv", toCsv(pays.map((p) => ({ date: p.created_at, order: p.orders?.order_number, email: p.orders?.email, provider: p.provider, payment_id: p.provider_payment_id, razorpay_order: p.provider_order_id, method: p.method, amount: p.amount_inr, status: p.status }))))}>Export CSV</Button>
          </div>
        }
      />

      <div className="mb-5 flex w-fit flex-wrap gap-1.5 rounded-full bg-surface p-1.5 ring-1 ring-line/80" role="tablist">
        {(
          [
            ["overview", todo.length > 0 ? `Payments & Refunds (${todo.length})` : "Payments & Refunds"],
            ["keys", "Razorpay Keys (TOTP)"],
            ["webhooks", "Webhooks"]
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => switchTab(id)}
            className={classNames(
              "h-9 rounded-full px-4 text-caption font-medium transition-colors",
              tab === id ? "bg-ink text-surface" : "text-ink-soft hover:bg-subtle hover:text-ink"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "keys" ? (
        <RazorpayCredentialsCard />
      ) : (
        <>
          {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}
          {q.loading && !q.data ? <Loading what="Loading payments" /> : tab === "webhooks" ? (
            <Section title="Recent Razorpay webhook notifications">
              <SimpleTable head={["Received", "Event", "Handled"]} empty="None yet." rows={(q.data?.evt ?? []).map((e) => [when(e.received_at), e.event, e.processed ? "Yes" : e.error ? `No: ${e.error}` : "Pending"])} />
            </Section>
          ) : (
            <div className="flex flex-col gap-4">
              <RefundRulesInfoBox cancelPolicy={cancelPolicy} returnWindowDays={returnWindowDays} compact />

              {todo.length > 0 && (
                <Section title={`Pending refunds (${todo.length})`}>
                  <SimpleTable
                    head={["Order", "Amount", "Reason", "Status", ""]}
                    rows={todo.map((r) => [
                      <Link key="o" href={`/admin/orders/${r.orders?.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{r.orders?.order_number}</Link>,
                      inr(r.amount_inr), r.reason,
                      <div key="s"><Pill tone={statusTone(r.status)}>{r.status}</Pill>{r.error && <div className="text-caption text-red-700">{r.error}</div>}</div>,
                      <div key="a" className="flex flex-wrap gap-2">
                        <Button size="sm" className="rounded-full" onClick={() => openRefundModal(r)}>Process Refund</Button>
                        <Button size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair" onClick={() => void run("Refund sent to Razorpay", () => callFunction("admin-refund", { refund_id: r.id }))}>Quick Razorpay</Button>
                      </div>
                    ])}
                  />
                </Section>
              )}
              <Section title="Payments" aside={<div className="w-44"><Pick label="" value={status} onChange={setStatus} options={[["", "All"], ["captured", "Captured"], ["failed", "Failed"], ["created", "Started"], ["refunded", "Refunded"], ["partially_refunded", "Part refunded"]]} /></div>}>
                <SimpleTable
                  head={["When", "Order", "Provider", "Payment id", "Method", "Amount", "Status"]}
                  empty="No payments yet."
                  rows={pays.map((p) => [
                    when(p.created_at),
                    <Link key="o" href={`/admin/orders/${p.orders?.id}`} className="text-primary underline-offset-4 hover:underline">{p.orders?.order_number}</Link>,
                    p.provider,
                    <span key="i" className="break-all text-caption">{p.provider_payment_id ?? p.provider_order_id}</span>,
                    p.method ?? "",
                    inr(p.amount_inr),
                    <div key="s"><Pill tone={statusTone(p.status)}>{p.status.replace(/_/g, " ")}</Pill>{p.error_description && <div className="text-caption text-red-700">{p.error_description}</div>}</div>
                  ])}
                />
              </Section>
            </div>
          )}
        </>
      )}

      <AdminRefundDialog
        open={dialogTarget !== null}
        onClose={() => setDialogTarget(null)}
        mode="process"
        order={dialogTarget?.order ?? null}
        pendingRefund={dialogTarget?.pendingRefund ?? null}
        pendingTotalInr={dialogTarget?.pendingTotalInr ?? 0}
        isRazorpayOrder={dialogTarget?.isRazorpayOrder ?? false}
        cancelPolicy={cancelPolicy}
        returnWindowDays={returnWindowDays}
        onSuccess={(msg) => {
          toast.push(msg, "success");
          q.reload();
        }}
      />
    </>
  );
}
