// Multi-provider 3PL tracking webhook receiver:
// Supports Shiprocket (?provider=shiprocket), Delhivery (?provider=delhivery),
// Amazon Shipping (?provider=amazon_shipping), and Custom 3PL (?provider=custom).
import { adminClient, timingSafeEqual } from "../_shared/common.ts";

const jsonRes = (b: unknown = { ok: true }, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

function normalize3plStatus(rawStatus: string | number | null | undefined): string {
  const s = String(rawStatus ?? "").trim().toLowerCase();
  if (!s) return "in_transit";
  if (/(^|[_\s-])(delivered|dlvd|pod_captured|shipment_delivered)([_\s-]|$)/.test(s) || s === "7") return "delivered";
  if (/(out[\s_-]*for[\s_-]*delivery|ofd)/.test(s) || s === "17") return "out_for_delivery";
  if (/(rto|returned|return_to_origin|undelivered_rto|dto)/.test(s) || s === "9" || s === "10" || s === "14") return "returned";
  if (/(cancel|failed|lost|damaged|ndr|exception|undelivered|pickup_exception)/.test(s) || s === "8" || s === "12") return "failed";
  if (/(manifest|pickup[\s_-]*(scheduled|requested)|new|booked|label|pending|awaiting)/.test(s) || s === "1" || s === "2" || s === "3") return "pending";
  if (/(picked[\s_-]*up|shipped|dispatched|handed[\s_-]*over)/.test(s) || s === "6" || s === "19") return "dispatched";
  return "in_transit";
}

function normalizeWebhookPayload(
  provider: string,
  // deno-lint-ignore no-explicit-any
  body: any
): {
  awb: string;
  eventType: string;
  status: string;
  location: string | null;
  activity: string;
  eventTime: string;
  etaTo: string | null;
  checkpoints: unknown[] | null;
} | null {
  if (!body || typeof body !== "object") return null;

  if (provider === "shiprocket") {
    const awb = String(body.awb ?? body.awb_code ?? body.tracking_number ?? "").trim();
    if (!awb) return null;
    const rawStatus = String(body.current_status ?? body.shipment_status ?? body.status ?? "").trim();
    const scans = Array.isArray(body.scans)
      // deno-lint-ignore no-explicit-any
      ? body.scans.map((sc: any) => ({
          at: sc.date ? new Date(sc.date).toISOString() : new Date().toISOString(),
          status: String(sc.status ?? sc.activity ?? ""),
          location: sc.location ?? null,
          activity: String(sc.activity ?? sc.status ?? "Scan")
        }))
      : null;
    return {
      awb,
      eventType: rawStatus || "shiprocket.scan",
      status: normalize3plStatus(rawStatus),
      location: body.current_location ?? scans?.[0]?.location ?? null,
      activity: rawStatus || scans?.[0]?.activity || "Shiprocket tracking update",
      eventTime: body.current_timestamp ? new Date(body.current_timestamp).toISOString() : new Date().toISOString(),
      etaTo: body.etd ? String(body.etd).slice(0, 10) : null,
      checkpoints: scans
    };
  }

  if (provider === "delhivery") {
    const sh = body.Shipment ?? body.shipment ?? body;
    const st = sh?.Status ?? sh?.status ?? {};
    const awb = String(sh?.AWB ?? sh?.waybill ?? body.waybill ?? "").trim();
    if (!awb) return null;
    const rawStatus = String(st.Status ?? st.status ?? body.status ?? "").trim();
    return {
      awb,
      eventType: rawStatus || "delhivery.scan",
      status: normalize3plStatus(rawStatus),
      location: st.StatusLocation ?? sh?.Destination ?? null,
      activity: st.Instructions ?? rawStatus ?? "Delhivery scan update",
      eventTime: st.StatusDateTime ? new Date(st.StatusDateTime).toISOString() : new Date().toISOString(),
      etaTo: sh?.ExpectedDeliveryDate ? String(sh.ExpectedDeliveryDate).slice(0, 10) : null,
      checkpoints: null
    };
  }

  if (provider === "amazon_shipping") {
    const detail = body.detail ?? body.payload ?? body;
    const awb = String(detail.trackingId ?? detail.tracking_id ?? body.trackingId ?? "").trim();
    if (!awb) return null;
    const rawStatus = String(detail.eventCode ?? detail.status ?? detail.summary?.status ?? "").trim();
    const loc = detail.location
      ? [detail.location.city, detail.location.stateOrRegion].filter(Boolean).join(", ")
      : null;
    return {
      awb,
      eventType: rawStatus || "amazon.tracking",
      status: normalize3plStatus(rawStatus),
      location: loc,
      activity: rawStatus || "Amazon Shipping scan update",
      eventTime: detail.eventTime ? new Date(detail.eventTime).toISOString() : new Date().toISOString(),
      etaTo: detail.promisedDeliveryDate ? String(detail.promisedDeliveryDate).slice(0, 10) : null,
      checkpoints: null
    };
  }

  const awb = String(body.awb ?? body.tracking_number ?? body.trackingId ?? "").trim();
  if (!awb) return null;
  const rawStatus = String(body.status ?? body.event ?? "").trim();
  return {
    awb,
    eventType: rawStatus || `${provider}.webhook`,
    status: normalize3plStatus(rawStatus),
    location: body.location ?? null,
    activity: body.activity ?? rawStatus ?? "Carrier scan update",
    eventTime: body.event_time ? new Date(body.event_time).toISOString() : new Date().toISOString(),
    etaTo: body.eta ? String(body.eta).slice(0, 10) : null,
    checkpoints: Array.isArray(body.checkpoints) ? body.checkpoints : null
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonRes({ error: "method_not_allowed" }, 405);

  const url = new URL(req.url);
  const provider = (url.searchParams.get("provider") ?? "shiprocket").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(provider)) {
    return jsonRes({ error: "invalid_provider" }, 400);
  }
  const db = adminClient();

  // Enforce mandatory configured webhook secret via request headers (never URL query strings)
  const { data: provRow } = await db
    .from("logistics_providers")
    .select("webhook_secret")
    .eq("id", provider)
    .maybeSingle();

  const envSecretKey = `${provider.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}_WEBHOOK_SECRET`;
  const expectedSecret = (
    (provRow?.webhook_secret as string | null) ??
    Deno.env.get(envSecretKey) ??
    ""
  ).trim();

  if (!expectedSecret) {
    return jsonRes({ error: "webhook_secret_not_configured" }, 401);
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const provided = (
    req.headers.get("x-api-key") ??
    req.headers.get("x-webhook-secret") ??
    bearerToken
  ).trim();
  if (!provided || !timingSafeEqual(expectedSecret, provided)) {
    return jsonRes({ error: "invalid_webhook_secret" }, 401);
  }

  const rawText = await req.text();
  if (rawText.length > 262_144) {
    return jsonRes({ error: "payload_too_large" }, 413);
  }
  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonRes({ error: "bad_json" }, 400);
  }

  const normalized = normalizeWebhookPayload(provider, body);
  if (!normalized) {
    return jsonRes({ ok: false, error: "missing_awb" }, 400);
  }

  const eventId = `${provider}:${normalized.awb}:${normalized.eventType}:${normalized.eventTime}`;
  const { error: logErr } = await db.from("shipment_webhook_events").insert({
    id: eventId,
    provider,
    event_type: normalized.eventType,
    tracking_number: normalized.awb,
    payload: body,
    processed: false
  });
  if (logErr && logErr.code === "23505") {
    return jsonRes({ ok: true, duplicate: true });
  }

  try {
    const { data, error } = await db.rpc("process_logistics_webhook_update", {
      p_tracking_number: normalized.awb,
      p_status: normalized.status,
      p_location: normalized.location,
      p_activity: normalized.activity,
      p_event_time: normalized.eventTime,
      p_eta_to: normalized.etaTo,
      p_tracking_events: normalized.checkpoints,
      p_raw: body
    });
    if (error) throw error;
    await db.from("shipment_webhook_events").update({ processed: true }).eq("id", eventId);
    return jsonRes({ ok: true, result: data });
  } catch (err) {
    const msg = String((err as Error).message ?? err).slice(0, 400);
    await db.from("shipment_webhook_events").update({ error: msg }).eq("id", eventId);
    return jsonRes({ ok: false, error: msg }, 500);
  }
});
