import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/config";

export interface PincodePlace {
  district: string;
  state: string;
  postOffice: string | null;
  source?: string;
  providerName?: string;
  serviceable?: boolean;
  codAvailable?: boolean | null;
}

export type PincodeResult =
  | { status: "found"; place: PincodePlace }
  | { status: "not_found" }
  | { status: "unavailable" };

const TIMEOUT_MS = 6500;

export function formatPincodeHint(place: PincodePlace): string {
  const area = `${place.district}, ${place.state}`;
  const isProvider = Boolean(place.source && place.source !== "india_post");
  const providerLabel = place.providerName || place.source || "India Post";

  if (isProvider) {
    if (place.serviceable === false) {
      return `${area}. Currently unserviceable via ${providerLabel} — check PIN or contact support.`;
    }
    const codNote = place.codAvailable === false ? " · Prepaid only" : "";
    return `${area} · Verified via ${providerLabel}${codNote}.`;
  }

  return `${area} · India Post lookup (fallback). Delivery timing confirmed at dispatch.`;
}

async function lookupIndiaPostDirect(pincode: string, signal: AbortSignal): Promise<PincodeResult> {
  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      signal,
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return { status: "unavailable" };

    const payload = (await response.json()) as
      | { Status?: string; PostOffice?: { District?: string; State?: string; Name?: string }[] | null }[]
      | null;
    const entry = Array.isArray(payload) ? payload[0] : null;
    const offices = entry?.PostOffice ?? [];
    if (entry?.Status !== "Success" || offices.length === 0) return { status: "not_found" };

    const office = offices[0];
    const district = (office.District ?? "").trim();
    const state = (office.State ?? "").trim();
    if (!district || !state) return { status: "unavailable" };

    return {
      status: "found",
      place: {
        district,
        state,
        postOffice: office.Name?.trim() || null,
        source: "india_post",
        providerName: "India Post",
        serviceable: true,
        codAvailable: null
      }
    };
  } catch {
    return { status: "unavailable" };
  }
}

/**
 * Primary: queries `pincode-lookup` Edge Function (uses active Live 3PL provider keys first,
 * falling back to India Post automatically).
 * Secondary browser fallback: queries India Post directly if Edge Function is offline/unconfigured.
 */
export async function lookupPincode(pincode: string, signal?: AbortSignal): Promise<PincodeResult> {
  if (!/^[1-9][0-9]{5}$/.test(pincode)) return { status: "not_found" };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener("abort", forwardAbort);

  try {
    if (isSupabaseConfigured && SUPABASE_URL && SUPABASE_ANON_KEY) {
      const fnUrl = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/pincode-lookup`;
      const res = await fetch(fnUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({ pincode })
      }).catch(() => null);

      if (res?.ok) {
        const body = (await res.json().catch(() => null)) as
          | { status?: string; place?: PincodePlace }
          | null;
        if (body?.status === "found" && body.place?.district && body.place?.state) {
          return { status: "found", place: body.place };
        }
        if (body?.status === "not_found") {
          return { status: "not_found" };
        }
      }
    }

    return await lookupIndiaPostDirect(pincode, controller.signal);
  } catch {
    return { status: "unavailable" };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", forwardAbort);
  }
}
