import { NextResponse } from "next/server";
import {
  estimateParcelForItems,
  selectCourierQuoteWithReason,
  type LogisticsProviderId,
  type ParcelDimensions,
  type ProviderQuoteError,
  type ServiceabilityQuote
} from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { fetchProviderRates, shiprocketPostcodeLookup, shouldBookRealProviderShipment, shouldUseRealProviderApi } from "@/lib/server/logistics/providers";
import {
  adminBearerClient,
  bearerFromRequest,
  fetchVariantDimensionsMap,
  loadLogisticsState
} from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    orderId?: string;
    deliveryPincode?: string;
    isCod?: boolean;
    declaredValueInr?: number;
    parcel?: Partial<ParcelDimensions>;
    providerIds?: LogisticsProviderId[];
  };

  const client = adminBearerClient(bearerFromRequest(request));
  const state = await loadLogisticsState(client);

  let deliveryPincode = String(body.deliveryPincode ?? "").trim();
  let isCod = Boolean(body.isCod);
  let declaredValueInr = Number(body.declaredValueInr ?? 1000) || 1000;
  let parcel: ParcelDimensions = {
    weightGrams: Math.max(200, Number(body.parcel?.weightGrams) || state.settings.defaultWeightGrams),
    lengthCm: Math.max(10, Number(body.parcel?.lengthCm) || state.settings.defaultLengthCm),
    breadthCm: Math.max(10, Number(body.parcel?.breadthCm) || state.settings.defaultBreadthCm),
    heightCm: Math.max(2, Number(body.parcel?.heightCm) || state.settings.defaultHeightCm)
  };

  if (body.orderId) {
    const { data: orderData, error: ordErr } = await client.rpc("admin_get_order", {
      p_order_id: body.orderId
    });
    if (ordErr || !orderData) {
      return NextResponse.json({ error: ordErr?.message || "Order not found." }, { status: 404 });
    }
    const d = orderData as {
      order: {
        payment_method?: string;
        total_inr?: number;
        shipping_address?: { pincode?: string };
      };
      items?: { quantity: number; variant_label?: string | null; variant_id?: string | null }[];
    };
    if (!deliveryPincode) {
      deliveryPincode = String(d.order.shipping_address?.pincode ?? "").trim();
    }
    if (body.isCod === undefined) {
      isCod = d.order.payment_method === "cod";
    }
    if (body.declaredValueInr === undefined) {
      declaredValueInr = Number(d.order.total_inr ?? 1000) || 1000;
    }

    if (!body.parcel?.weightGrams) {
      const variantIds = (d.items ?? []).map((i) => i.variant_id).filter(Boolean) as string[];
      const boxByVar = await fetchVariantDimensionsMap(client, variantIds);
      const estimated = estimateParcelForItems(
        (d.items ?? []).map((it) => {
          const box = it.variant_id ? boxByVar.get(it.variant_id) : undefined;
          return {
            quantity: it.quantity,
            variant_label: it.variant_label,
            weight_g: box?.weight_g ?? null,
            length_cm: box?.length_cm ?? null,
            breadth_cm: box?.breadth_cm ?? null,
            height_cm: box?.height_cm ?? null
          };
        }),
        state.settings
      );
      parcel = {
        weightGrams: Number(body.parcel?.weightGrams) || estimated.weightGrams,
        lengthCm: Number(body.parcel?.lengthCm) || estimated.lengthCm,
        breadthCm: Number(body.parcel?.breadthCm) || estimated.breadthCm,
        heightCm: Number(body.parcel?.heightCm) || estimated.heightCm
      };
    }
  }

  if (!/^[1-9][0-9]{5}$/.test(deliveryPincode)) {
    return NextResponse.json({ error: "Valid 6-digit destination PIN code is required." }, { status: 400 });
  }

  const activeProviders = state.providers.filter(
    (p) => p.enabled && (!body.providerIds || body.providerIds.includes(p.id))
  );
  if (activeProviders.length === 0) {
    return NextResponse.json(
      { error: "Enable at least one logistics provider in Admin → Logistics & 3PL." },
      { status: 400 }
    );
  }

  const rateInput = {
    pickupPincode: state.settings.pincode,
    deliveryPincode,
    parcel,
    isCod,
    declaredValueInr
  };

  const srProvider = activeProviders.find((p) => p.adapterType === "shiprocket" && shouldUseRealProviderApi(p));
  const [settled, srPostcode] = await Promise.all([
    Promise.allSettled(activeProviders.map((prov) => fetchProviderRates(prov, rateInput, state.settings))),
    srProvider ? shiprocketPostcodeLookup(srProvider.credentials, deliveryPincode).catch(() => null) : Promise.resolve(null)
  ]);

  const quotes: ServiceabilityQuote[] = [];
  const errors: ProviderQuoteError[] = [];

  settled.forEach((res, idx) => {
    const prov = activeProviders[idx];
    if (res.status === "fulfilled") {
      quotes.push(...res.value);
    } else {
      errors.push({
        provider: prov.id,
        providerName: prov.name,
        error: res.reason instanceof Error ? res.reason.message : "Could not fetch quotes."
      });
    }
  });

  quotes.sort((a, b) => (a.rateInr || 999999) - (b.rateInr || 999999));
  const selection = selectCourierQuoteWithReason(quotes, state.settings, activeProviders);

  return NextResponse.json({
    pickupPincode: state.settings.pincode,
    deliveryPincode,
    isCod,
    parcel,
    pincodeInfo: srPostcode
      ? {
          postcode: deliveryPincode,
          city: srPostcode.city,
          state: srPostcode.state,
          serviceable: quotes.length > 0,
          codAvailable: quotes.some((q) => q.codAvailable),
          source: srProvider?.name || "Shiprocket"
        }
      : null,
    recommendedSelection: selection,
    realBookingByProvider: Object.fromEntries(activeProviders.map((p) => [p.id, shouldBookRealProviderShipment(p)])),
    quotes,
    errors
  });
}
