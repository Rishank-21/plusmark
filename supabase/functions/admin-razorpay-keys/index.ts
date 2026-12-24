// Manage switchable Razorpay key profiles securely from Admin Panel.
// ALL mutations (create/update/replace, activate/swap, delete) strictly require:
//   1. Verified admin session (is_admin() + aal2)
//   2. A FRESH 6-digit TOTP authenticator code verified server-side against Supabase Auth GoTrue
// Plaintext `key_secret` and `webhook_secret` are NEVER returned to the browser.

import { adminClient, callerClient, json, preflight, requireEnv } from "../_shared/common.ts";
import { clearRazorpayConfigCache, razorpayFor } from "../_shared/razorpay.ts";

function maskKeyId(raw: string | null | undefined): string {
  const clean = (raw ?? "").trim();
  if (!clean) return "";
  if (clean.length <= 12) return `${clean.slice(0, 4)}••••${clean.slice(-2)}`;
  return `${clean.slice(0, 10)}••••${clean.slice(-4)}`;
}

async function verifyFreshTotp(bearerToken: string, totpCode: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const code = String(totpCode ?? "").replace(/\D/g, "");
  if (code.length !== 6) {
    return { ok: false, message: "Enter the 6-digit code from your authenticator app." };
  }

  const sbUrl = requireEnv("SUPABASE_URL").replace(/\/$/, "");
  const anonKey = requireEnv("SUPABASE_ANON_KEY");
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${bearerToken}`,
    "Content-Type": "application/json",
  };

  const userRes = await fetch(`${sbUrl}/auth/v1/user`, { headers });
  if (!userRes.ok) {
    return { ok: false, message: "Could not verify your authenticator factor. Please sign in again." };
  }
  const userData = await userRes.json();
  const factors = Array.isArray(userData?.factors) ? userData.factors : [];
  const totpFactor = factors.find(
    (f: { factor_type?: string; status?: string; id?: string }) =>
      f.factor_type === "totp" && f.status === "verified" && typeof f.id === "string",
  );
  if (!totpFactor?.id) {
    return { ok: false, message: "No verified TOTP authenticator is enrolled on this admin account." };
  }

  const challengeRes = await fetch(`${sbUrl}/auth/v1/factors/${totpFactor.id}/challenge`, {
    method: "POST",
    headers,
    body: JSON.stringify({}),
  });
  const challengeData = await challengeRes.json().catch(() => ({}));
  if (!challengeRes.ok || !challengeData?.id) {
    return { ok: false, message: "Could not start authenticator challenge." };
  }

  const verifyRes = await fetch(`${sbUrl}/auth/v1/factors/${totpFactor.id}/verify`, {
    method: "POST",
    headers,
    body: JSON.stringify({ challenge_id: challengeData.id, code }),
  });
  if (!verifyRes.ok) {
    return { ok: false, message: "Invalid or expired 6-digit TOTP code." };
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!bearerToken) return json(req, { error: "unauthorized" }, 401);

    const caller = callerClient(req);
    const [{ data: userData, error: userErr }, { data: isAdm }] = await Promise.all([
      caller.auth.getUser(bearerToken),
      caller.rpc("is_admin"),
    ]);
    if (userErr || !userData?.user || isAdm !== true) {
      return json(req, { error: "forbidden", message: "Admin MFA session required." }, 403);
    }
    const actorId = userData.user.id;

    const db = adminClient();
    const body = (await req.json().catch(() => ({}))) as {
      action?: "list" | "upsert" | "activate" | "delete" | "test";
      totp_code?: string;
      id?: string;
      label?: string;
      key_id?: string;
      key_secret?: string;
      webhook_secret?: string;
      set_active?: boolean;
    };

    const action = body.action ?? "list";
    const sbUrl = requireEnv("SUPABASE_URL").replace(/\/$/, "");
    const webhookUrl = `${sbUrl}/functions/v1/razorpay-webhook`;

    const loadMaskedList = async () => {
      const { data: rows, error } = await db
        .from("payment_gateway_profiles")
        .select("id,label,mode,key_id,key_secret,webhook_secret,is_active,created_at,updated_at")
        .eq("provider", "razorpay")
        .order("is_active", { ascending: false })
        .order("updated_at", { ascending: false });

      if (error) {
        return { tableAvailable: false, error: error.message, profiles: [] };
      }

      const profiles = (rows ?? []).map((r) => ({
        id: r.id,
        label: r.label,
        mode: r.mode,
        is_active: Boolean(r.is_active),
        key_id_masked: maskKeyId(r.key_id),
        has_key_secret: Boolean(r.key_secret),
        has_webhook_secret: Boolean(r.webhook_secret),
        updated_at: r.updated_at,
      }));
      return { tableAvailable: true, error: null, profiles };
    };

    const envKeyId = (Deno.env.get("RAZORPAY_KEY_ID") ?? "").trim();
    const envKeySecret = (Deno.env.get("RAZORPAY_KEY_SECRET") ?? "").trim();
    const envWebhookSecret = (Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? "").trim();
    const envFallback = {
      available: Boolean(envKeyId && envKeySecret),
      mode: envKeyId.startsWith("rzp_test_") ? "test" : "live",
      key_id_masked: maskKeyId(envKeyId),
      has_webhook_secret: Boolean(envWebhookSecret),
    };

    if (action === "list") {
      const list = await loadMaskedList();
      const { data: auditRows } = await db
        .from("payment_credential_audit")
        .select("id,action,label,key_id_masked,mode,created_at")
        .order("created_at", { ascending: false })
        .limit(12);
      return json(req, {
        ok: true,
        tableAvailable: list.tableAvailable,
        tableError: list.error,
        profiles: list.profiles,
        envFallback,
        webhookUrl,
        recentAudit: auditRows ?? [],
      });
    }

    if (action === "test") {
      let testKeyId = (body.key_id ?? "").trim();
      let testKeySecret = (body.key_secret ?? "").trim();
      let testLabel = body.label?.trim() || "Provided keys";

      if (!testKeyId || !testKeySecret) {
        if (body.id) {
          const { data: row } = await db
            .from("payment_gateway_profiles")
            .select("label,key_id,key_secret")
            .eq("id", body.id)
            .maybeSingle();
          if (!row) return json(req, { ok: false, error: "profile_not_found" }, 404);
          testKeyId = testKeyId || row.key_id;
          testKeySecret = testKeySecret || row.key_secret;
          testLabel = row.label;
        } else {
          const { data: activeRow } = await db
            .from("payment_gateway_profiles")
            .select("label,key_id,key_secret")
            .eq("provider", "razorpay")
            .eq("is_active", true)
            .maybeSingle();
          if (activeRow) {
            testKeyId = activeRow.key_id;
            testKeySecret = activeRow.key_secret;
            testLabel = activeRow.label;
          } else {
            testKeyId = envKeyId;
            testKeySecret = envKeySecret;
            testLabel = "Environment default";
          }
        }
      }

      if (!testKeyId || !testKeySecret) {
        return json(req, { ok: false, message: "No Razorpay key ID or secret available to test." }, 400);
      }

      const mode = testKeyId.startsWith("rzp_test_") ? "test" : "live";
      try {
        await razorpayFor({
          source: "db",
          profileId: body.id ?? null,
          label: testLabel,
          mode,
          keyId: testKeyId,
          keySecret: testKeySecret,
          webhookSecret: "",
        }).testConnection();
        return json(req, {
          ok: true,
          mode,
          label: testLabel,
          key_id_masked: maskKeyId(testKeyId),
          message: `Connected to Razorpay (${mode.toUpperCase()} mode) successfully.`,
        });
      } catch (e) {
        return json(req, {
          ok: false,
          mode,
          message: `Razorpay rejected these keys: ${(e as Error).message}`,
        }, 400);
      }
    }

    // All write/swap/delete operations require fresh server-verified TOTP
    const totpCheck = await verifyFreshTotp(bearerToken, body.totp_code ?? "");
    if (!totpCheck.ok) {
      return json(req, { ok: false, error: "totp_required", message: totpCheck.message }, 403);
    }

    if (action === "upsert") {
      const label = String(body.label ?? "").trim();
      const keyIdInput = String(body.key_id ?? "").trim();
      const keySecretInput = String(body.key_secret ?? "").trim();
      const webhookInput = typeof body.webhook_secret === "string" ? body.webhook_secret.trim() : undefined;

      if (!label || label.length > 80) {
        return json(req, { ok: false, message: "Label must be between 1 and 80 characters." }, 400);
      }

      if (body.id) {
        if (!/^[0-9a-f-]{36}$/i.test(body.id)) {
          return json(req, { ok: false, message: "Invalid profile id." }, 400);
        }
        const { data: existing } = await db
          .from("payment_gateway_profiles")
          .select("*")
          .eq("id", body.id)
          .maybeSingle();
        if (!existing) return json(req, { ok: false, message: "Profile not found." }, 404);

        const nextKeyId = keyIdInput || existing.key_id;
        if (!/^rzp_(test|live)_[A-Za-z0-9]+$/.test(nextKeyId)) {
          return json(req, { ok: false, message: "Key ID must start with rzp_live_ or rzp_test_." }, 400);
        }
        const nextMode = nextKeyId.startsWith("rzp_test_") ? "test" : "live";
        const nextKeySecret = keySecretInput || existing.key_secret;
        if (nextKeySecret.length < 8) {
          return json(req, { ok: false, message: "Key Secret looks too short." }, 400);
        }
        const nextWebhookSecret =
          webhookInput === undefined ? existing.webhook_secret : webhookInput || existing.webhook_secret;

        if (body.set_active) {
          await db.from("payment_gateway_profiles").update({ is_active: false }).eq("provider", "razorpay").eq("is_active", true);
        }
        const { error: updErr } = await db
          .from("payment_gateway_profiles")
          .update({
            label,
            mode: nextMode,
            key_id: nextKeyId,
            key_secret: nextKeySecret,
            webhook_secret: nextWebhookSecret,
            is_active: body.set_active !== undefined ? Boolean(body.set_active) : existing.is_active,
            updated_by: actorId,
          })
          .eq("id", body.id);
        if (updErr) return json(req, { ok: false, message: updErr.message }, 400);

        await db.from("payment_credential_audit").insert({
          action: "update",
          profile_id: body.id,
          label,
          key_id_masked: maskKeyId(nextKeyId),
          mode: nextMode,
          actor_id: actorId,
        });
      } else {
        if (!/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyIdInput)) {
          return json(req, { ok: false, message: "Key ID must start with rzp_live_ or rzp_test_." }, 400);
        }
        if (keySecretInput.length < 8) {
          return json(req, { ok: false, message: "Enter the Razorpay Key Secret." }, 400);
        }
        const mode = keyIdInput.startsWith("rzp_test_") ? "test" : "live";
        const activate = body.set_active !== false;
        if (activate) {
          await db.from("payment_gateway_profiles").update({ is_active: false }).eq("provider", "razorpay").eq("is_active", true);
        }
        const { data: created, error: insErr } = await db
          .from("payment_gateway_profiles")
          .insert({
            provider: "razorpay",
            label,
            mode,
            key_id: keyIdInput,
            key_secret: keySecretInput,
            webhook_secret: webhookInput || null,
            is_active: activate,
            updated_by: actorId,
          })
          .select("id")
          .single();
        if (insErr) return json(req, { ok: false, message: insErr.message }, 400);

        await db.from("payment_credential_audit").insert({
          action: "create",
          profile_id: created.id,
          label,
          key_id_masked: maskKeyId(keyIdInput),
          mode,
          actor_id: actorId,
        });
      }

      clearRazorpayConfigCache();
      const refreshed = await loadMaskedList();
      return json(req, { ok: true, profiles: refreshed.profiles });
    }

    if (action === "activate") {
      if (!body.id || !/^[0-9a-f-]{36}$/i.test(body.id)) {
        return json(req, { ok: false, message: "Invalid profile id." }, 400);
      }
      const { data: target } = await db
        .from("payment_gateway_profiles")
        .select("id,label,mode,key_id")
        .eq("id", body.id)
        .maybeSingle();
      if (!target) return json(req, { ok: false, message: "Profile not found." }, 404);

      await db.from("payment_gateway_profiles").update({ is_active: false }).eq("provider", "razorpay").eq("is_active", true);
      const { error: actErr } = await db
        .from("payment_gateway_profiles")
        .update({ is_active: true, updated_by: actorId })
        .eq("id", body.id);
      if (actErr) return json(req, { ok: false, message: actErr.message }, 400);

      await db.from("payment_credential_audit").insert({
        action: "activate",
        profile_id: target.id,
        label: target.label,
        key_id_masked: maskKeyId(target.key_id),
        mode: target.mode,
        actor_id: actorId,
      });

      clearRazorpayConfigCache();
      const refreshed = await loadMaskedList();
      return json(req, { ok: true, profiles: refreshed.profiles });
    }

    if (action === "delete") {
      if (!body.id || !/^[0-9a-f-]{36}$/i.test(body.id)) {
        return json(req, { ok: false, message: "Invalid profile id." }, 400);
      }
      const { data: target } = await db
        .from("payment_gateway_profiles")
        .select("id,label,mode,key_id")
        .eq("id", body.id)
        .maybeSingle();
      if (!target) return json(req, { ok: false, message: "Profile not found." }, 404);

      const { error: delErr } = await db.from("payment_gateway_profiles").delete().eq("id", body.id);
      if (delErr) return json(req, { ok: false, message: delErr.message }, 400);

      await db.from("payment_credential_audit").insert({
        action: "delete",
        profile_id: target.id,
        label: target.label,
        key_id_masked: maskKeyId(target.key_id),
        mode: target.mode,
        actor_id: actorId,
      });

      clearRazorpayConfigCache();
      const refreshed = await loadMaskedList();
      return json(req, { ok: true, profiles: refreshed.profiles });
    }

    return json(req, { ok: false, message: "Unknown action." }, 400);
  } catch (e) {
    console.error("admin-razorpay-keys", e);
    return json(req, { ok: false, message: (e as Error).message || "Internal error." }, 500);
  }
});
