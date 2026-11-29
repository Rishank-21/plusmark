import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

let cachedAdmin: SupabaseClient<Database> | null = null;
let cachedKeySignature = "";

function sanitizeEnvSecret(raw: string | undefined): string {
  if (!raw) return "";
  return raw.trim().replace(/^["']|["']$/g, "").trim();
}

export function serverSupabaseSecret(): string {
  return sanitizeEnvSecret(process.env.SUPABASE_SECRET_KEY) || sanitizeEnvSecret(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Server-only client. The service-role key must never reach the browser bundle. */
export function serverSupabase(): SupabaseClient<Database> {
  const url = sanitizeEnvSecret(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = serverSupabaseSecret();
  if (!url || !key) throw new Error("Server Supabase credentials are not configured.");
  const sig = `${url}|${key}`;
  if (!cachedAdmin || cachedKeySignature !== sig) {
    cachedAdmin = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    cachedKeySignature = sig;
  }
  return cachedAdmin;
}
