// Sends an AWB Cancellation / RTO (Return to Origin) signal to the configured 3PL courier API
// when a customer or Admin cancels an order whose shipment is already booked or on the way.
import { adminClient, callerClient, callerUserId, json, preflight, timingSafeEqual } from "../_shared/common.ts";

// deno-lint-ignore no-explicit-any
async function callCourierCancelOrRto(sh: any, prov: any, actionMode: "cancel" | "rto", reason: string) {
  const awb = String(sh.tracking_number ?? "").trim();
  if (!prov || prov.mode !== "live") {
    return {
      providerStatus: prov ? "sandbox_rto_signalled" : "manual_rto_noted",
      activity: actionMode === "rto"
        ? `RTO signalled (${prov ? `${prov.name} Sandbox` : "Manual courier"}): ${reason}`
        : `Pickup cancelled (${prov ? `${prov.name} Sandbox` : "Manual courier"}): ${reason}`,
      raw: { sandbox: true, actionMode, awb, reason, at: new Date().toISOString() }
    };
  }

  const adapter = String(prov.adapter_type || prov.id || "custom");
  const creds = (prov.credentials ?? {}) as Record<string, string>;

  if (adapter === "shiprocket") {
    const email = (creds.email || Deno.env.get("SHIPROCKET_EMAIL") || "").trim();
    const password = (creds.password || Deno.env.get("SHIPROCKET_PASSWORD") || "").trim();
    if (!email || !password) throw new Error("Shiprocket credentials missing for RTO/cancel.");
    const authRes = await fetch("https://apiv2.shiprocket.in/v1/external/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const authJson = await authRes.json().catch(() => ({}));
    if (!authRes.ok || !authJson?.token) {
      throw new Error(`Shiprocket auth failed (${authRes.status})`);
    }
    const res = await fetch("https://apiv2.shiprocket.in/v1/external/orders/cancel/shipment/awbs", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${authJson.token}` },
      body: JSON.stringify({ awbs: [awb] })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Shiprocket RTO/cancel failed (${res.status}): ${body.message || ""}`);
    }
    return {
      providerStatus: "shiprocket_awb_cancelled",
      activity: actionMode === "rto" ? `Shiprocket RTO/Cancel requested for AWB ${awb}` : `Shiprocket AWB ${awb} cancelled`,
      raw: body
    };
  }

  if (adapter === "delhivery") {
    const token = (creds.apiToken || Deno.env.get("DELHIVERY_API_TOKEN") || "").trim();
    if (!token) throw new Error("Delhivery token missing for RTO/cancel.");
    const host = String(creds.useStaging ?? "").trim().toLowerCase() === "true"
      ? "https://staging-express.delhivery.com"
      : "https://track.delhivery.com";
    const res = await fetch(`${host}/api/p/edit`, {
      method: "POST",
      headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ waybill: awb, cancellation: "true" })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Delhivery RTO/cancel failed (${res.status}): ${body.error || ""}`);
    }
    return {
      providerStatus: "delhivery_rto_signalled",
      activity: `Delhivery cancellation / RTO signalled for waybill ${awb}`,
      raw: body
    };
  }

  if (adapter === "custom") {
    const targetUrl = String((actionMode === "rto" ? creds.rtoUrl : "") || creds.cancelUrl || "").trim();
    if (!targetUrl) {
      return {
        providerStatus: "custom_manual_rto_noted",
        activity: `Manual courier intercept required (${prov.name}): notify courier to RTO AWB ${awb}`,
        raw: { note: "No live cancelUrl/rtoUrl configured on custom provider", awb }
      };
    }
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
    if (String(creds.extraHeadersJson ?? "").trim()) {
      try {
        const parsed = JSON.parse(String(creds.extraHeadersJson).trim()) as Record<string, unknown>;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "string" && k.trim()) headers[k.trim()] = v;
          }
        }
      } catch {
        /* ignore invalid optional header JSON */
      }
    }
    if (String(creds.authHeader ?? "").trim()) headers.Authorization = String(creds.authHeader).trim();

    const res = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ awb, action: actionMode, reason, shipmentId: sh.provider_shipment_id || awb })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`${prov.name} ${actionMode} endpoint error (${res.status})`);
    }
    return {
      providerStatus: `${prov.id}_${actionMode}_sent`,
      activity: `${prov.name} ${actionMode.toUpperCase()} signal accepted for AWB ${awb}`,
      raw: body
    };
  }

  if (adapter === "amazon_shipping") {
    const clientId = (creds.clientId ?? "").trim();
    const clientSecret = (creds.clientSecret ?? "").trim();
    const refreshToken = (creds.refreshToken ?? "").trim();
    const shipRef = String(sh.provider_shipment_id || awb).trim();
    if (clientId && clientSecret && refreshToken && shipRef) {
      const tokenRes = await fetch("https://api.amazon.com/auth/o2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret
        }).toString()
      });
      const tJson = await tokenRes.json().catch(() => ({}));
      if (tokenRes.ok && tJson?.access_token) {
        const cancelRes = await fetch(
          `https://sellingpartnerapi-eu.amazon.com/shipping/v2/shipments/${encodeURIComponent(shipRef)}/cancel`,
          {
            method: "PUT",
            headers: {
              "x-amz-access-token": tJson.access_token,
              "x-amzn-shipping-business-id": creds.businessId?.trim() || "AmazonShipping_IN",
              "Content-Type": "application/json"
            },
            body: "{}"
          }
        );
        if (!cancelRes.ok) {
          throw new Error(`Amazon Shipping RTO/cancel failed (${cancelRes.status})`);
        }
        return {
          providerStatus: "amazon_rto_sent",
          activity: `Amazon Shipping shipment ${shipRef} cancelled / RTO requested`,
          raw: { shipRef, at: new Date().toISOString() }
        };
      }
    }
  }

  return {
    providerStatus: `${prov.id}_rto_noted`,
    activity: `${prov.name} RTO requested for ${awb}`,
    raw: { provider: prov.id, awb, actionMode, reason }
  };
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const body = await req.json().catch(() => ({}));
  const orderId = String(body?.order_id ?? body?.orderId ?? "").trim();
  const guestToken = body?.guest_token ? String(body.guest_token) : null;
  const reason = String(body?.reason ?? "Order cancelled on the way — RTO requested").slice(0, 240);
  const requestedMode = body?.mode === "cancel" ? "cancel" : "rto";

  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    return json(req, { ok: false, error: "bad_order_id" }, 400);
  }

  // Authorize caller: admin session, internal job secret, or order owner / guest token
  const jobSecret = Deno.env.get("NOTIFICATION_JOB_SECRET") ?? "";
  const providedSecret = req.headers.get("x-job-secret") ?? "";
  let authorized = jobSecret.length >= 16 && providedSecret.length > 0 && timingSafeEqual(jobSecret, providedSecret);

  const caller = callerClient(req);
  if (!authorized) {
    const { data: isAdm } = await caller.rpc("is_admin");
    if (isAdm === true) authorized = true;
  }

  const db = adminClient();
  if (!authorized) {
    const uid = await callerUserId(req);
    const { data: ord } = await db
      .from("orders")
      .select("id,user_id,guest_token,status")
      .eq("id", orderId)
      .maybeSingle();
    if (ord && ord.status === "cancelled") {
      const uidMatches = uid !== null && ord.user_id === uid;
      const guestMatches = Boolean(
        guestToken &&
          guestToken.length > 10 &&
          ord.guest_token &&
          timingSafeEqual(String(ord.guest_token), guestToken)
      );
      if (uidMatches || guestMatches) authorized = true;
    }
  }
  if (!authorized) {
    return json(req, { ok: false, error: "forbidden" }, 403);
  }
  const [{ data: shipments }, { data: provs }] = await Promise.all([
    db.from("shipments").select("*").eq("order_id", orderId),
    db.from("logistics_providers").select("*")
  ]);

  const active = (shipments ?? []).filter((s) => !["delivered", "failed", "returned"].includes(String(s.status ?? "")));
  if (active.length === 0) {
    return json(req, { ok: true, signalled: 0, message: "No active shipments require RTO." });
  }

  const provMap = new Map((provs ?? []).map((p) => [p.id, p]));
  const results: { shipmentId: string; awb: string | null; ok: boolean; status?: string; error?: string }[] = [];

  for (const sh of active) {
    const provId = sh.provider && sh.provider !== "manual" ? sh.provider : sh.carrier_id;
    const provCfg = provId ? provMap.get(provId) : null;
    const isTransit = ["dispatched", "in_transit", "out_for_delivery"].includes(String(sh.status ?? ""));
    const actionMode: "cancel" | "rto" = requestedMode === "cancel" && !isTransit ? "cancel" : "rto";
    const dbTargetStatus = actionMode === "rto" ? "returned" : "failed";

    try {
      const outcome = await callCourierCancelOrRto(sh, provCfg, actionMode, reason);
      await db.rpc("_mark_shipment_rto", {
        p_shipment_id: sh.id,
        p_status: dbTargetStatus,
        p_activity: outcome.activity,
        p_provider_status: outcome.providerStatus,
        p_raw: outcome.raw
      });
      results.push({ shipmentId: sh.id, awb: sh.tracking_number, ok: true, status: dbTargetStatus });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Courier RTO signal failed";
      await db.rpc("_mark_shipment_rto", {
        p_shipment_id: sh.id,
        p_status: "returned",
        p_activity: `RTO API failed (${msg}) — intercept AWB manually`,
        p_provider_status: "rto_api_failed",
        p_raw: { error: msg, at: new Date().toISOString() }
      });
      results.push({ shipmentId: sh.id, awb: sh.tracking_number, ok: false, error: msg });
    }
  }

  return json(req, { ok: true, signalled: results.length, results });
});
