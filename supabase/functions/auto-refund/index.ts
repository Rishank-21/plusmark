// Triggers an automatic Razorpay refund for a cancelled paid order when
// Admin has enabled `autoRefundOnCancel` in site_content['prepaid_cancellation_policy'].
// Re-verifies authorization, policy toggle, order status, and exact DB refund amount server-side,
// and atomically claims `refunds.status = 'processing'` to prevent duplicate payouts.
import { adminClient, callerClient, callerUserId, json, preflight, timingSafeEqual } from "../_shared/common.ts";
import { getRazorpayConfig, razorpayFor } from "../_shared/razorpay.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id ?? body?.orderId ?? "").trim();
    const guestToken = body?.guest_token ? String(body.guest_token) : null;

    if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
      return json(req, { ok: false, error: "bad_order_id" }, 400);
    }

    const db = adminClient();
    const { data: order } = await db
      .from("orders")
      .select("id,user_id,guest_token,status,payment_status,payment_method,total_inr,refunded_inr")
      .eq("id", orderId)
      .maybeSingle();
    if (!order) return json(req, { ok: false, error: "not_found" }, 404);

    // Authorize: internal job secret, admin session, or verified order owner / guest token
    const jobSecret = Deno.env.get("NOTIFICATION_JOB_SECRET") ?? "";
    const providedSecret = req.headers.get("x-job-secret") ?? "";
    let authorized =
      jobSecret.length >= 16 && providedSecret.length > 0 && timingSafeEqual(jobSecret, providedSecret);

    if (!authorized) {
      const caller = callerClient(req);
      const { data: isAdm } = await caller.rpc("is_admin");
      if (isAdm === true) authorized = true;
    }

    if (!authorized && order.status === "cancelled") {
      const uid = await callerUserId(req);
      const uidMatches = uid !== null && order.user_id === uid;
      const guestMatches = Boolean(
        guestToken &&
          guestToken.length > 10 &&
          order.guest_token &&
          timingSafeEqual(String(order.guest_token), guestToken)
      );
      if (uidMatches || guestMatches) authorized = true;
    }

    if (!authorized) {
      return json(req, { ok: false, error: "forbidden" }, 403);
    }

    if (order.status !== "cancelled") {
      return json(req, { ok: false, skipped: true, reason: "order_not_cancelled" }, 200);
    }

    // Re-check Admin policy toggle server-side (manual mode never auto-fires)
    const { data: polRow } = await db
      .from("site_content")
      .select("value")
      .eq("key", "prepaid_cancellation_policy")
      .maybeSingle();
    const pol = (polRow?.value ?? {}) as Record<string, unknown>;
    const autoRefundEnabled = pol.autoRefundOnCancel !== false;
    if (!autoRefundEnabled) {
      return json(req, { ok: false, skipped: true, reason: "manual_mode" }, 200);
    }

    if (!["paid", "partially_refunded"].includes(order.payment_status)) {
      return json(req, { ok: false, skipped: true, reason: "not_paid" }, 200);
    }

    // Find the pending refund row created by _set_order_status
    const { data: pendingRow } = await db
      .from("refunds")
      .select("*")
      .eq("order_id", order.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!pendingRow) {
      return json(req, { ok: false, skipped: true, reason: "no_pending_refund" }, 200);
    }

    // Atomically lock row so duplicate requests cannot send two Razorpay refunds
    const { data: locked } = await db
      .from("refunds")
      .update({ status: "processing", error: null })
      .eq("id", pendingRow.id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();

    if (!locked) {
      return json(req, { ok: true, already: true, reason: "already_processing_or_done" }, 200);
    }

    const { data: pay } = await db
      .from("payments")
      .select("*")
      .eq("id", locked.payment_id)
      .maybeSingle();

    if (!pay || pay.provider !== "razorpay" || !pay.provider_payment_id) {
      await db
        .from("refunds")
        .update({ status: "pending", error: "Auto-refund skipped: not a Razorpay payment (mark manually)." })
        .eq("id", locked.id);
      return json(req, { ok: false, skipped: true, reason: "not_razorpay" }, 200);
    }

    const maxRefundable = Math.max(
      0,
      Math.round((Number(order.total_inr) - Number(order.refunded_inr ?? 0)) * 100) / 100
    );
    const targetAmount = Math.min(maxRefundable, Math.round(Number(locked.amount_inr) * 100) / 100);
    if (targetAmount <= 0) {
      await db.from("refunds").delete().eq("id", locked.id);
      return json(req, { ok: true, skipped: true, reason: "zero_refundable" }, 200);
    }

    try {
      const rzp = razorpayFor(await getRazorpayConfig(db));
      const r = await rzp.refund(pay.provider_payment_id, Math.round(targetAmount * 100), {
        refund_id: locked.id,
        order_id: order.id,
        auto_refund: "true"
      });
      const { error } = await db.rpc("complete_refund", {
        p_refund_id: locked.id,
        p_provider_refund_id: r.id,
        p_ok: true,
        p_error: null
      });
      if (error) throw error;
      return json(req, {
        ok: true,
        auto_refunded: true,
        razorpay_refund_id: r.id,
        amount_inr: targetAmount,
        status: r.status
      });
    } catch (e) {
      const msg = (e as Error).message || "Razorpay auto-refund failed";
      await db.rpc("complete_refund", {
        p_refund_id: locked.id,
        p_provider_refund_id: null,
        p_ok: false,
        p_error: msg
      });
      await db
        .from("orders")
        .update({ needs_attention: `Auto-refund failed — retry manually (${msg.slice(0, 100)})` })
        .eq("id", order.id);
      return json(req, { ok: false, error: "refund_failed", message: msg }, 502);
    }
  } catch (e) {
    console.error("auto-refund", e);
    return json(req, { ok: false, error: "internal", message: (e as Error).message }, 500);
  }
});
