import { describe, expect, it } from "vitest";
import {
  computePrepaidCancellationQuote,
  computeReturnWindowStatus,
  evaluateCustomerCancelWindow,
  formatWindowDuration,
  normalizePrepaidCancellationPolicy
} from "../src/lib/storefront-flags";

describe("Plusmark Refund & Cancellation Policy Rules", () => {
  it("normalizes policy defaults and clamps unsafe values", () => {
    const def = normalizePrepaidCancellationPolicy(null);
    expect(def).toEqual({
      customerCancelEnabled: true,
      cancelWindowMinutes: 0,
      allowCancelAfterDispatch: true,
      enabled: false,
      chargeName: "Cancellation & Handling Charge",
      chargeInr: 0,
      freeWindowMinutes: 60,
      postDispatchChargeInr: 0,
      postDispatchChargeName: "RTO & Dispatch Cancellation Charge",
      respectFreeWindowAfterDispatch: false
    });

    const sanitized = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: false,
      cancelWindowMinutes: -20,
      allowCancelAfterDispatch: false,
      enabled: true,
      chargeName: "   ",
      chargeInr: -50,
      freeWindowMinutes: 999999,
      postDispatchChargeInr: -10,
      postDispatchChargeName: "",
      respectFreeWindowAfterDispatch: true
    });
    expect(sanitized.customerCancelEnabled).toBe(false);
    expect(sanitized.cancelWindowMinutes).toBe(0);
    expect(sanitized.allowCancelAfterDispatch).toBe(false);
    expect(sanitized.chargeName).toBe("Cancellation & Handling Charge");
    expect(sanitized.chargeInr).toBe(0);
    expect(sanitized.freeWindowMinutes).toBe(43200);
    expect(sanitized.postDispatchChargeInr).toBe(0);
    expect(sanitized.postDispatchChargeName).toBe("RTO & Dispatch Cancellation Charge");
    expect(sanitized.respectFreeWindowAfterDispatch).toBe(true);
  });

  it("handles post-dispatch cancellation eligibility and RTO charges alongside free window", () => {
    const paidAt = "2026-12-08T10:00:00.000Z";
    const policy = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: true,
      allowCancelAfterDispatch: true,
      enabled: true,
      chargeName: "Cancellation & Handling Charge",
      chargeInr: 60,
      freeWindowMinutes: 720,
      postDispatchChargeInr: 150,
      postDispatchChargeName: "RTO & Dispatch Cancellation Charge",
      respectFreeWindowAfterDispatch: false
    });

    // Dispatched order cancelled while inside 12h free window still incurs RTO charge when respectFreeWindowAfterDispatch = false
    const cancelCheck = evaluateCustomerCancelWindow(policy, {
      placedAt: paidAt,
      status: "dispatched",
      nowMs: Date.parse("2026-12-08T10:20:00.000Z")
    });
    expect(cancelCheck.allowed).toBe(true);
    expect(cancelCheck.isPostDispatch).toBe(true);

    const dispatchedRtoFee = computePrepaidCancellationQuote(policy, {
      placedAt: paidAt,
      paidAt,
      nowMs: Date.parse("2026-12-08T10:20:00.000Z"),
      paidAmountInr: 2000,
      orderStatus: "dispatched"
    });
    expect(dispatchedRtoFee.isPostDispatch).toBe(true);
    expect(dispatchedRtoFee.chargeApplied).toBe(true);
    expect(dispatchedRtoFee.chargeName).toBe("RTO & Dispatch Cancellation Charge");
    expect(dispatchedRtoFee.deductionInr).toBe(150);
    expect(dispatchedRtoFee.refundInr).toBe(1850);

    // When respectFreeWindowAfterDispatch = true and inside 12h window -> ₹0 free even after dispatch
    const waivedInsideFree = computePrepaidCancellationQuote(
      { ...policy, respectFreeWindowAfterDispatch: true },
      {
        placedAt: paidAt,
        paidAt,
        nowMs: Date.parse("2026-12-08T10:20:00.000Z"),
        paidAmountInr: 2000,
        orderStatus: "dispatched"
      }
    );
    expect(waivedInsideFree.deductionInr).toBe(0);
    expect(waivedInsideFree.refundInr).toBe(2000);

    // When postDispatchChargeInr is 0 and prepaid fee is enabled, fallback uses prepaid chargeInr (₹60)
    const fallbackFee = computePrepaidCancellationQuote(
      { ...policy, postDispatchChargeInr: 0 },
      {
        placedAt: paidAt,
        paidAt,
        nowMs: Date.parse("2026-12-08T10:20:00.000Z"),
        paidAmountInr: 2000,
        orderStatus: "dispatched"
      }
    );
    expect(fallbackFee.deductionInr).toBe(60);
    expect(fallbackFee.refundInr).toBe(1940);

    // When allowCancelAfterDispatch is false, post-dispatch online cancel is blocked with reason 'dispatched'
    const blockedDispatched = evaluateCustomerCancelWindow(
      { ...policy, allowCancelAfterDispatch: false },
      { placedAt: paidAt, status: "dispatched", nowMs: Date.parse("2026-12-08T10:20:00.000Z") }
    );
    expect(blockedDispatched.allowed).toBe(false);
    expect(blockedDispatched.reason).toBe("dispatched");
  });

  it("checks defaults still preserve strict normalize equality", () => {
    const def = normalizePrepaidCancellationPolicy(null);
    expect(def.allowCancelAfterDispatch).toBe(true);
    expect(def.postDispatchChargeInr).toBe(0);
    expect(def.respectFreeWindowAfterDispatch).toBe(false);
  });

  it("enforces customer online cancel window open/expired/disabled states", () => {
    const placedAt = "2026-12-08T10:00:00.000Z";
    const base = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: true,
      cancelWindowMinutes: 30
    });

    const within = evaluateCustomerCancelWindow(base, {
      placedAt,
      nowMs: Date.parse("2026-12-08T10:20:00.000Z")
    });
    expect(within.allowed).toBe(true);
    expect(within.reason).toBe("ok");
    expect(within.remainingMinutes).toBe(10);

    const expired = evaluateCustomerCancelWindow(base, {
      placedAt,
      nowMs: Date.parse("2026-12-08T10:31:00.000Z")
    });
    expect(expired.allowed).toBe(false);
    expect(expired.reason).toBe("expired");
    expect(expired.remainingMinutes).toBe(0);

    const disabled = evaluateCustomerCancelWindow(
      { ...base, customerCancelEnabled: false },
      { placedAt, nowMs: Date.parse("2026-12-08T10:05:00.000Z") }
    );
    expect(disabled.allowed).toBe(false);
    expect(disabled.reason).toBe("disabled");

    const unlimited = evaluateCustomerCancelWindow(
      { ...base, cancelWindowMinutes: 0 },
      { placedAt, nowMs: Date.parse("2026-12-10T10:05:00.000Z") }
    );
    expect(unlimited.allowed).toBe(true);
    expect(unlimited.remainingMinutes).toBeNull();
  });

  it("computes prepaid cancellation fees and exact boundary alignment with SQL", () => {
    const policy = normalizePrepaidCancellationPolicy({
      enabled: true,
      chargeName: "PG & Handling Fee",
      chargeInr: 120,
      freeWindowMinutes: 60
    });
    const paidAt = "2026-12-08T10:00:00.000Z";

    // Inside free window at 59m -> 100% full refund
    const inside = computePrepaidCancellationQuote(policy, {
      placedAt: paidAt,
      paidAt,
      nowMs: Date.parse("2026-12-08T10:59:00.000Z"),
      paidAmountInr: 2000
    });
    expect(inside.withinFreeWindow).toBe(true);
    expect(inside.chargeApplied).toBe(false);
    expect(inside.deductionInr).toBe(0);
    expect(inside.refundInr).toBe(2000);

    // Boundary: exact 60m00s -> still within free window
    const exactEdge = computePrepaidCancellationQuote(policy, {
      placedAt: paidAt,
      paidAt,
      nowMs: Date.parse("2026-12-08T11:00:00.000Z"),
      paidAmountInr: 2000
    });
    expect(exactEdge.withinFreeWindow).toBe(true);
    expect(exactEdge.deductionInr).toBe(0);

    // Boundary: 60m20s -> strictly past 60m, fee MUST apply identically to PostgreSQL extract(epoch)/60 > 60
    const justPast = computePrepaidCancellationQuote(policy, {
      placedAt: paidAt,
      paidAt,
      nowMs: Date.parse("2026-12-08T11:00:20.000Z"),
      paidAmountInr: 2000
    });
    expect(justPast.withinFreeWindow).toBe(false);
    expect(justPast.chargeApplied).toBe(true);
    expect(justPast.deductionInr).toBe(120);
    expect(justPast.refundInr).toBe(1880);

    // Cap deduction when order total is less than fee (never negative refund)
    const smallOrder = computePrepaidCancellationQuote(policy, {
      placedAt: paidAt,
      paidAt,
      nowMs: Date.parse("2026-12-08T12:00:00.000Z"),
      paidAmountInr: 75
    });
    expect(smallOrder.deductionInr).toBe(75);
    expect(smallOrder.refundInr).toBe(0);

    // Zero free window means fee applies immediately
    const zeroWin = computePrepaidCancellationQuote(
      { ...policy, freeWindowMinutes: 0 },
      { placedAt: paidAt, paidAt, nowMs: Date.parse("2026-12-08T10:01:00.000Z"), paidAmountInr: 1000 }
    );
    expect(zeroWin.withinFreeWindow).toBe(false);
    expect(zeroWin.deductionInr).toBe(120);
    expect(zeroWin.refundInr).toBe(880);

    // Disabled fee policy always yields full refund
    const feeOff = computePrepaidCancellationQuote(
      { ...policy, enabled: false },
      { placedAt: paidAt, paidAt, nowMs: Date.parse("2026-12-08T12:00:00.000Z"), paidAmountInr: 1000 }
    );
    expect(feeOff.deductionInr).toBe(0);
    expect(feeOff.refundInr).toBe(1000);
  });

  it("checks return eligibility window against delivered_at and formats durations", () => {
    const deliveredAt = "2026-12-01T10:00:00.000Z";
    const open = computeReturnWindowStatus(deliveredAt, 7, Date.parse("2026-12-06T10:00:00.000Z"));
    expect(open.eligible).toBe(true);
    expect(open.remainingDays).toBe(2);

    const closed = computeReturnWindowStatus(deliveredAt, 7, Date.parse("2026-12-09T10:00:00.000Z"));
    expect(closed.eligible).toBe(false);
    expect(closed.remainingDays).toBe(0);

    const off = computeReturnWindowStatus(deliveredAt, 0, Date.parse("2026-12-02T10:00:00.000Z"));
    expect(off.eligible).toBe(false);

    expect(formatWindowDuration(45)).toBe("45 mins");
    expect(formatWindowDuration(120)).toBe("2 hrs");
    expect(formatWindowDuration(90)).toBe("1h 30m");
  });

  it("matches live Plusmark 6h cancel window + Rs 60 pre-dispatch + Rs 150 RTO rules", () => {
    const livePolicy = normalizePrepaidCancellationPolicy({
      enabled: true,
      customerCancelEnabled: true,
      cancelWindowMinutes: 360,
      freeWindowMinutes: 360,
      chargeInr: 60,
      chargeName: "Cancellation & Handling Charge",
      allowCancelAfterDispatch: true,
      postDispatchChargeInr: 150,
      postDispatchChargeName: "RTO & Dispatch Cancellation Charge",
      respectFreeWindowAfterDispatch: false
    });
    const paidAt = "2026-12-14T10:00:00.000Z";

    // Pre-dispatch inside 6 hrs -> full ₹2,999 refund
    const preFree = computePrepaidCancellationQuote(livePolicy, {
      placedAt: paidAt,
      paidAt,
      nowMs: Date.parse("2026-12-14T12:00:00.000Z"),
      paidAmountInr: 2999,
      orderStatus: "ready_to_pack"
    });
    expect(preFree.deductionInr).toBe(0);
    expect(preFree.refundInr).toBe(2999);

    // Pre-dispatch after 6 hrs -> ₹60 fee deducted (₹2,939 refund)
    const preLate = computePrepaidCancellationQuote(livePolicy, {
      placedAt: paidAt,
      paidAt,
      nowMs: Date.parse("2026-12-14T16:30:00.000Z"),
      paidAmountInr: 2999,
      orderStatus: "ready_to_pack"
    });
    expect(preLate.deductionInr).toBe(60);
    expect(preLate.refundInr).toBe(2939);

    // Packed or Dispatched even inside 6 hrs -> ₹150 RTO charge deducted (₹2,849 refund)
    for (const st of ["packed", "ready_to_dispatch", "dispatched"] as const) {
      const rto = computePrepaidCancellationQuote(livePolicy, {
        placedAt: paidAt,
        paidAt,
        nowMs: Date.parse("2026-12-14T10:20:00.000Z"),
        paidAmountInr: 2999,
        orderStatus: st
      });
      expect(rto.isPostDispatch).toBe(true);
      expect(rto.deductionInr).toBe(150);
      expect(rto.refundInr).toBe(2849);
    }
  });
});
