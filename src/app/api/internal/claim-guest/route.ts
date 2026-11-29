import { NextResponse } from "next/server";
import {
  claimGuestHistoryForVerifiedUser,
  extractBearerToken,
  hasServerServiceKey,
  parseGuestOrderRefs,
  verifyCallerUserByToken
} from "@/lib/server/claim-guest";

/**
 * Authenticated internal endpoint on the admin/backend Worker where SUPABASE_SECRET_KEY lives.
 * Validates the customer's own Supabase JWT strictly against Supabase Auth before linking their
 * past guest orders and addresses to their confirmed account.
 */
export async function POST(request: Request) {
  if (!hasServerServiceKey()) {
    return NextResponse.json({ ok: false, error: "Server claim service unavailable." }, { status: 503 });
  }

  const token = extractBearerToken(request);
  const verified = await verifyCallerUserByToken(token);
  if (!verified.ok) return verified.response;

  const body = await request.json().catch(() => ({}));
  const guestOrders = parseGuestOrderRefs(body);

  try {
    const result = await claimGuestHistoryForVerifiedUser(verified.user, guestOrders);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not claim guest orders." },
      { status: 500 }
    );
  }
}
