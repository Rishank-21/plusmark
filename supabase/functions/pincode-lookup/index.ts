// Primary: queries enabled Live courier provider(s) (Delhivery / Shiprocket / Custom REST) using
// store's own API keys to return real pincode serviceability + city/state.
// Fallback: falls back to India Post public API (api.postalpincode.in) when no live courier
// key is active (e.g. Manual Shipping mode) or if live provider lookup is unavailable.
import { adminClient, json, preflight } from "../_shared/common.ts";

const IN_STATE_CODE_MAP: Record<string, string> = {
  AN: "Andaman and Nicobar Islands",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CH: "Chandigarh",
  CT: "Chhattisgarh",
  CG: "Chhattisgarh",
  DD: "Dadra and Nagar Haveli and Daman and Diu",
  DN: "Dadra and Nagar Haveli and Daman and Diu",
  DL: "Delhi",
  GA: "Goa",
  GJ: "Gujarat",
  HP: "Himachal Pradesh",
  HR: "Haryana",
  JH: "Jharkhand",
  JK: "Jammu and Kashmir",
  KA: "Karnataka",
  KL: "Kerala",
  LA: "Ladakh",
  LD: "Lakshadweep",
  MH: "Maharashtra",
  ML: "Meghalaya",
  MN: "Manipur",
  MP: "Madhya Pradesh",
  MZ: "Mizoram",
  NL: "Nagaland",
  OD: "Odisha",
  OR: "Odisha",
  PB: "Punjab",
  PY: "Puducherry",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TG: "Telangana",
  TS: "Telangana",
  TN: "Tamil Nadu",
  TR: "Tripura",
  UK: "Uttarakhand",
  UT: "Uttarakhand",
  UP: "Uttar Pradesh",
  WB: "West Bengal"
};

interface NormalizedPlace {
  district: string;
  state: string;
  postOffice: string | null;
  source: string;
  providerName: string;
  serviceable: boolean;
  codAvailable: boolean | null;
}

async function fetchIndiaPost(pincode: string): Promise<NormalizedPlace | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" }
    });
    if (!res.ok) return null;
    const payload = (await res.json().catch(() => null)) as
      | { Status?: string; PostOffice?: { District?: string; State?: string; Name?: string }[] | null }[]
      | null;
    const entry = Array.isArray(payload) ? payload[0] : null;
    const offices = entry?.PostOffice ?? [];
    if (entry?.Status !== "Success" || offices.length === 0) return null;
    const office = offices[0];
    const district = (office.District ?? "").trim();
    const state = (office.State ?? "").trim();
    if (!district || !state) return null;
    return {
      district,
      state,
      postOffice: office.Name?.trim() || null,
      source: "india_post",
      providerName: "India Post",
      serviceable: true,
      codAvailable: null
    };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// deno-lint-ignore no-explicit-any
const shiprocketEdgeTokenCache = new Map<string, { token: string; expiresAt: number }>();

function srCredHash(base: string, email: string, password: string): string {
  const raw = `${base}|${email}|${password}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

// deno-lint-ignore no-explicit-any
async function lookupViaProvider(db: ReturnType<typeof adminClient>, prov: any, pincode: string, originPin: string): Promise<NormalizedPlace | null> {
  const adapter = String(prov.adapter_type || prov.id || "custom");
  const creds = (prov.credentials ?? {}) as Record<string, string>;

  if (adapter === "delhivery") {
    const token = (creds.apiToken ?? "").trim();
    if (!token) return null;
    const host = String(creds.useStaging ?? "").trim().toLowerCase() === "true"
      ? "https://staging-express.delhivery.com"
      : "https://track.delhivery.com";
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(`${host}/c/api/pin-codes/json/?filter_codes=${pincode}`, {
        signal: ctrl.signal,
        headers: { Authorization: `Token ${token}`, Accept: "application/json" }
      });
      if (!res.ok) return null;
      const j = (await res.json().catch(() => ({}))) as {
        delivery_codes?: { postal_code?: { city?: string; district?: string; state_code?: string; cod?: string; pre_paid?: string } }[];
      };
      const pc = j?.delivery_codes?.[0]?.postal_code;
      if (!pc) {
        // Not serviceable by Delhivery; still look up city/state via India Post so caller knows area + unserviceable status
        const postal = await fetchIndiaPost(pincode);
        return postal
          ? { ...postal, source: prov.id, providerName: prov.name, serviceable: false, codAvailable: false }
          : null;
      }
      const code = String(pc.state_code ?? "").trim().toUpperCase();
      let stateName = IN_STATE_CODE_MAP[code] || "";
      let district = String(pc.district || pc.city || "").trim();
      if (!stateName || !district) {
        const postal = await fetchIndiaPost(pincode);
        if (postal) {
          stateName = stateName || postal.state;
          district = district || postal.district;
        }
      }
      if (!district || !stateName) return null;
      const prepaidOk = String(pc.pre_paid ?? "Y").toUpperCase() === "Y";
      const codOk = String(pc.cod ?? "N").toUpperCase() === "Y";
      return {
        district,
        state: stateName,
        postOffice: String(pc.city ?? "").trim() || null,
        source: prov.id,
        providerName: prov.name,
        serviceable: prepaidOk || codOk,
        codAvailable: codOk
      };
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  if (adapter === "shiprocket") {
    const email = (creds.email ?? "").trim();
    const password = (creds.password ?? "").trim();
    const base = (creds.apiBaseUrl ?? "").trim().replace(/\/+$/, "") || "https://apiv2.shiprocket.in/v1/external";
    if (!email || !password) return null;
    const fp = srCredHash(base, email, password);
    const cacheKey = `${base}:${email}:${fp}`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    try {
      const getToken = async (forceRefresh = false): Promise<string | null> => {
        if (!forceRefresh) {
          const mem = shiprocketEdgeTokenCache.get(cacheKey);
          if (mem && mem.expiresAt > Date.now()) return mem.token;
          const dbTok = String(creds._cachedToken ?? "").trim();
          const dbExp = Number(creds._cachedTokenExpiresAt ?? 0);
          if (dbTok && dbExp > Date.now() + 60_000 && creds._cachedTokenHash === fp) {
            shiprocketEdgeTokenCache.set(cacheKey, { token: dbTok, expiresAt: dbExp });
            return dbTok;
          }
        } else {
          shiprocketEdgeTokenCache.delete(cacheKey);
        }
        const authRes = await fetch(`${base}/auth/login`, {
          method: "POST",
          signal: ctrl.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        const authJson = await authRes.json().catch(() => ({}));
        if (!authRes.ok || !authJson?.token) return null;
        const expiresAt = Date.now() + 8 * 86_400_000;
        shiprocketEdgeTokenCache.set(cacheKey, { token: authJson.token, expiresAt });
        try {
          const nextCreds = {
            ...creds,
            _cachedToken: authJson.token,
            _cachedTokenExpiresAt: String(expiresAt),
            _cachedTokenHash: fp
          };
          await db.from("logistics_providers").update({ credentials: nextCreds }).eq("id", prov.id);
        } catch {
          /* non-fatal cache persist */
        }
        return authJson.token;
      };

      let token = await getToken(false);
      if (!token) return null;

      const queryOnce = (tk: string) =>
        Promise.all([
          fetch(`${base}/open/postcode/details?postcode=${pincode}`, {
            signal: ctrl.signal,
            headers: { Authorization: `Bearer ${tk}`, Accept: "application/json" }
          }).catch(() => null),
          fetch(
            `${base}/courier/serviceability/?pickup_postcode=${encodeURIComponent(originPin)}&delivery_postcode=${pincode}&weight=1&cod=0`,
            {
              signal: ctrl.signal,
              headers: { Authorization: `Bearer ${tk}`, Accept: "application/json" }
            }
          ).catch(() => null)
        ]);

      let [pcRes, svcRes] = await queryOnce(token);
      if (pcRes?.status === 401 || svcRes?.status === 401) {
        token = await getToken(true);
        if (token) {
          [pcRes, svcRes] = await queryOnce(token);
        }
      }
      const pcJson = pcRes?.ok ? await pcRes.json().catch(() => ({})) : {};
      const svcJson = svcRes?.ok ? await svcRes.json().catch(() => ({})) : {};
      const det = pcJson?.postcode_details ?? {};
      let district = String(det.city ?? det.district ?? "").trim();
      let state = String(det.state ?? "").trim();
      if (!district || !state) {
        const postal = await fetchIndiaPost(pincode);
        if (postal) {
          district = district || postal.district;
          state = state || postal.state;
        }
      }
      if (!district || !state) return null;
      const companies = (svcJson?.data?.available_courier_companies ?? []) as { cod?: number }[];
      return {
        district,
        state,
        postOffice: null,
        source: prov.id,
        providerName: prov.name,
        serviceable: companies.length > 0 || Boolean(det.postcode),
        codAvailable: companies.some((c) => c.cod === 1)
      };
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  if (adapter === "custom") {
    const svcUrl = String(creds.serviceabilityUrl ?? "").trim();
    if (!svcUrl) return null;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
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
          /* ignore */
        }
      }
      if (String(creds.authHeader ?? "").trim()) headers.Authorization = String(creds.authHeader).trim();

      const res = await fetch(svcUrl, {
        method: "POST",
        signal: ctrl.signal,
        headers,
        body: JSON.stringify({
          pickupPincode: originPin,
          deliveryPincode: pincode,
          pincode,
          isCod: true,
          declaredValueInr: 1000,
          parcel: { weightGrams: 1000, lengthCm: 40, breadthCm: 30, heightCm: 8 }
        })
      });
      if (!res.ok) return null;
      const body = (await res.json().catch(() => ({}))) as {
        city?: string;
        district?: string;
        state?: string;
        serviceable?: boolean;
        codAvailable?: boolean;
        quotes?: { codAvailable?: boolean }[];
      };
      const postal = await fetchIndiaPost(pincode);
      const district = String(body.district ?? body.city ?? postal?.district ?? "").trim();
      const state = String(body.state ?? postal?.state ?? "").trim();
      if (!district || !state) return null;
      const serviceable = body.serviceable !== undefined
        ? Boolean(body.serviceable)
        : Array.isArray(body.quotes)
          ? body.quotes.length > 0
          : true;
      const codAvailable = body.codAvailable ?? (Array.isArray(body.quotes) ? body.quotes.some((q) => q.codAvailable) : null);
      return {
        district,
        state,
        postOffice: postal?.postOffice ?? null,
        source: prov.id,
        providerName: prov.name,
        serviceable,
        codAvailable
      };
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  return null;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  let pincode = "";
  if (req.method === "GET") {
    pincode = (new URL(req.url).searchParams.get("pincode") ?? "").trim();
  } else if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    pincode = String(body?.pincode ?? "").trim();
  } else {
    return json(req, { error: "method_not_allowed" }, 405);
  }

  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return json(req, { status: "not_found" }, 200);
  }

  const db = adminClient();
  const [{ data: provs }, { data: cfgRaw }] = await Promise.all([
    db.from("logistics_providers").select("*").eq("enabled", true).order("priority"),
    db.from("site_content").select("value").eq("key", "logistics_settings").maybeSingle()
  ]);

  const settings = (cfgRaw?.value && typeof cfgRaw.value === "object" ? cfgRaw.value : {}) as Record<string, unknown>;
  const originPin = String(settings.pincode ?? "382405").trim();

  const eligibleProviders = (provs ?? []).filter((prov) => {
    const row = (prov && typeof prov === "object" ? prov : {}) as Record<string, unknown>;
    const mode = String(row.mode ?? "sandbox").trim().toLowerCase();
    if (mode === "live") return true;
    if (mode !== "sandbox") return false;
    const creds = (row.credentials && typeof row.credentials === "object" ? row.credentials : {}) as Record<string, unknown>;
    return String(creds.useRealApiInSandbox ?? "").trim().toLowerCase() !== "false";
  });

  // 1. Try configured courier providers first (live or sandbox with real API enabled, e.g. Shiprocket at priority 1)
  for (const prov of eligibleProviders) {
    const hit = await lookupViaProvider(db, prov, pincode, originPin);
    if (hit) {
      return json(req, { status: "found", place: hit }, 200);
    }
  }

  // 2. Fallback to India Post public API when no live courier key is set / active
  const fallback = await fetchIndiaPost(pincode);
  if (fallback) {
    return json(req, { status: "found", place: fallback }, 200);
  }

  return json(req, { status: "not_found" }, 200);
});
