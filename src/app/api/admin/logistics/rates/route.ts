import { NextResponse } from "next/server";
import {
  estimateParcelForItems,
  type LogisticsProviderId,
  type ParcelDimensions,
  type ProviderQuoteError,
  type ServiceabilityQuote
} from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { fetchProviderRates } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";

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
      const weightByVar = new Map<string, number>();
      if (variantIds.length > 0) {
        const { data: vRows } = await client
          .from("product_variants")
          .select("id,weight_g")
          .in("id", variantIds);
        for (const vr of (vRows ?? []) as { id: string; weight_g: number | null }[]) {
          if (vr.weight_g && vr.weight_g > 0) weightByVar.set(vr.id, vr.weight_g);
        }
      }
      const estimated = estimateParcelForItems(
        (d.items ?? []).map((it) => ({
          quantity: it.quantity,
          variant_label: it.variant_label,
          weight_g: it.variant_id ? weightByVar.get(it.variant_id) ?? null : null
        })),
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

  const settled = await Promise.allSettled(
    activeProviders.map((prov) => fetchProviderRates(prov, rateInput, state.settings))
  );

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

  return NextResponse.json({
    pickupPincode: state.settings.pincode,
    deliveryPincode,
    isCod,
    parcel,
    quotes,
    errors
  });
}
