import { NextResponse } from "next/server";
import { createClient, type User } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { requestUser } from "@/lib/server/request-auth";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

type AdminResult = { user: User; response?: never } | { user?: never; response: NextResponse };

function bearerTokenFrom(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/** Server-side admin gate for media routes; the profile role is the authority. */
export async function requestAdmin(request: Request): Promise<AdminResult> {
  const user = await requestUser(request);
  if (!user) {
    return { response: NextResponse.json({ error: "Sign in as an administrator." }, { status: 401 }) };
  }

  // Primary check: caller's own Bearer JWT via profiles_read RLS + MFA aal2,
  // so media signing enforces the exact same security bar as /api/admin/*.
  const token = bearerTokenFrom(request);
  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    const client = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const [{ data, error }, { data: isAdm, error: admErr }] = await Promise.all([
      client.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      client.rpc("is_admin")
    ]);
    if (!error && !admErr) {
      if (data?.role !== "admin" || isAdm !== true) {
        return { response: NextResponse.json({ error: "Administrator access is required." }, { status: 403 }) };
      }
      const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel(token);
      if (aal?.currentLevel !== "aal2") {
        return { response: NextResponse.json({ error: "Two-factor verification required." }, { status: 403 }) };
      }
      return { user };
    }
  }

  return { response: NextResponse.json({ error: "The administrator check could not be completed." }, { status: 503 }) };
}
