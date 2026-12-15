import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/**
 * Verifies an admin caller strictly using their Supabase Bearer JWT (RLS + profiles.role === "admin"
 * + MFA aal2). Works on Cloudflare Workers without needing SUPABASE_SECRET_KEY.
 */
export async function verifyCallerAdmin(
  request: Request
): Promise<{ ok: true; userId: string; email: string | null } | { ok: false; response: NextResponse }> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return { ok: false, response: NextResponse.json({ error: "Sign in as an administrator." }, { status: 401 }) };
  }
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { ok: false, response: NextResponse.json({ error: "Supabase is not configured." }, { status: 503 }) };
  }

  const client = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: userRes, error: userErr } = await client.auth.getUser(token);
  if (userErr || !userRes.user) {
    return { ok: false, response: NextResponse.json({ error: "Sign in as an administrator." }, { status: 401 }) };
  }
  const [{ data: profile, error: profErr }, { data: isAdm, error: admErr }] = await Promise.all([
    client.from("profiles").select("role").eq("id", userRes.user.id).maybeSingle(),
    client.rpc("is_admin")
  ]);
  if (profErr || admErr || profile?.role !== "admin" || isAdm !== true) {
    return { ok: false, response: NextResponse.json({ error: "Administrator access is required." }, { status: 403 }) };
  }
  const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel(token);
  if (aal?.currentLevel !== "aal2") {
    return { ok: false, response: NextResponse.json({ error: "Two-factor verification required." }, { status: 403 }) };
  }
  return { ok: true, userId: userRes.user.id, email: userRes.user.email ?? null };
}
