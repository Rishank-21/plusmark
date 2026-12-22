import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computePrepaidCancellationQuote,
  computeReturnWindowStatus,
  evaluateCustomerCancelWindow,
  normalizePrepaidCancellationPolicy
} from "../src/lib/storefront-flags";

const ROOT = path.resolve(__dirname, "..");

describe("Simplified Refund, Stage Charges & Auto-Refund Policy", () => {
  it("defaults to auto-refund ON with zero charges (100% full refund) and no time-window fee logic", () => {
    const def = normalizePrepaidCancellationPolicy(null);
    expect(def).toEqual({
      customerCancelEnabled: true,
      allowCancelAfterDispatch: true,
      autoRefundOnCancel: true,
      charges: []
    });

    const quote = computePrepaidCancellationQuote(def, {
      paidAmountInr: 2000,
      orderStatus: "placed"
    });
    expect(quote.chargeApplied).toBe(false);
    expect(quote.deductionInr).toBe(0);
    expect(quote.refundInr).toBe(2000);
  });

  it("stacks multiple enabled admin-defined charges matching 'all' or the order stage, and skips disabled ones", () => {
    const policy = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: true,
      allowCancelAfterDispatch: true,
      autoRefundOnCancel: false,
      charges: [
        { id: "c1", label: "Handling Fee", amountInr: 50, stage: "all", enabled: true },
        { id: "c2", label: "Packing Fee", amountInr: 100, stage: "processing", enabled: true },
        { id: "c3", label: "RTO Charge", amountInr: 200, stage: "dispatched", enabled: true },
        { id: "c4", label: "Disabled Fee", amountInr: 500, stage: "all", enabled: false }
      ]
    });

    expect(policy.autoRefundOnCancel).toBe(false);

    // Placed -> only Handling Fee (₹50)
    const placedQ = computePrepaidCancellationQuote(policy, { paidAmountInr: 2000, orderStatus: "placed" });
    expect(placedQ.deductionInr).toBe(50);
    expect(placedQ.refundInr).toBe(1950);
    expect(placedQ.chargeName).toBe("Handling Fee");

    // Ready to pack maps to processing -> Handling (₹50) + Packing (₹100) = ₹150
    const packQ = computePrepaidCancellationQuote(policy, { paidAmountInr: 2000, orderStatus: "ready_to_pack" });
    expect(packQ.deductionInr).toBe(150);
    expect(packQ.refundInr).toBe(1850);
    expect(packQ.chargeName).toBe("Handling Fee + Packing Fee");

    // Dispatched -> Handling (₹50) + RTO (₹200) = ₹250
    const dispQ = computePrepaidCancellationQuote(policy, { paidAmountInr: 2000, orderStatus: "dispatched" });
    expect(dispQ.deductionInr).toBe(250);
    expect(dispQ.refundInr).toBe(1750);
    expect(dispQ.chargeName).toBe("Handling Fee + RTO Charge");

    // Capped at paid amount
    const capQ = computePrepaidCancellationQuote(policy, { paidAmountInr: 100, orderStatus: "dispatched" });
    expect(capQ.deductionInr).toBe(100);
    expect(capQ.refundInr).toBe(0);
  });

  it("controls online cancel & post-dispatch RTO cleanly without any time window", () => {
    const enabled = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: true,
      allowCancelAfterDispatch: true
    });
    expect(evaluateCustomerCancelWindow(enabled, { status: "placed" }).allowed).toBe(true);
    expect(evaluateCustomerCancelWindow(enabled, { status: "dispatched" })).toEqual({
      allowed: true,
      reason: "ok",
      isPostDispatch: true
    });

    const noPost = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: true,
      allowCancelAfterDispatch: false
    });
    expect(evaluateCustomerCancelWindow(noPost, { status: "dispatched" })).toEqual({
      allowed: false,
      reason: "dispatched",
      isPostDispatch: true
    });

    const disabled = normalizePrepaidCancellationPolicy({
      customerCancelEnabled: false,
      allowCancelAfterDispatch: true
    });
    expect(evaluateCustomerCancelWindow(disabled, { status: "placed" }).allowed).toBe(false);
  });

  it("preserves post-delivery return window calculation", () => {
    const delivered = "2026-12-10T00:00:00.000Z";
    expect(computeReturnWindowStatus(delivered, 7, Date.parse("2026-12-12T00:00:00.000Z")).eligible).toBe(true);
    expect(computeReturnWindowStatus(delivered, 7, Date.parse("2026-12-20T00:00:00.000Z")).eligible).toBe(false);
    expect(computeReturnWindowStatus(delivered, 0, Date.parse("2026-12-11T00:00:00.000Z")).eligible).toBe(false);
  });

  it("guards auto-refund Edge Function with atomic DB locking, manual-mode check, and owner/admin auth", () => {
    const sql = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20270101000037_simple_cancel_charges_and_auto_refund.sql"),
      "utf8"
    );
    const fn = fs.readFileSync(path.join(ROOT, "supabase/functions/auto-refund/index.ts"), "utf8");
    const adminFn = fs.readFileSync(path.join(ROOT, "supabase/functions/admin-refund/index.ts"), "utf8");

    const executableSql = sql
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    expect(executableSql).toContain("check (status in ('pending', 'processing', 'processed', 'failed'))");
    expect(executableSql).toContain("'auto_refund_on_cancel', v_auto_refund");
    expect(executableSql).not.toContain("cancelWindowMinutes");
    expect(executableSql).not.toContain("freeWindowMinutes");
    expect(fn).toContain('.update({ status: "processing", error: null })');
    expect(fn).toContain('.eq("status", "pending")');
    expect(fn).toContain("if (!autoRefundEnabled)");
    expect(fn).toContain('if (!authorized)');
    expect(adminFn).toContain('refund.status === "processing"');
  });
});
