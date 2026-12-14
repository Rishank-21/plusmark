import { NextResponse } from "next/server";
import { resolveAdapterType } from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { fetchShiprocketDocumentUrl, shouldBookRealProviderShipment } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildThermalLabelHtml(params: {
  orderNumber: string;
  awb: string;
  carrierName: string;
  serviceName: string;
  paymentMethod: string;
  totalInr: number;
  weightKg: string;
  dimsText: string;
  pickupToken: string;
  placedAt: string;
  recipientName: string;
  recipientPhone: string;
  shipAddress: string;
  shipPincode: string;
  pickupName: string;
  pickupAddress: string;
  pickupPincode: string;
  pickupPhone: string;
  pickupGstin: string;
  items: { name: string; quantity: number; sku: string }[];
}): string {
  const isCod = params.paymentMethod === "cod";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Shipping Label · ${escHtml(params.awb)}</title>
<style>
  @page { size: 4in 6in; margin: 0.15in; }
  * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  body { margin: 0; padding: 14px; background: #f3f4f6; color: #111827; }
  .sheet { width: 3.8in; min-height: 5.7in; margin: 0 auto; background: #fff; border: 2px solid #111; padding: 12px; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .brand { font-size: 18px; font-weight: 900; letter-spacing: 0.04em; text-transform: uppercase; }
  .badge { font-size: 11px; font-weight: 800; padding: 3px 8px; border: 1.5px solid #111; border-radius: 4px; text-transform: uppercase; }
  .box { border-top: 1.5px solid #111; margin-top: 8px; padding-top: 8px; }
  .eyebrow { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #4b5563; margin-bottom: 2px; }
  .awb-bar { background: repeating-linear-gradient(90deg, #111 0px, #111 2px, #fff 2px, #fff 4px, #111 4px, #111 7px, #fff 7px, #fff 8px); height: 34px; width: 100%; margin: 6px 0 4px; }
  .awb-text { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; font-weight: 800; letter-spacing: 0.08em; text-align: center; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 10px; }
  th, td { border-bottom: 1px solid #e5e7eb; padding: 3px 2px; text-align: left; }
  .noprint { text-align: center; margin: 12px 0; }
  @media print { body { background: #fff; padding: 0; } .noprint { display: none; } }
</style>
</head>
<body>
  <div class="noprint">
    <button onclick="window.print()" style="padding:8px 18px;border-radius:999px;border:0;background:#111;color:#fff;font-weight:700;cursor:pointer;">Print 4x6 Thermal Label</button>
  </div>
  <div class="sheet">
    <div class="row">
      <div>
        <div class="brand">PLUSMARK</div>
        <div style="font-size:11px;font-weight:700;">${escHtml(params.carrierName)} · ${escHtml(params.serviceName)}</div>
      </div>
      <div class="badge">${isCod ? `COD · ₹${Math.round(params.totalInr)}` : "PREPAID"}</div>
    </div>

    <div class="box">
      <div class="awb-bar"></div>
      <div class="awb-text">AWB: ${escHtml(params.awb)}</div>
      <div class="row" style="font-size:10px;color:#374151;margin-top:4px;">
        <span>Order: <strong>${escHtml(params.orderNumber)}</strong></span>
        <span>${params.pickupToken ? `Pickup: <strong>${escHtml(params.pickupToken)}</strong>` : ""}</span>
      </div>
    </div>

    <div class="box">
      <div class="eyebrow">Deliver To (Ship To)</div>
      <div style="font-size:13px;font-weight:800;">${escHtml(params.recipientName)}</div>
      <div style="font-size:11px;line-height:1.35;margin-top:2px;">${escHtml(params.shipAddress)}</div>
      <div style="font-size:12px;font-weight:800;margin-top:3px;">PIN: ${escHtml(params.shipPincode)} · Ph: ${escHtml(params.recipientPhone)}</div>
    </div>

    <div class="box row" style="font-size:10px;">
      <div><span class="eyebrow" style="display:inline;">Weight:</span> <strong>${escHtml(params.weightKg)} kg</strong></div>
      <div><span class="eyebrow" style="display:inline;">Box:</span> <strong>${escHtml(params.dimsText)}</strong></div>
    </div>

    <div class="box">
      <div class="eyebrow">Package Contents</div>
      <table>
        <thead><tr><th>Item</th><th style="text-align:right;">Qty</th></tr></thead>
        <tbody>
          ${params.items
            .slice(0, 6)
            .map(
              (it) =>
                `<tr><td>${escHtml(it.name)} <span style="color:#6b7280">(${escHtml(it.sku)})</span></td><td style="text-align:right;font-weight:700;">${it.quantity}</td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>

    <div class="box" style="font-size:10px;color:#374151;">
      <div class="eyebrow">Return / Ship From Warehouse</div>
      <div><strong>${escHtml(params.pickupName)}</strong> · ${escHtml(params.pickupAddress)} · PIN ${escHtml(params.pickupPincode)}</div>
      <div>Ph: ${escHtml(params.pickupPhone)}${params.pickupGstin ? ` · GSTIN: ${escHtml(params.pickupGstin)}` : ""}</div>
    </div>
  </div>
</body>
</html>`;
}

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    shipmentId?: string;
    docType?: "label" | "invoice" | "manifest";
    download?: boolean;
  };
  if (!body.shipmentId) {
    return NextResponse.json({ error: "shipmentId is required." }, { status: 400 });
  }
  const docType: "label" | "invoice" | "manifest" =
    body.docType === "invoice" || body.docType === "manifest" ? body.docType : "label";

  const client = adminBearerClient(bearerFromRequest(request));
  const [{ data: sh, error: shErr }, state] = await Promise.all([
    client.from("shipments").select("*").eq("id", body.shipmentId).maybeSingle(),
    loadLogisticsState(client)
  ]);

  if (shErr || !sh) {
    return NextResponse.json({ error: shErr?.message || "Shipment not found." }, { status: 404 });
  }

  const row = sh as {
    id: string;
    order_id: string;
    provider: string | null;
    provider_order_id: string | null;
    provider_shipment_id: string | null;
    carrier_name: string | null;
    service_name: string | null;
    tracking_number: string | null;
    label_url: string | null;
    manifest_url: string | null;
    pickup_token: string | null;
    weight_grams: number | null;
    length_cm: number | null;
    breadth_cm: number | null;
    height_cm: number | null;
    provider_payload: Record<string, unknown> | null;
  };

  const payload = row.provider_payload && typeof row.provider_payload === "object" ? row.provider_payload : {};
  const isSandbox = payload.sandbox === true || /\(sandbox\)/i.test(row.carrier_name ?? "");

  let resolvedUrl: string | null = null;
  if (docType === "label") {
    resolvedUrl = row.label_url || (typeof payload.label_url === "string" ? payload.label_url : null);
  } else if (docType === "invoice") {
    resolvedUrl = typeof payload.invoice_url === "string" ? payload.invoice_url : null;
  } else if (docType === "manifest") {
    resolvedUrl = row.manifest_url || (typeof payload.manifest_url === "string" ? payload.manifest_url : null);
  }

  if (!resolvedUrl && !isSandbox && row.provider && row.provider !== "manual") {
    const provCfg = state.providers.find((p) => p.id === row.provider);
    if (provCfg && resolveAdapterType(provCfg.id, provCfg.adapterType) === "shiprocket" && shouldBookRealProviderShipment(provCfg)) {
      const fetchedUrl = await fetchShiprocketDocumentUrl(provCfg, {
        docType,
        providerOrderId: row.provider_order_id,
        providerShipmentId: row.provider_shipment_id
      }).catch(() => null);
      if (fetchedUrl) {
        resolvedUrl = fetchedUrl;
        const patch: Record<string, unknown> = {
          provider_payload: { ...payload, [`${docType}_url`]: fetchedUrl }
        };
        if (docType === "label") patch.label_url = fetchedUrl;
        if (docType === "manifest") patch.manifest_url = fetchedUrl;
        await client.from("shipments").update(patch).eq("id", row.id);
      }
    }
  }

  if (resolvedUrl && (resolvedUrl.startsWith("http") || resolvedUrl.startsWith("data:"))) {
    const awbSlug = (row.tracking_number || row.order_id.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, "");
    const safeFilename = `${row.provider || "courier"}-${docType}-${awbSlug}.pdf`;
    if (body.download !== false && resolvedUrl.startsWith("http")) {
      const pdfRes = await fetch(resolvedUrl).catch(() => null);
      if (pdfRes?.ok) {
        const buf = await pdfRes.arrayBuffer();
        const ct = pdfRes.headers.get("content-type") || "application/pdf";
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": ct.includes("pdf") ? "application/pdf" : ct,
            "Content-Disposition": `attachment; filename="${safeFilename}"`,
            "X-Document-Url": resolvedUrl,
            "Cache-Control": "no-store"
          }
        });
      }
    }
    return NextResponse.json({ kind: "url", url: resolvedUrl, filename: safeFilename });
  }

  if (docType === "invoice") {
    return NextResponse.json({
      kind: "store_invoice",
      orderId: row.order_id,
      sandbox: isSandbox
    });
  }

  if (docType === "manifest") {
    return NextResponse.json(
      { error: "No carrier manifest PDF available for this shipment (only generated on real Live 3PL orders)." },
      { status: 400 }
    );
  }

  const { data: orderData } = await client.rpc("admin_get_order", { p_order_id: row.order_id });
  const d = (orderData ?? {}) as {
    order?: {
      order_number?: string;
      placed_at?: string;
      payment_method?: string;
      total_inr?: number;
      shipping_address?: {
        recipient_name?: string;
        recipientName?: string;
        phone?: string;
        line1?: string;
        line2?: string;
        city?: string;
        state?: string;
        pincode?: string;
      };
    };
    items?: { name: string; quantity: number; sku?: string }[];
  };

  const addr = d.order?.shipping_address ?? {};
  const html = buildThermalLabelHtml({
    orderNumber: d.order?.order_number ?? row.order_id.slice(0, 8),
    awb: row.tracking_number ?? "PENDING-AWB",
    carrierName: row.carrier_name ?? "Courier",
    serviceName: row.service_name ?? "Standard",
    paymentMethod: d.order?.payment_method ?? "cod",
    totalInr: Number(d.order?.total_inr ?? 0),
    weightKg: ((row.weight_grams ?? state.settings.defaultWeightGrams) / 1000).toFixed(2),
    dimsText: `${row.length_cm ?? state.settings.defaultLengthCm}×${row.breadth_cm ?? state.settings.defaultBreadthCm}×${row.height_cm ?? state.settings.defaultHeightCm} cm`,
    pickupToken: row.pickup_token ?? "",
    placedAt: d.order?.placed_at ?? new Date().toISOString(),
    recipientName: addr.recipient_name || addr.recipientName || "Customer",
    recipientPhone: addr.phone || "",
    shipAddress: [addr.line1, addr.line2, addr.city, addr.state].filter(Boolean).join(", "),
    shipPincode: addr.pincode || "",
    pickupName: state.settings.pickupName,
    pickupAddress: [state.settings.addressLine1, state.settings.city, state.settings.state].filter(Boolean).join(", "),
    pickupPincode: state.settings.pincode,
    pickupPhone: state.settings.phone,
    pickupGstin: state.settings.gstin,
    items: (d.items ?? []).map((it) => ({
      name: it.name,
      quantity: it.quantity,
      sku: it.sku || "SKU"
    }))
  });

  return NextResponse.json({ kind: "html", html });
}
