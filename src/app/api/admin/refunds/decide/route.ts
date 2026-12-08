import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { serverSupabaseSecret } from "@/lib/server/supabase-admin";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    orderId?: unknown;
    deductionInr?: unknown;
    chargeName?: unknown;
    note?: unknown;
  };
  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  if (!UUID_RE.test(orderId)) {
    return NextResponse.json({ error: "Invalid order id." }, { status: 400 });
  }

  const rawDeduction = Number(body.deductionInr ?? 0);
  if (!Number.isFinite(rawDeduction) || rawDeduction < 0) {
    return NextResponse.json({ error: "Charge deduction must be 0 or greater." }, { status: 400 });
  }
  const deductionInr = Math.round(rawDeduction * 100) / 100;
  const chargeName =
    typeof body.chargeName === "string" && body.chargeName.trim()
      ? body.chargeName.trim().slice(0, 80)
      : "Cancellation & Handling Charge";
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 240) : null;

  const token = (request.headers.get("authorization") ?? "").slice(7).trim();
  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    const callerDb = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data, error } = await callerDb.rpc("admin_decide_cancellation_refund" as never, {
      p_order_id: orderId,
      p_deduction_inr: deductionInr,
      p_charge_name: chargeName,
      p_note: note
    } as never);
    if (!error) {
      return NextResponse.json({ ok: true, ...(data as Record<string, unknown>) });
    }
    const missingRpc =
      error.code === "42883" ||
      error.code === "PGRST202" ||
      /does not exist|Could not find the function/i.test(error.message ?? "");
    if (!missingRpc) {
      return NextResponse.json({ error: error.message || "Could not update cancellation refund." }, { status: 400 });
    }
  }

  if (!serverSupabaseSecret() || !SUPABASE_URL) {
    return NextResponse.json(
      { error: "Run the latest database migration (20270101000020_prepaid_cancellation_fee.sql) or set SUPABASE_SECRET_KEY." },
      { status: 503 }
    );
  }

  const adminDb = createClient(SUPABASE_URL, serverSupabaseSecret(), {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: order, error: ordErr } = await adminDb
    .from("orders")
    .select("id,status,payment_status,total_inr,refunded_inr")
    .eq("id", orderId)
    .maybeSingle();
  if (ordErr || !order) {
    return NextResponse.json({ error: ordErr?.message || "Order not found." }, { status: 404 });
  }
  if (order.status !== "cancelled") {
    return NextResponse.json({ error: "Order must be cancelled before setting cancellation refund." }, { status: 400 });
  }
  if (!["paid", "partially_refunded"].includes(order.payment_status)) {
    return NextResponse.json({ error: "Order has no captured payment to refund." }, { status: 400 });
  }

  const refundable = Math.max(0, Math.round((Number(order.total_inr) - Number(order.refunded_inr ?? 0)) * 100) / 100);
  if (refundable <= 0) {
    return NextResponse.json({ error: "No refundable balance remains on this order." }, { status: 400 });
  }

  const appliedDeduction = Math.min(refundable, deductionInr);
  const netRefund = Math.max(0, Math.round((refundable - appliedDeduction) * 100) / 100);
  const reason =
    appliedDeduction > 0
      ? `Order cancelled - ${chargeName}: Rs ${appliedDeduction.toFixed(2)}`
      : "Order cancelled (Full refund - no charge)";

  const { data: existingRefunds } = await adminDb
    .from("refunds")
    .select("id,status")
    .eq("order_id", orderId)
    .in("status", ["pending", "failed"])
    .order("created_at", { ascending: false })
    .limit(1);
  const existing = existingRefunds?.[0] ?? null;

  let refundId: string | null = null;
  if (netRefund <= 0) {
    if (existing) {
      await adminDb.from("refunds").delete().eq("id", existing.id);
    }
    await adminDb.from("orders").update({ needs_attention: null }).eq("id", orderId);
    await adminDb.from("order_events").insert({
      order_id: orderId,
      status: null,
      title: "Cancellation charge finalized (Rs 0 refund)",
      note: note ? `${reason} - ${note}` : reason,
      customer_visible: true,
      created_by: auth.userId
    });
    return NextResponse.json({ ok: true, refund_id: null, amount_inr: 0, deduction_inr: appliedDeduction, reason });
  }

  if (existing) {
    const { data: updated, error: updErr } = await adminDb
      .from("refunds")
      .update({ amount_inr: netRefund, reason, status: "pending", error: null })
      .eq("id", existing.id)
      .select("id")
      .single();
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
    refundId = updated?.id ?? existing.id;
  } else {
    const { data: pay } = await adminDb
      .from("payments")
      .select("id")
      .eq("order_id", orderId)
      .in("status", ["captured", "partially_refunded"])
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    const { data: inserted, error: insErr } = await adminDb
      .from("refunds")
      .insert({
        order_id: orderId,
        payment_id: pay?.id ?? null,
        amount_inr: netRefund,
        reason,
        created_by: auth.userId
      })
      .select("id")
      .single();
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
    refundId = inserted?.id ?? null;
  }

  await adminDb
    .from("orders")
    .update({ needs_attention: `Refund of Rs ${netRefund.toFixed(2)} pending` })
    .eq("id", orderId);

  return NextResponse.json({
    ok: true,
    refund_id: refundId,
    amount_inr: netRefund,
    deduction_inr: appliedDeduction,
    reason
  });
}
