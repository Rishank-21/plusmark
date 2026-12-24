// Sends instant high-priority FCM HTTP v1 push notifications to registered Plusmark Admin Android devices.
// Auth: either `x-job-secret` matching PUSH_WEBHOOK_SECRET / AUTO_DISPATCH_SECRET (for DB webhooks)
//       OR a signed-in admin JWT (for manual test pushes from Admin).
// Required secret: FCM_SERVICE_ACCOUNT_JSON (Firebase Admin SDK service account JSON for project ecomm-9935d).

import { adminClient, callerUserId, json, preflight, timingSafeEqual } from "../_shared/common.ts";

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

function base64Url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const bin = atob(cleaned);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, new TextEncoder().encode(unsigned)),
  );
  const assertion = `${unsigned}.${base64Url(sig)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) {
    throw new Error(`oauth_token_failed_${res.status}`);
  }
  const data = await res.json();
  return String(data.access_token ?? "");
}

function channelForKind(kind: string): string {
  if (kind === "new_order") return "plusmark_new_orders";
  if (kind === "order_cancelled" || kind === "auto_failed") return "plusmark_order_alerts";
  return "plusmark_order_updates";
}

Deno.serve(async (req) => {
  const pf = preflight(req);
  if (pf) return pf;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const db = adminClient();

  // Verify webhook secret or admin JWT
  const expectedSecret = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? Deno.env.get("AUTO_DISPATCH_SECRET") ?? "";
  const suppliedSecret = req.headers.get("x-job-secret") ?? "";
  let authorized = expectedSecret.length > 0 && suppliedSecret.length > 0 && timingSafeEqual(suppliedSecret, expectedSecret);

  if (!authorized) {
    const uid = await callerUserId(req);
    if (!uid) return json(req, { error: "unauthorized" }, 401);
    const { data: prof } = await db.from("profiles").select("role").eq("id", uid).maybeSingle();
    if (prof?.role !== "admin") return json(req, { error: "forbidden" }, 403);
    authorized = true;
  }

  const rawSa = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if (!rawSa) {
    return json(req, { error: "missing_fcm_service_account_secret" }, 500);
  }
  const sa = JSON.parse(rawSa) as ServiceAccount;
  const projectId = sa.project_id;
  if (!projectId || !sa.client_email || !sa.private_key) {
    return json(req, { error: "invalid_fcm_service_account" }, 500);
  }

  const body = await req.json().catch(() => ({}));
  // Supports direct invocation OR Supabase Database Webhook payload ({ record: ... })
  const rec = (body.record ?? body) as Record<string, unknown>;
  const notificationId = String(rec.id ?? body.notification_id ?? "");
  const orderId = String(rec.order_id ?? body.order_id ?? "");
  const kind = String(rec.kind ?? body.kind ?? "new_order");
  const title = String(rec.title ?? body.title ?? "Plusmark Order Alert");
  const messageBody = String(rec.body ?? body.body ?? "Tap to open in Plusmark Admin.");
  const actionHref = String(
    rec.action_href ?? body.action_href ?? (orderId ? `/admin/orders/${orderId}` : "/admin/orders"),
  );

  const { data: tokens, error: tokErr } = await db
    .from("admin_push_tokens")
    .select("id, fcm_token");
  if (tokErr) return json(req, { error: tokErr.message }, 500);
  if (!tokens || tokens.length === 0) {
    return json(req, { ok: true, sent: 0, message: "no_registered_admin_devices" });
  }

  const accessToken = await getGoogleAccessToken(sa);
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
  const channelId = channelForKind(kind);

  let sent = 0;
  let removed = 0;
  const errors: string[] = [];

  for (const row of tokens) {
    const res = await fetch(fcmUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: row.fcm_token,
          data: {
            notification_id: notificationId,
            order_id: orderId,
            kind,
            title,
            body: messageBody,
            action_href: actionHref,
          },
          android: {
            priority: "HIGH",
            notification: {
              channel_id: channelId,
              title,
              body: messageBody,
              icon: "ic_stat_plusmark",
              color: "#04296B",
              default_sound: true,
            },
          },
        },
      }),
    });

    if (res.ok) {
      sent += 1;
    } else {
      const errText = await res.text();
      if (errText.includes("UNREGISTERED") || errText.includes("INVALID_ARGUMENT")) {
        await db.from("admin_push_tokens").delete().eq("id", row.id);
        removed += 1;
      } else {
        errors.push(`token_${row.id}: ${res.status}`);
      }
    }
  }

  return json(req, { ok: true, sent, removed, errors });
});
