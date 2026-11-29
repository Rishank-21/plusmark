import { NextResponse } from "next/server";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { Database as BackendDatabase } from "@/lib/backend/database.types";
import { serverSupabase } from "@/lib/server/supabase-admin";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export interface GuestOrderClaimRef {
  id: string;
  token: string;
}

export interface ClaimGuestResult {
  ok: boolean;
  orders_linked: number;
  addresses_added: number;
}

type AdminDb = SupabaseClient<BackendDatabase>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PIN_RE = /^[1-9][0-9]{5}$/;
const MOBILE_RE = /^[6-9][0-9]{9}$/;

function normaliseIndianPhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return MOBILE_RE.test(digits) ? digits : null;
}

function escapeLikeLiteral(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function stringField(obj: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

interface ParsedAddressInsert {
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
}

function parseOrderAddress(
  raw: unknown,
  fallbackName: string | null,
  fallbackPhone: string | null
): ParsedAddressInsert | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const line1 = stringField(obj, "line1", "address1", "street");
  const city = stringField(obj, "city", "district");
  const state = stringField(obj, "state");
  const pincode = stringField(obj, "pincode", "postalCode", "zip")?.replace(/\s+/g, "") ?? "";
  const recipient_name =
    stringField(obj, "recipientName", "recipient_name", "name", "fullName") ?? fallbackName ?? "";
  const phone = normaliseIndianPhone(stringField(obj, "phone", "mobile") ?? fallbackPhone ?? "");

  if (!line1 || !city || !state || !PIN_RE.test(pincode) || !recipient_name || !phone) {
    return null;
  }

  return {
    label: stringField(obj, "label") ?? "Home",
    recipient_name,
    phone,
    line1,
    line2: stringField(obj, "line2"),
    landmark: stringField(obj, "landmark"),
    city,
    state,
    pincode
  };
}

function addrKey(line1: string, pincode: string, phone: string): string {
  return `${line1.trim().toLowerCase()}::${pincode.trim()}::${normaliseIndianPhone(phone) ?? phone.trim()}`;
}

export function extractBearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export function parseGuestOrderRefs(body: unknown): GuestOrderClaimRef[] {
  if (!body || typeof body !== "object") return [];
  const raw = (body as { guestOrders?: unknown }).guestOrders;
  if (!Array.isArray(raw)) return [];
  const out: GuestOrderClaimRef[] = [];
  for (const item of raw.slice(0, 25)) {
    if (!item || typeof item !== "object") continue;
    const id = typeof (item as { id?: unknown }).id === "string" ? (item as { id: string }).id.trim() : "";
    const token =
      typeof (item as { token?: unknown }).token === "string" ? (item as { token: string }).token.trim() : "";
    if (UUID_RE.test(id) && token.length >= 16) out.push({ id, token });
  }
  return out;
}

export async function verifyCallerUserByToken(
  token: string
): Promise<{ ok: true; user: User } | { ok: false; response: NextResponse }> {
  if (!token) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 }) };
  }
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: "Supabase is not configured." }, { status: 503 })
    };
  }
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, response: NextResponse.json({ ok: false, error: "Invalid session." }, { status: 401 }) };
  }
  return { ok: true, user: data.user };
}

export async function claimGuestHistoryForVerifiedUser(
  user: User,
  guestOrders: GuestOrderClaimRef[]
): Promise<ClaimGuestResult> {
  const admin = serverSupabase() as unknown as AdminDb;
  const email = (user.email ?? "").trim().toLowerCase();
  const isConfirmed = Boolean(user.email_confirmed_at);
  let ordersLinked = 0;

  if (email && isConfirmed) {
    const { data: emailLinked } = await admin
      .from("orders")
      .update({ user_id: user.id, updated_at: new Date().toISOString() })
      .is("user_id", null)
      .ilike("email", escapeLikeLiteral(email))
      .select("id");
    ordersLinked += emailLinked?.length ?? 0;

    await admin
      .from("coupon_redemptions")
      .update({ user_id: user.id })
      .is("user_id", null)
      .ilike("email", escapeLikeLiteral(email));
  }

  for (const ref of guestOrders) {
    const { data: tokenLinked } = await admin
      .from("orders")
      .update({ user_id: user.id, updated_at: new Date().toISOString() })
      .eq("id", ref.id)
      .eq("guest_token", ref.token)
      .is("user_id", null)
      .select("id");
    ordersLinked += tokenLinked?.length ?? 0;
  }

  const { data: userOrders } = await admin
    .from("orders")
    .select("id, customer_name, phone, shipping_address, billing_address, placed_at")
    .eq("user_id", user.id)
    .order("placed_at", { ascending: false })
    .limit(50);

  if (!userOrders || userOrders.length === 0) {
    return { ok: true, orders_linked: ordersLinked, addresses_added: 0 };
  }

  const orderIds = userOrders.map((o) => o.id);
  await admin.from("returns").update({ user_id: user.id }).is("user_id", null).in("order_id", orderIds);

  const latest = userOrders[0];
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, phone")
    .eq("id", user.id)
    .maybeSingle();

  const latestShipObj =
    latest.shipping_address && typeof latest.shipping_address === "object" && !Array.isArray(latest.shipping_address)
      ? (latest.shipping_address as Record<string, unknown>)
      : {};
  const candidateName =
    latest.customer_name?.trim() || stringField(latestShipObj, "recipientName", "recipient_name", "name") || null;
  const candidatePhone = normaliseIndianPhone(latest.phone ?? stringField(latestShipObj, "phone"));

  const profilePatch: { full_name?: string; phone?: string } = {};
  if (!profile?.full_name?.trim() && candidateName) profilePatch.full_name = candidateName;
  if (!profile?.phone?.trim() && candidatePhone) profilePatch.phone = candidatePhone;
  if (Object.keys(profilePatch).length > 0) {
    const { error: profErr } = await admin.from("profiles").update(profilePatch).eq("id", user.id);
    if (profErr && profilePatch.full_name && profilePatch.phone) {
      await admin.from("profiles").update({ full_name: profilePatch.full_name }).eq("id", user.id);
    }
  }

  const { data: existingAddrs } = await admin
    .from("addresses")
    .select("line1, pincode, phone, is_default_shipping")
    .eq("user_id", user.id);

  const seenKeys = new Set<string>(
    (existingAddrs ?? []).map((a) => addrKey(a.line1, a.pincode, a.phone))
  );
  let hasDefault = (existingAddrs ?? []).some((a) => a.is_default_shipping);
  let addressesAdded = 0;

  for (const ord of userOrders) {
    const ship = parseOrderAddress(ord.shipping_address, ord.customer_name, ord.phone);
    const bill = parseOrderAddress(ord.billing_address, ord.customer_name, ord.phone);
    for (const candidate of [ship, bill]) {
      if (!candidate) continue;
      const key = addrKey(candidate.line1, candidate.pincode, candidate.phone);
      if (seenKeys.has(key)) continue;
      const { error: insErr } = await admin.from("addresses").insert({
        user_id: user.id,
        label: candidate.label,
        recipient_name: candidate.recipient_name,
        phone: candidate.phone,
        line1: candidate.line1,
        line2: candidate.line2,
        landmark: candidate.landmark,
        city: candidate.city,
        state: candidate.state,
        pincode: candidate.pincode,
        is_default_shipping: !hasDefault,
        is_default_billing: !hasDefault
      });
      if (!insErr) {
        seenKeys.add(key);
        hasDefault = true;
        addressesAdded += 1;
      }
    }
  }

  return { ok: true, orders_linked: ordersLinked, addresses_added: addressesAdded };
}

export function hasServerServiceKey(): boolean {
  return Boolean((process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim());
}

/**
 * Invokes guest-history claiming either directly in-process (when SUPABASE_SECRET_KEY is configured)
 * or via the configured Plusmark backend origin (`NEXT_PUBLIC_ADMIN_APP_URL/api/internal/claim-guest`).
 */
export async function claimGuestHistoryForSessionToken(
  token: string,
  guestOrders: GuestOrderClaimRef[],
  currentOrigin?: string
): Promise<ClaimGuestResult | null> {
  if (!token) return null;

  if (hasServerServiceKey()) {
    const verified = await verifyCallerUserByToken(token);
    if (!verified.ok) return null;
    return claimGuestHistoryForVerifiedUser(verified.user, guestOrders);
  }

  const backendUrlRaw = process.env.NEXT_PUBLIC_ADMIN_APP_URL?.trim();
  if (!backendUrlRaw) return null;

  let endpoint: URL;
  try {
    endpoint = new URL("/api/internal/claim-guest", backendUrlRaw);
  } catch {
    return null;
  }

  if (currentOrigin && endpoint.origin === currentOrigin) return null;

  try {
    const res = await fetch(endpoint.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ guestOrders }),
      cache: "no-store"
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as ClaimGuestResult | null;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}
