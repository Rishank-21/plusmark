"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/Metrics";
import {
  AdminOrderItemsCell,
  type OrderItemLineData,
  type OrderProductMetaData
} from "@/components/admin/OrderItemSpecs";
import { Check, ErrorLine, Input, Loading, Pick, Pill, SimpleTable, statusTone } from "@/components/admin/kit";
import { describeFulfilmentStatus } from "@/components/admin/FulfilmentAutomationFields";
import { Button } from "@/components/ui/Button";
import { db, downloadText, inr, rpc, toCsv, when } from "@/lib/backend/admin";

const STATUSES = ["placed", "payment_pending", "payment_failed", "confirmed", "processing", "dispatched", "delivered", "cancelled", "return_requested", "refund_processing", "refunded"];
const PAGE = 25;

interface Row {
  id: string;
  order_number: string;
  placed_at: string;
  status: string;
  payment_status: string;
  payment_method: string;
  email: string;
  phone: string;
  customer_name: string | null;
  total_inr: number;
  coupon_code: string | null;
  state: string;
  city: string;
  needs_attention: string | null;
  units: number;
  items: string;
  is_guest: boolean;
  fulfilment_mode?: string;
  auto_dispatch_eligible_at?: string | null;
  auto_dispatch_state?: string;
  auto_dispatch_error?: string | null;
  shipments: { carrier: string; tracking: string; status: string }[] | null;
}

function Orders() {
  const params = useSearchParams();
  const [f, setF] = useState<Record<string, string>>({
    search: "",
    status: params.get("status") ?? "",
    payment_status: "",
    payment_method: "",
    fulfilment_mode: "",
    auto_dispatch_state: "",
    date_from: "",
    date_to: "",
    state: "",
    coupon: "",
    customer_type: "",
    min_total: "",
    max_total: "",
    shipment: "",
    attention: params.get("attention") ?? ""
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; rows: Row[] } | null>(null);
  const [itemsByOrder, setItemsByOrder] = useState<Map<string, OrderItemLineData[]>>(() => new Map());
  const [metaByProduct, setMetaByProduct] = useState<Map<string, OrderProductMetaData>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const filters = useCallback(
    (offset: number, limit: number) => {
      const out: Record<string, unknown> = { limit, offset };
      if (f.search.trim()) out.search = f.search.trim();
      if (f.status) out.status = [f.status];
      if (f.payment_status) out.payment_status = [f.payment_status];
      if (f.payment_method) out.payment_method = f.payment_method;
      if (f.fulfilment_mode) out.fulfilment_mode = f.fulfilment_mode;
      if (f.auto_dispatch_state) out.auto_dispatch_state = f.auto_dispatch_state;
      if (f.date_from) out.date_from = new Date(`${f.date_from}T00:00:00+05:30`).toISOString();
      if (f.date_to) out.date_to = new Date(new Date(`${f.date_to}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();
      if (f.state.trim()) out.state = f.state.trim();
      if (f.coupon.trim()) out.coupon = f.coupon.trim();
      if (f.customer_type) out.customer_type = f.customer_type;
      if (f.min_total) out.min_total = Number(f.min_total);
      if (f.max_total) out.max_total = Number(f.max_total);
      if (f.shipment === "none") out.no_tracking = true;
      if (f.attention) out.needs_attention = true;
      return out;
    },
    [f]
  );

  useEffect(() => {
    setPage(0);
  }, [f]);

  const hasWaitingDispatch = (data?.rows ?? []).some((r) => r.auto_dispatch_state === "waiting_window");
  useEffect(() => {
    if (!hasWaitingDispatch) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasWaitingDispatch]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      rpc<{ total: number; rows: Row[] }>("admin_list_orders", { p_filters: filters(page * PAGE, PAGE) })
        .then(async (r) => {
          if (!alive) return;
          setData(r);
          setError(null);
          const orderIds = r.rows.map((row) => row.id);
          if (orderIds.length === 0) {
            setItemsByOrder(new Map());
            return;
          }
          try {
            const client = db();
            const { data: orderItems } = await client
              .from("order_items")
              .select("id,order_id,product_id,name,slug,sku,hsn_code,variant_label,options,image,quantity")
              .in("order_id", orderIds)
              .order("name");
            if (!alive) return;

            const grouped = new Map<string, OrderItemLineData[]>();
            const prodIds = new Set<string>();
            for (const item of (orderItems ?? []) as unknown as OrderItemLineData[]) {
              if (item.order_id) {
                const list = grouped.get(item.order_id) ?? [];
                list.push(item);
                grouped.set(item.order_id, list);
              }
              if (item.product_id) prodIds.add(item.product_id);
            }
            setItemsByOrder(grouped);

            if (prodIds.size > 0) {
              const [{ data: prods }, { data: sers }] = await Promise.all([
                client
                  .from("products")
                  .select("id,slug,frame,surface,corners,board_type,magnetic,double_sided,series_id,tags")
                  .in("id", Array.from(prodIds)),
                client.from("series").select("id,name")
              ]);
              if (!alive) return;
              const serMap = new Map(((sers ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
              const pMap = new Map<string, OrderProductMetaData>();
              for (const p of (prods ?? []) as unknown as OrderProductMetaData[]) {
                const enriched = { ...p, series_name: p.series_id ? serMap.get(p.series_id) ?? null : null };
                pMap.set(p.id, enriched);
                if (p.slug) pMap.set(p.slug, enriched);
              }
              setMetaByProduct(pMap);
            }
          } catch {
            /* keep list rows functional even if detail enrichment fails */
          }
        })
        .catch((e: Error) => alive && setError(e.message))
        .finally(() => alive && setLoading(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [filters, page]);

  const exportCsv = async () => {
    const all: Row[] = [];
    for (let offset = 0; offset < 5000; offset += 200) {
      const chunk = await rpc<{ rows: Row[]; total: number }>("admin_list_orders", { p_filters: filters(offset, 200) });
      all.push(...chunk.rows);
      if (all.length >= chunk.total) break;
    }
    downloadText(
      `orders-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(all.map((o) => ({ ...o, shipments: (o.shipments ?? []).map((s) => `${s.carrier} ${s.tracking}`).join("; ") })))
    );
  };

  const set = (key: string) => (value: string) => setF((cur) => ({ ...cur, [key]: value }));
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));

  const quickTabs = [
    { id: "all", label: "All orders", status: "", attention: "", mode: "", autoState: "" },
    { id: "confirmed", label: "Ready to ship", status: "confirmed", attention: "", mode: "", autoState: "" },
    { id: "waiting_window", label: "Cancel window hold", status: "", attention: "", mode: "", autoState: "waiting_window" },
    { id: "dispatched", label: "In transit", status: "dispatched", attention: "", mode: "", autoState: "" },
    { id: "delivered", label: "Delivered", status: "delivered", attention: "", mode: "", autoState: "" },
    { id: "attention", label: "Needs attention", status: "", attention: "1", mode: "", autoState: "" }
  ];

  const activeTab = f.auto_dispatch_state === "waiting_window"
    ? "waiting_window"
    : f.attention
      ? "attention"
      : f.status || "all";

  return (
    <>
      <AdminPageHeader
        title="Orders"
        lede="Filter by stage with one click, track shipments and export order sheets."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Orders" }]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            className="rounded-full !border-0 !bg-surface !text-ink shadow-xs ring-1 ring-line hover:!bg-subtle"
            onClick={() => void exportCsv().catch((e: Error) => setError(e.message))}
          >
            Export CSV
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-line/70 bg-surface p-4">
        <div className="no-scrollbar flex flex-wrap items-center gap-1.5" role="group" aria-label="Order stage filter">
          {quickTabs.map((tab) => {
            const on = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setF((cur) => ({
                    ...cur,
                    status: tab.status,
                    attention: tab.attention,
                    fulfilment_mode: tab.mode,
                    auto_dispatch_state: tab.autoState
                  }))
                }
                className={
                  "h-8 rounded-full px-3.5 text-caption font-medium transition-colors " +
                  (on
                    ? "bg-ink text-surface"
                    : tab.id === "attention"
                      ? "bg-rose-50 text-rose-800 hover:bg-rose-100"
                      : "bg-subtle/75 text-ink-soft hover:bg-subtle hover:text-ink")
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Search"
            placeholder="Order no, email, phone, name"
            value={f.search}
            onChange={(e) => set("search")(e.target.value)}
            className="lg:col-span-2"
          />
          <Pick
            label="Status"
            value={f.status}
            onChange={set("status")}
            options={[["", "Any"], ...STATUSES.map((s) => [s, s.replace(/_/g, " ")] as [string, string])]}
          />
          <Pick
            label="Payment"
            value={f.payment_status}
            onChange={set("payment_status")}
            options={[
              ["", "Any"],
              ["paid", "Paid"],
              ["pending", "Pending"],
              ["unpaid", "Unpaid (COD)"],
              ["failed", "Failed"],
              ["partially_refunded", "Partly refunded"],
              ["refunded", "Refunded"]
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <details className="flex-1 text-caption">
            <summary className="cursor-pointer select-none font-medium text-muted hover:text-ink">
              More filters (dates, state, coupon, amount, tracking)
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Pick label="Method" value={f.payment_method} onChange={set("payment_method")} options={[["", "Any"], ["razorpay", "Razorpay"], ["cod", "Cash on delivery"], ["manual", "Manual"]]} />
              <Pick label="Fulfilment mode" value={f.fulfilment_mode} onChange={set("fulfilment_mode")} options={[["", "Any"], ["inherit", "Global default"], ["manual", "Manual processing"], ["auto_api", "Auto via 3PL API"]]} />
              <Pick label="Auto-3PL status" value={f.auto_dispatch_state} onChange={set("auto_dispatch_state")} options={[["", "Any"], ["waiting_window", "Waiting cancel window"], ["ready", "Ready for 3PL"], ["assigned", "Assigned"], ["skipped_manual", "Manual"], ["failed", "3PL Failed"]]} />
              <Input label="From date" type="date" value={f.date_from} onChange={(e) => set("date_from")(e.target.value)} />
              <Input label="To date" type="date" value={f.date_to} onChange={(e) => set("date_to")(e.target.value)} />
              <Input label="State" value={f.state} onChange={(e) => set("state")(e.target.value)} />
              <Input label="Coupon" value={f.coupon} onChange={(e) => set("coupon")(e.target.value)} />
              <Pick label="Customer" value={f.customer_type} onChange={set("customer_type")} options={[["", "Any"], ["registered", "Registered"], ["guest", "Guest"]]} />
              <Input label="Min ₹" type="number" value={f.min_total} onChange={(e) => set("min_total")(e.target.value)} />
              <Input label="Max ₹" type="number" value={f.max_total} onChange={(e) => set("max_total")(e.target.value)} />
              <Pick label="Tracking" value={f.shipment} onChange={set("shipment")} options={[["", "Any"], ["none", "No tracking"]]} />
              <div className="flex items-end pb-1">
                <Check label="Needs attention" checked={Boolean(f.attention)} onChange={(v) => set("attention")(v ? "1" : "")} />
              </div>
            </div>
          </details>
          {(f.search || f.status || f.payment_status || f.attention || f.payment_method || f.fulfilment_mode || f.auto_dispatch_state || f.state || f.coupon) && (
            <button
              type="button"
              onClick={() =>
                setF({
                  search: "",
                  status: "",
                  payment_status: "",
                  payment_method: "",
                  fulfilment_mode: "",
                  auto_dispatch_state: "",
                  date_from: "",
                  date_to: "",
                  state: "",
                  coupon: "",
                  customer_type: "",
                  min_total: "",
                  max_total: "",
                  shipment: "",
                  attention: ""
                })
              }
              className="text-caption font-medium text-muted underline underline-offset-4 hover:text-ink"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {error && <ErrorLine message={error} />}
      {loading && !data ? (
        <Loading what="Loading orders" />
      ) : (
        <div className="rounded-2xl border border-line/80 bg-surface p-4">
          <SimpleTable
            head={["Order", "Placed", "Customer", "Items", "Total", "Status", "Payment", "Shipment"]}
            empty="No orders match these filters."
            rows={(data?.rows ?? []).map((o) => [
              <div key="n" className="whitespace-nowrap">
                <Link href={`/admin/orders/${o.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{o.order_number}</Link>
                {o.needs_attention && <div className="whitespace-normal text-caption text-red-700">⚠ {o.needs_attention}</div>}
              </div>,
              <span key="pl" className="whitespace-nowrap text-caption text-ink">{when(o.placed_at)}</span>,
              <div key="c">
                {o.customer_name || "—"}
                <div className="text-caption text-muted">{o.email} · {o.phone}</div>
                <div className="text-caption text-muted">{o.city}, {o.state}{o.is_guest ? " · guest" : ""}</div>
              </div>,
              <div key="i" className="min-w-[17rem] max-w-[26rem]">
                {itemsByOrder.get(o.id)?.length ? (
                  <AdminOrderItemsCell
                    items={itemsByOrder.get(o.id) ?? []}
                    productMetaByKey={metaByProduct}
                    orderHref={`/admin/orders/${o.id}`}
                  />
                ) : (
                  <div className="truncate" title={o.items}>{o.items}</div>
                )}
                <div className="mt-1 px-1 text-caption text-muted">{o.units} unit{o.units === 1 ? "" : "s"}{o.coupon_code ? ` · Coupon ${o.coupon_code}` : ""}</div>
              </div>,
              <span key="t" className="tabular whitespace-nowrap font-medium">{inr(o.total_inr)}</span>,
              <Pill key="s" tone={statusTone(o.status)}>{o.status.replace(/_/g, " ")}</Pill>,
              <div key="p">
                <Pill tone={statusTone(o.payment_status)}>{o.payment_status.replace(/_/g, " ")}</Pill>
                <div className="text-caption text-muted">{o.payment_method}</div>
              </div>,
              <div key="sh" className="flex flex-col items-start gap-1 text-caption">
                {(() => {
                  const hasSh = (o.shipments ?? []).some((sh) => sh.status !== "failed");
                  const fInfo = describeFulfilmentStatus({
                    fulfilmentMode: o.fulfilment_mode,
                    autoDispatchState: o.auto_dispatch_state,
                    autoDispatchEligibleAt: o.auto_dispatch_eligible_at,
                    orderStatus: o.status,
                    hasShipment: hasSh,
                    nowMs
                  });
                  return <Pill tone={fInfo.tone}>{fInfo.label}</Pill>;
                })()}
                {(o.shipments ?? []).map((s, i) => (
                  <div key={i} className="text-ink-soft">{s.carrier} {s.tracking}</div>
                ))}
              </div>
            ])}
          />
          <div className="flex items-center justify-between gap-3 px-2 pt-3 text-body-sm">
            <span className="text-muted">{(data?.total ?? 0).toLocaleString("en-IN")} orders</span>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span>Page {page + 1} of {pages}</span>
              <Button variant="secondary" size="sm" className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={null}>
      <Orders />
    </Suspense>
  );
}
