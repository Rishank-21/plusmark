import { NextResponse, type NextRequest } from "next/server";
import {
  claimGuestHistoryForSessionToken,
  extractBearerToken,
  parseGuestOrderRefs
} from "@/lib/server/claim-guest";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Links prior guest orders and delivery addresses onto the signed-in customer's account.
 * Works immediately on storefront even before optional DB triggers are applied manually.
 */
export async function POST(request: NextRequest) {
  let token = extractBearerToken(request);
  if (!token) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      token = data.session?.access_token ?? "";
    }
  }

  if (!token) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const guestOrders = parseGuestOrderRefs(body);

  const result = await claimGuestHistoryForSessionToken(token, guestOrders, request.nextUrl.origin);
  if (!result) {
    return NextResponse.json({ ok: false, orders_linked: 0, addresses_added: 0 }, { status: 200 });
  }
  return NextResponse.json(result, { status: 200 });
}
