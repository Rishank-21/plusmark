import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildTimeline } from "../src/components/checkout/order-display";
import {
  computePrepaidCancellationQuote,
  normalizePrepaidCancellationPolicy,
  resolveCancelledFromStatus
} from "../src/lib/storefront-flags";
import { orderFromPayload } from "../src/lib/supabase/account";

const ROOT = path.resolve(__dirname, "..");

function makeOrderPayload(status: string, events: { at: string; status: string; title: string; note?: string | null }[], shipments: unknown[] = []) {
  return {
    order: {
      id: "00000000-0000-0000-0000-000000001011",
      order_number: "PM-2612-TEST",
      user_id: "00000000-0000-0000-0000-000000000001",
      email: "buyer@example.com",
      placed_at: "2026-12-24T09:00:00.000Z",
      paid_at: "2026-12-24T09:01:00.000Z",
      delivered_at: null,
      cancelled_at: status === "cancelled" ? "2026-12-24T09:08:00.000Z" : null,
      status,
      payment_status: "paid",
      payment_method: "razorpay",
      prices_include_gst: true,
      subtotal_inr: 2326,
      discount_inr: 0,
      gst_inr: 354.81,
      shipping_inr: 0,
      cod_fee_inr: 0,
      total_inr: 2326,
      refunded_inr: 0,
      shipping_address: {
        recipientName: "Test Buyer",
        phone: "9876543210",
        line1: "1 Main Rd",
        city: "Ahmedabad",
        state: "Gujarat",
        pincode: "380001"
      },
      billing_address: {
        recipientName: "Test Buyer",
        phone: "9876543210",
        line1: "1 Main Rd",
        city: "Ahmedabad",
        state: "Gujarat",
        pincode: "380001"
      }
    },
    items: [
      {
        id: "item-1",
        product_id: "prod-1",
        name: "Ceramic White Board",
        slug: "ceramic-whiteboard-metallic-premium",
        variant_label: "2 × 3 ft",
        sku: "PM-CWB-23",
        quantity: 1,
        unit_price_inr: 2326,
        line_amount_inr: 2326
      }
    ],
    shipments,
    events,
    returns: []
  };
}

describe("Order Status Display & Cancellation Stage E2E Consistency", () => {
  it("keeps ready_to_dispatch events & timestamps even before a shipment/AWB exists", () => {
    const order = orderFromPayload(
      makeOrderPayload("ready_to_dispatch", [
        { at: "2026-12-24T09:00:00.000Z", status: "payment_pending", title: "Order placed, awaiting payment" },
        { at: "2026-12-24T09:01:00.000Z", status: "confirmed", title: "Payment received" },
        { at: "2026-12-24T09:05:00.000Z", status: "ready_to_dispatch", title: "Ready to dispatch" }
      ])
    );

    expect(order.status).toBe("ready_to_dispatch");
    expect(order.shipment).toBeNull();
    expect(order.events?.map((e) => e.status)).toEqual(["payment_pending", "confirmed", "ready_to_dispatch"]);

    const steps = buildTimeline(order);
    const packingStep = steps.find((s) => s.key === "ready_to_dispatch");
    expect(packingStep?.label).toBe("Ready to dispatch");
    expect(packingStep?.state).toBe("current");
    expect(packingStep?.at).toBe("2026-12-24T09:05:00.000Z");
    expect(steps.find((s) => s.key === "confirmed")?.state).toBe("complete");
  });

  it("derives cancelledFromStatus accurately from real events (never mistaking ready_to_dispatch for dispatched)", () => {
    const realEvents = [
      { at: "2026-12-24T09:03:34.000Z", status: "payment_pending", title: "Order placed, awaiting payment" },
      { at: "2026-12-24T09:04:30.000Z", status: "confirmed", title: "Payment received" },
      { at: "2026-12-24T09:05:21.000Z", status: "ready_to_dispatch", title: "Ready to dispatch" },
      { at: "2026-12-24T09:08:40.000Z", status: "cancelled", title: "Order cancelled", note: "Cancelled by customer after dispatch" }
    ];

    expect(resolveCancelledFromStatus(realEvents)).toBe("ready_to_dispatch");

    const cancelledOrder = orderFromPayload(makeOrderPayload("cancelled", realEvents));
    expect(cancelledOrder.cancelledFromStatus).toBe("ready_to_dispatch");

    const steps = buildTimeline(cancelledOrder);
    expect(steps.find((s) => s.key === "confirmed")?.state).toBe("complete");
    expect(steps.find((s) => s.key === "ready_to_dispatch")?.label).toBe("Ready to dispatch");
    expect(steps.find((s) => s.key === "ready_to_dispatch")?.state).toBe("complete");
    expect(steps.find((s) => s.key === "dispatched")?.state).toBe("not_recorded");
    expect(steps.find((s) => s.key === "cancelled")?.state).toBe("halted");
  });

  it("matches exact cancellation charge stages identically across ready_to_pack, packed, ready_to_dispatch, dispatched, and legacy processing", () => {
    const policy = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: true,
      allowCancelAfterDispatch: true,
      autoRefundOnCancel: true,
      charges: [
        { id: "r1", label: "Handling", amountInr: 25, stage: "all", enabled: true },
        { id: "r2", label: "Ready to pack fee", amountInr: 40, stage: "ready_to_pack", enabled: true },
        { id: "r3", label: "Packing fee", amountInr: 60, stage: "packed", enabled: true },
        { id: "r4", label: "Dispatch prep fee", amountInr: 80, stage: "ready_to_dispatch", enabled: true },
        { id: "r5", label: "RTO Fee", amountInr: 50, stage: "dispatched", enabled: true }
      ]
    });

    expect(computePrepaidCancellationQuote(policy, { paidAmountInr: 2326, orderStatus: "confirmed" }).deductionInr).toBe(25);
    expect(computePrepaidCancellationQuote(policy, { paidAmountInr: 2326, orderStatus: "ready_to_pack" }).deductionInr).toBe(65);
    expect(computePrepaidCancellationQuote(policy, { paidAmountInr: 2326, orderStatus: "packed" }).deductionInr).toBe(85);
    expect(computePrepaidCancellationQuote(policy, { paidAmountInr: 2326, orderStatus: "ready_to_dispatch" }).deductionInr).toBe(105);
    expect(computePrepaidCancellationQuote(policy, { paidAmountInr: 2326, orderStatus: "dispatched" }).deductionInr).toBe(75);

    // Live scenario: only RTO Fee on dispatched -> ready_to_dispatch must charge Rs 0 everywhere
    const rtoOnlyPolicy = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: true,
      allowCancelAfterDispatch: true,
      autoRefundOnCancel: true,
      charges: [{ id: "chg-rto", label: "RTO Fee", amountInr: 50, stage: "dispatched", enabled: true }]
    });
    expect(computePrepaidCancellationQuote(rtoOnlyPolicy, { paidAmountInr: 2326, orderStatus: "ready_to_dispatch" })).toMatchObject({
      stage: "ready_to_dispatch",
      chargeApplied: false,
      deductionInr: 0,
      refundInr: 2326
    });
    expect(computePrepaidCancellationQuote(rtoOnlyPolicy, { paidAmountInr: 2326, orderStatus: "dispatched" })).toMatchObject({
      stage: "dispatched",
      chargeApplied: true,
      deductionInr: 50,
      refundInr: 2276
    });

    // Backwards compatibility: legacy `processing` rule still matches packing stages
    const legacyPolicy = normalizePrepaidCancellationPolicy({
      charges: [{ id: "leg", label: "Legacy Packing", amountInr: 100, stage: "processing", enabled: true }]
    });
    for (const s of ["ready_to_pack", "packed", "ready_to_dispatch", "processing"]) {
      expect(computePrepaidCancellationQuote(legacyPolicy, { paidAmountInr: 1000, orderStatus: s }).deductionInr).toBe(100);
    }
    expect(computePrepaidCancellationQuote(legacyPolicy, { paidAmountInr: 1000, orderStatus: "confirmed" }).deductionInr).toBe(0);
    expect(computePrepaidCancellationQuote(legacyPolicy, { paidAmountInr: 1000, orderStatus: "dispatched" }).deductionInr).toBe(0);
  });

  it("ensures storefront views always refresh live orders instead of getting stuck on cached Confirmed state", () => {
    const track = fs.readFileSync(path.join(ROOT, "src/components/account/TrackOrderPanel.tsx"), "utf8");
    const confirm = fs.readFileSync(path.join(ROOT, "src/components/checkout/OrderConfirmationPanel.tsx"), "utf8");
    const invoice = fs.readFileSync(path.join(ROOT, "src/components/account/InvoiceView.tsx"), "utf8");
    const actions = fs.readFileSync(path.join(ROOT, "src/components/account/OrderActions.tsx"), "utf8");
    const adminPage = fs.readFileSync(path.join(ROOT, "src/app/admin/orders/[id]/page.tsx"), "utf8");
    const sql40 = fs.readFileSync(path.join(ROOT, "supabase/migrations/20270101000040_order_status_and_stage_sync.sql"), "utf8");
    const androidMore = fs.readFileSync(
      path.join(ROOT, "apps/admin-android/app/src/main/kotlin/com/plusmark/admin/ui/MoreScreen.kt"),
      "utf8"
    );

    expect(track).toContain("autoFetchedKeyRef");
    expect(track).toContain("void lookupByValues(o.reference, o.email)");
    expect(confirm).toContain("getOrderByReference(needle, lookupEmail)");
    expect(confirm).toContain("ready to dispatch");
    expect(invoice).toContain("getOrderByReference(refToLoad");
    expect(actions).toContain("void refreshLiveContext()");
    expect(actions).toContain("activeOrder.status");
    expect(adminPage).toContain("resolveOrderCancellationStage");
    expect(adminPage).not.toContain("/after dispatch|cancelled in transit/i");
    expect(sql40).toContain("or v_rule_stage = v_old_status");
    expect(sql40).toContain("Cancelled by customer at ");
    expect(androidMore).toContain('"ready_to_dispatch" to "Ready to dispatch"');
  });
});
