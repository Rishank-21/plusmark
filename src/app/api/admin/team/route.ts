import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database as BackendDatabase } from "@/lib/backend/database.types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { serverSupabase, serverSupabaseSecret } from "@/lib/server/supabase-admin";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { normaliseMobile, validateAccountPassword, validateEmail, validatePhone } from "@/lib/validation";

type AdminDb = SupabaseClient<BackendDatabase>;

function bearerFrom(request: Request): string {
  const h = request.headers.get("authorization") ?? "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
}

function callerClient(token: string): AdminDb {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  }) as unknown as AdminDb;
}

function isInvalidApiKeyError(message: string | null | undefined): boolean {
  return /invalid api key|invalid jwt|service_role|not configured/i.test(message ?? "");
}

function serverKeyHelpMessage(): string {
  return "Server key SUPABASE_SECRET_KEY on plusmark-admin was rejected by Supabase (Invalid API key). Update it with the Service Role key from Supabase Dashboard → Settings → API using `npx wrangler secret put SUPABASE_SECRET_KEY -c wrangler.admin.jsonc`, or use the SQL helper below.";
}

async function findAuthUserIdByEmail(
  caller: AdminDb,
  admin: AdminDb | null,
  email: string
): Promise<string | null> {
  const { data: prof } = await caller
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  if (prof?.id) return prof.id;

  if (!admin) return null;
  try {
    const { data: listed, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error || !listed?.users) return null;
    const match = listed.users.find((u) => (u.email ?? "").trim().toLowerCase() === email);
    return match?.id ?? null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const token = bearerFrom(request);
  const caller = callerClient(token);

  try {
    // profiles_read RLS allows public.is_admin() to read all admin profiles without service_role.
    const { data: rows, error } = await caller
      .from("profiles")
      .select("id,email,full_name,phone,role,blocked,created_at")
      .eq("role", "admin")
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const secretConfigured = Boolean(serverSupabaseSecret());
    let serverKeyValid = false;
    let serverKeyError: string | null = secretConfigured ? null : "SUPABASE_SECRET_KEY is not set on plusmark-admin.";

    let serviceAdmin: AdminDb | null = null;
    if (secretConfigured) {
      try {
        serviceAdmin = serverSupabase() as unknown as AdminDb;
        const probe = await serviceAdmin.auth.admin.listUsers({ page: 1, perPage: 1 });
        if (probe.error) {
          serverKeyError = probe.error.message;
          serviceAdmin = null;
        } else {
          serverKeyValid = true;
        }
      } catch (e) {
        serverKeyError = e instanceof Error ? e.message : "Could not verify service key.";
        serviceAdmin = null;
      }
    }

    const enriched = await Promise.all(
      (rows ?? []).map(async (row) => {
        let totpVerified: boolean | null = null;
        if (serviceAdmin) {
          try {
            const { data: factors } = await serviceAdmin.auth.admin.mfa.listFactors({ userId: row.id });
            totpVerified = Boolean(
              factors?.factors?.some((f) => f.factor_type === "totp" && f.status === "verified")
            );
          } catch {
            totpVerified = null;
          }
        }
        return {
          ...row,
          totp_verified: totpVerified,
          is_self: row.id === auth.userId
        };
      })
    );

    return NextResponse.json({
      admins: enriched,
      callerId: auth.userId,
      serverAdminKeyStatus: {
        configured: secretConfigured,
        valid: serverKeyValid,
        ...(serverKeyError ? { error: serverKeyError } : {})
      }
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not load administrators." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const token = bearerFrom(request);
  const caller = callerClient(token);

  const body = (await request.json().catch(() => null)) as {
    mode?: "create" | "promote";
    email?: string;
    fullName?: string;
    phone?: string;
    password?: string;
  } | null;

  const cleanEmail = (body?.email ?? "").trim().toLowerCase();
  const emailError = validateEmail(cleanEmail);
  if (emailError) return NextResponse.json({ error: emailError }, { status: 400 });

  const cleanName = (body?.fullName ?? "").trim();
  const rawPhone = (body?.phone ?? "").trim();
  let cleanPhone: string | null = null;
  if (rawPhone) {
    const phoneErr = validatePhone(rawPhone);
    if (phoneErr) return NextResponse.json({ error: phoneErr }, { status: 400 });
    cleanPhone = normaliseMobile(rawPhone);
  }

  const mode = body?.mode === "promote" ? "promote" : "create";

  let serviceAdmin: AdminDb | null = null;
  if (serverSupabaseSecret()) {
    try {
      serviceAdmin = serverSupabase() as unknown as AdminDb;
    } catch {
      serviceAdmin = null;
    }
  }

  try {
    let userId = await findAuthUserIdByEmail(caller, serviceAdmin, cleanEmail);

    if (mode === "create" && !userId) {
      const password = body?.password ?? "";
      const passErr = validateAccountPassword(password);
      if (passErr) return NextResponse.json({ error: passErr }, { status: 400 });

      if (!serviceAdmin) {
        return NextResponse.json(
          { code: "INVALID_SUPABASE_SECRET_KEY", error: serverKeyHelpMessage() },
          { status: 422 }
        );
      }

      const { data: created, error: createErr } = await serviceAdmin.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          ...(cleanName ? { full_name: cleanName } : {}),
          ...(cleanPhone ? { phone: cleanPhone } : {})
        }
      });

      if (createErr) {
        if (isInvalidApiKeyError(createErr.message)) {
          return NextResponse.json(
            { code: "INVALID_SUPABASE_SECRET_KEY", error: serverKeyHelpMessage() },
            { status: 422 }
          );
        }
        if (createErr.message?.toLowerCase().includes("already")) {
          userId = await findAuthUserIdByEmail(caller, serviceAdmin, cleanEmail);
        }
        if (!userId) {
          return NextResponse.json({ error: createErr.message || "Could not create user." }, { status: 400 });
        }
      } else {
        userId = created.user?.id ?? null;
      }
    }

    if (!userId) {
      return NextResponse.json(
        { error: "No account exists for that email yet. Choose Create new admin with a password instead." },
        { status: 404 }
      );
    }

    const { data: existingProf } = await caller
      .from("profiles")
      .select("id,full_name,phone")
      .eq("id", userId)
      .maybeSingle();

    let promotedViaService = false;
    if (serviceAdmin) {
      if (existingProf) {
        const { error: updateErr } = await serviceAdmin
          .from("profiles")
          .update({
            role: "admin",
            blocked: false,
            email: cleanEmail,
            full_name: cleanName || existingProf.full_name || null,
            ...(cleanPhone && !existingProf.phone ? { phone: cleanPhone } : {})
          })
          .eq("id", userId);
        if (!updateErr) promotedViaService = true;
        else if (!isInvalidApiKeyError(updateErr.message)) {
          return NextResponse.json({ error: updateErr.message }, { status: 400 });
        }
      } else {
        const { error: insertErr } = await serviceAdmin.from("profiles").insert({
          id: userId,
          email: cleanEmail,
          full_name: cleanName || cleanEmail.split("@")[0],
          phone: cleanPhone,
          role: "admin",
          blocked: false
        });
        if (!insertErr) promotedViaService = true;
        else if (!isInvalidApiKeyError(insertErr.message)) {
          return NextResponse.json({ error: insertErr.message }, { status: 400 });
        }
      }
    }

    if (!promotedViaService) {
      // Fallback: call admin_set_profile_role RPC with verified caller JWT (if migration 18 is applied)
      const { error: rpcErr } = await (caller as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
      }).rpc("admin_set_profile_role", {
        p_user_id: userId,
        p_role: "admin",
        p_blocked: false,
        p_full_name: cleanName || null,
        p_phone: cleanPhone
      });

      if (rpcErr) {
        return NextResponse.json(
          {
            code: "INVALID_SUPABASE_SECRET_KEY",
            error: serverKeyHelpMessage()
          },
          { status: 422 }
        );
      }
    }

    const adminUrl =
      (process.env.NEXT_PUBLIC_ADMIN_APP_URL ?? "").trim().replace(/\/$/, "") ||
      new URL(request.url).origin;

    return NextResponse.json({
      ok: true,
      mode: mode === "create" ? "created" : "promoted",
      admin: { id: userId, email: cleanEmail, fullName: cleanName || existingProf?.full_name || cleanEmail },
      loginUrl: `${adminUrl}/admin/login`
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not add administrator.";
    if (isInvalidApiKeyError(msg)) {
      return NextResponse.json({ code: "INVALID_SUPABASE_SECRET_KEY", error: serverKeyHelpMessage() }, { status: 422 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const token = bearerFrom(request);
  const caller = callerClient(token);

  const body = (await request.json().catch(() => null)) as {
    userId?: string;
    action?: "revoke" | "block" | "unblock";
  } | null;

  const targetId = (body?.userId ?? "").trim();
  const action = body?.action;
  if (!targetId || !action || !["revoke", "block", "unblock"].includes(action)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (targetId === auth.userId) {
    return NextResponse.json({ error: "You cannot revoke or block your own active administrator account." }, { status: 400 });
  }

  try {
    if (action === "revoke" || action === "block") {
      const { count } = await caller
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin")
        .eq("blocked", false);
      if ((count ?? 0) <= 1) {
        return NextResponse.json({ error: "At least one active administrator must remain." }, { status: 400 });
      }
    }

    const patch: BackendDatabase["public"]["Tables"]["profiles"]["Update"] =
      action === "revoke"
        ? { role: "customer" }
        : action === "block"
          ? { blocked: true }
          : { blocked: false };

    let updated = false;
    if (serverSupabaseSecret()) {
      try {
        const admin = serverSupabase() as unknown as AdminDb;
        const { error } = await admin.from("profiles").update(patch).eq("id", targetId);
        if (!error) updated = true;
        else if (!isInvalidApiKeyError(error.message)) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
      } catch {
        updated = false;
      }
    }

    if (!updated) {
      const { error: rpcErr } = await (caller as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
      }).rpc("admin_set_profile_role", {
        p_user_id: targetId,
        p_role: action === "revoke" ? "customer" : null,
        p_blocked: action === "block" ? true : action === "unblock" ? false : null,
        p_full_name: null,
        p_phone: null
      });
      if (rpcErr) {
        return NextResponse.json(
          { code: "INVALID_SUPABASE_SECRET_KEY", error: serverKeyHelpMessage() },
          { status: 422 }
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not update administrator.";
    return NextResponse.json({ error: isInvalidApiKeyError(msg) ? serverKeyHelpMessage() : msg }, { status: 500 });
  }
}
