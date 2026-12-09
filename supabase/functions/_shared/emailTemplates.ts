// Order emails. Every email carries the order number and Plusmark's light-blue paper bill style.
// deno-lint-ignore-file no-explicit-any

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const inr = (n: unknown) =>
  "Rs " + Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const SKY_BG = "#BAE6FD";
const SKY_SOFT = "#EFF8FE";
const SKY_TINT = "#DCF1FE";
const SKY_INK = "#0C4A6E";
const SKY_ACCENT = "#0284C7";
const SKY_BORDER = "#38BDF8";

function addressBlock(a: any): string {
  if (!a) return "";
  const lines = [
    a.businessName ? `<strong>${esc(a.businessName)}</strong>` : "",
    esc(a.recipientName),
    a.gstin ? `<strong>GSTIN: ${esc(String(a.gstin).toUpperCase())}</strong>` : "",
    esc(a.line1),
    a.line2 ? esc(a.line2) : "",
    esc(`${a.city ?? ""}, ${a.state ?? ""} ${a.pincode ?? ""}`),
    a.phone ? `Tel: ${esc(a.phone)}` : ""
  ].filter(Boolean);
  return lines.join("<br>");
}

function itemsTable(items: any[]): string {
  const rows = (items ?? []).map((i, idx) => `
    <tr style="background:${idx % 2 === 1 ? "#F8FBFE" : "#FFFFFF"}">
      <td style="padding:10px 12px;border-bottom:1px solid #E2EDF5">
        <strong style="color:#0F172A">${esc(i.name)}</strong><br>
        <span style="color:#64748B;font-size:12px">${esc(i.variant_label ?? "")}</span>
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #E2EDF5;text-align:center;color:#334155">${esc(i.quantity)}</td>
      <td style="padding:10px 12px;border-bottom:1px solid #E2EDF5;text-align:right;font-weight:600;color:#0F172A">${inr(i.line_total_inr)}</td>
    </tr>`).join("");
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;border-radius:10px;overflow:hidden">
    <tr style="background:${SKY_TINT};color:${SKY_INK};font-size:11px;text-transform:uppercase;letter-spacing:0.06em">
      <th align="left" style="padding:8px 12px">Item</th><th style="padding:8px">Qty</th><th align="right" style="padding:8px 12px">Amount</th></tr>${rows}</table>`;
}

function totalsTable(o: any, cancelled = false): string {
  const row = (label: string, value: string, highlight = false) =>
    `<tr style="${highlight ? (cancelled ? "background:#FEE2E2;color:#991B1B" : `background:${SKY_TINT};color:${SKY_INK}`) : ""}">
       <td style="padding:${highlight ? "9px 12px" : "4px 12px"};${highlight ? "font-weight:700;font-size:15px" : "color:#475569;font-size:13px"}">${label}</td>
       <td style="padding:${highlight ? "9px 12px" : "4px 12px"};text-align:right;${highlight ? "font-weight:700;font-size:15px" : "color:#0F172A;font-size:13px"}">${value}</td>
     </tr>`;
  const gstRows = Number(o.igst_inr) > 0
    ? row("IGST", inr(o.igst_inr))
    : row("CGST", inr(o.cgst_inr)) + row("SGST", inr(o.sgst_inr));
  return `<table width="100%" cellpadding="0" cellspacing="0" style="background:${cancelled ? "#FEF2F2" : SKY_SOFT};border-radius:10px;margin-top:14px;overflow:hidden;border-collapse:collapse">
    ${row("Subtotal", inr(o.subtotal_inr))}
    ${Number(o.discount_inr) > 0 ? row(`Discount${o.coupon_code ? ` (${esc(o.coupon_code)})` : ""}`, "- " + inr(o.discount_inr)) : ""}
    ${row("Shipping", Number(o.shipping_inr) === 0 ? "Free" : inr(o.shipping_inr))}
    ${Number(o.cod_fee_inr) > 0 ? row("COD fee", inr(o.cod_fee_inr)) : ""}
    ${row("Taxable", inr(o.taxable_inr))}
    ${gstRows}
    ${cancelled ? row("Original Order Total", inr(o.total_inr)) + row("Cancelled Total (Void)", "Rs 0.00", true) : row("Total", inr(o.total_inr), true)}
    </table>
    <p style="color:#64748B;font-size:11px;margin:6px 0 0">${
      cancelled
        ? `Order cancelled — bill void for GST credit.${o.invoice_number ? ` Cancelled Invoice: ${esc(o.invoice_number)}.` : ""}`
        : `${o.prices_include_gst ? "Prices include GST." : "GST added."}${o.invoice_number ? ` Invoice: ${esc(o.invoice_number)}.` : ""}`
    }</p>`;
}

function button(href: string, label: string, cancelled = false): string {
  return `<p style="margin:20px 0 6px"><a href="${esc(href)}" style="background:${cancelled ? "#DC2626" : SKY_ACCENT};color:#FFFFFF;text-decoration:none;padding:11px 22px;border-radius:999px;display:inline-block;font-weight:700;font-size:14px">${esc(label)}</a></p>`;
}

function layout(brand: string, siteUrl: string, num: string, preheader: string, heading: string, body: string, footer: string, cancelled = false): string {
  const logoSrc = `${siteUrl.replace(/\/$/, "")}/images/plusmark/brand/plusmark.png`;
  return `<!doctype html><html><body style="margin:0;background:#F4F8FB;font-family:Arial,Helvetica,sans-serif;color:#0F172A">
  <span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F4F8FB;padding:24px 12px"><tr><td align="center">
    <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:16px;overflow:hidden">
      <tr>
        <td style="background:${cancelled ? "#FEE2E2" : SKY_BG};color:${cancelled ? "#991B1B" : SKY_INK};padding:18px 24px;border-bottom:2px dashed ${cancelled ? "#F87171" : SKY_BORDER}">
          <table width="100%" cellpadding="0" cellspacing="0"><tr>
            <td style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:${cancelled ? "#991B1B" : SKY_INK}">
              <span style="display:inline-block;background:#FFFFFF;padding:6px 10px;border-radius:8px">
                <img src="${esc(logoSrc)}" alt="${esc(brand)}" height="24" style="display:block;height:24px;width:auto;max-width:160px;border:0" />
              </span>
            </td>
            <td align="right">
              <span style="background:${cancelled ? "#DC2626" : SKY_ACCENT};color:#FFFFFF;font-family:monospace;font-size:12px;font-weight:700;padding:4px 10px;border-radius:6px;letter-spacing:0.04em">${cancelled ? `CANCELLED · ${esc(num)}` : esc(num)}</span>
            </td>
          </tr></table>
        </td>
      </tr>
      <tr><td style="padding:24px">
        <h1 style="margin:0 0 10px;font-size:20px;font-weight:800;color:#0F172A">${esc(heading)}</h1>
        ${body}
      </td></tr>
      <tr><td style="padding:14px 24px;background:${SKY_SOFT};color:#64748B;font-size:11.5px;line-height:1.5">${footer}</td></tr>
    </table>
  </td></tr></table></body></html>`;
}

export interface Rendered { html: string; text: string }

export function renderEmail(template: string, payload: any, siteUrl: string): Rendered {
  const o = payload.order ?? {};
  const items = payload.items ?? [];
  const seller = payload.seller ?? {};
  const extra = payload.extra ?? {};
  const brand = seller.name ?? "Plusmark";
  const num = o.order_number ?? "";
  const first = (o.customer_name ?? "").split(" ")[0] || "there";
  const trackUrl = `${siteUrl}/track-order?order=${encodeURIComponent(num)}&token=${encodeURIComponent(o.guest_token ?? "")}`;
  const orderUrl = o.user_id ? `${siteUrl}/account/orders/view?id=${encodeURIComponent(o.id)}` : trackUrl;
  const invoiceUrl = `${siteUrl}/account/orders/invoice?id=${encodeURIComponent(o.id ?? "")}&ref=${encodeURIComponent(num)}&token=${encodeURIComponent(o.guest_token ?? "")}`;
  const footer = `${esc(brand)}${seller.address ? " &middot; " + esc(seller.address) : ""}${seller.gstin ? " &middot; GSTIN " + esc(seller.gstin) : ""}<br>Reply to this email${seller.phone ? " or call " + esc(seller.phone) : ""} for help.`;
  const hasBuyerGst = Boolean(o.billing_address?.gstin || o.billing_address?.businessName);
  const billBlock = hasBuyerGst
    ? `<div style="margin:12px 0 0;padding:12px 14px;background:${SKY_SOFT};border-radius:10px;font-size:13px;line-height:1.5;color:${SKY_INK}"><strong style="display:block;margin-bottom:4px">Billed to (Tax Invoice)</strong>${addressBlock(o.billing_address)}</div>`
    : "";
  const shipTo = `<div style="margin:18px 0 0;padding:12px 14px;background:#F8FAFC;border-radius:10px;font-size:13px;line-height:1.5;color:#334155"><strong style="color:#0F172A;display:block;margin-bottom:4px">Delivering to</strong>${addressBlock(o.shipping_address)}</div>${billBlock}`;

  let heading = "";
  let intro = "";
  let extraHtml = "";
  let showItems = false;
  let cta: [string, string] | null = [orderUrl, "View Order & Bill"];
  let admin = false;

  switch (template) {
    case "order_confirmation": {
      heading = `Order ${num} confirmed`;
      intro = o.payment_method === "cod"
        ? `Hi ${esc(first)}, thanks for ordering! Keep ${inr(o.total_inr)} ready at delivery.`
        : `Hi ${esc(first)}, thanks for ordering! Payment of ${inr(o.total_inr)} is confirmed.`;
      showItems = true;
      extraHtml = shipTo;
      cta = [invoiceUrl, "View & Download Bill"];
      break;
    }
    case "payment_failed":
      heading = `Payment pending for ${num}`;
      intro = `Hi ${esc(first)}, your payment did not complete. Retry from your order page.`;
      cta = [orderUrl, "Retry Payment"];
      break;
    case "order_processing":
      heading = `Packing order ${num}`;
      intro = `Hi ${esc(first)}, we are packing your boards for dispatch.`;
      showItems = true;
      break;
    case "order_shipped": {
      const sh = extra.shipment ?? (payload.shipments ?? [])[0] ?? {};
      heading = `Order ${num} shipped`;
      intro = `Hi ${esc(first)}, your Plusmark order is on its way.`;
      extraHtml = `<table width="100%" cellpadding="8" cellspacing="0" style="background:${SKY_SOFT};border-radius:10px;font-size:13px;margin:14px 0;color:${SKY_INK}">
        <tr><td><strong>Courier</strong></td><td>${esc(sh.carrier_name ?? "Plusmark delivery")}</td></tr>
        <tr><td><strong>AWB / Tracking</strong></td><td><strong>${esc(sh.tracking_number ?? "-")}</strong></td></tr>
        ${sh.eta_from ? `<tr><td><strong>ETA</strong></td><td>${esc(sh.eta_from)}${sh.eta_to ? " to " + esc(sh.eta_to) : ""}</td></tr>` : ""}
      </table>` + shipTo;
      cta = sh.tracking_url ? [sh.tracking_url, "Track Package"] : [trackUrl, "Track Order"];
      showItems = true;
      break;
    }
    case "order_delivered": {
      const reviewHref = o.user_id
        ? `${siteUrl}/account/orders/view?id=${encodeURIComponent(o.id)}`
        : items[0]?.slug
          ? `${siteUrl}/product/${encodeURIComponent(items[0].slug)}#customer-reviews`
          : orderUrl;
      heading = `Order ${num} delivered`;
      intro = `Hi ${esc(first)}, your Plusmark order has been delivered. Return requests stay open for ${esc(extra.return_window_days ?? 7)} days.<br><br>How did your board turn out? Your quick rating helps schools &amp; offices pick with confidence.`;
      showItems = true;
      extraHtml = `<p style="margin:14px 0 0;font-size:13px"><a href="${esc(invoiceUrl)}" style="color:${SKY_ACCENT};font-weight:700;text-decoration:underline">Download your GST Bill / Invoice</a></p>`;
      cta = [reviewHref, "Rate & Review Your Board"];
      break;
    }
    case "order_cancelled": {
      const isPaidOrder = o.payment_status === "paid" || o.payment_status === "partially_refunded";
      const hasFee = Number(extra.deduction_amount ?? 0) > 0;
      const refundNote = !isPaidOrder
        ? ""
        : hasFee && extra.refund_amount !== undefined
          ? ` After ${esc(extra.charge_name ?? "cancellation charge")} of ${inr(extra.deduction_amount)}, ${inr(extra.refund_amount)} refund is queued.`
          : extra.refund_amount !== undefined
            ? ` Full refund of ${inr(extra.refund_amount)} is queued automatically.`
            : " Your paid amount refund is being reviewed and processed automatically.";
      heading = `Order ${num} cancelled`;
      const rtoNote = extra.rto_requested ? " Courier Return-to-Origin (RTO) has been signalled." : "";
      intro = `Hi ${esc(first)}, your order is cancelled and void.${extra.note ? " Note: " + esc(extra.note) : ""}${rtoNote}${refundNote}`;
      showItems = true;
      cta = [invoiceUrl, "View Cancelled Bill"];
      break;
    }
    case "return_requested":
      heading = `Return received (${extra.return_number ?? ""})`;
      intro = `Hi ${esc(first)}, we received your return request for order ${esc(num)}.`;
      break;
    case "return_approved":
      heading = `Return approved (${extra.return_number ?? ""})`;
      intro = `Hi ${esc(first)}, your return for order ${esc(num)} is approved.${extra.note ? " " + esc(extra.note) : ""}`;
      break;
    case "return_rejected":
      heading = `Return update (${extra.return_number ?? ""})`;
      intro = `Hi ${esc(first)}, we could not approve this return.${extra.note ? " Reason: " + esc(extra.note) : ""}`;
      break;
    case "return_received":
      heading = `Return item received (${extra.return_number ?? ""})`;
      intro = `Hi ${esc(first)}, your returned board reached us. Refund follows shortly.`;
      break;
    case "refund_processed":
      heading = `Refund ${inr(extra.amount)} sent`;
      intro = `Hi ${esc(first)}, refund of ${inr(extra.amount)} for order ${esc(num)} is processed (5–7 working days to bank).${
        extra.reason ? `<br><span style="color:#64748B;font-size:13px">Note: ${esc(extra.reason)}</span>` : ""
      }`;
      break;
    case "admin_new_order": {
      admin = true;
      const adminBase = (Deno.env.get("ADMIN_APP_ORIGINS") ?? "https://plusmark-admin.palhariom698.workers.dev").split(",")[0].trim().replace(/\/$/, "");
      const autoState = extra.auto_dispatch_state ?? o.auto_dispatch_state;
      const autoEligibleAt = extra.auto_dispatch_eligible_at ?? o.auto_dispatch_eligible_at;
      const modeText =
        autoState === "skipped_manual" || o.fulfilment_mode === "manual"
          ? "Manual Processing (no auto-3PL scheduled)."
          : autoEligibleAt
            ? `Auto-3PL dispatch holds until customer cancellation window ends (${new Date(autoEligibleAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST). Open Admin anytime to switch this order to Manual or Dispatch Now.`
            : "Scheduled for 3PL dispatch review after cancellation window.";
      heading = `New order ${num}`;
      intro = `${esc(o.customer_name ?? o.email)} (${esc(o.email)}, ${esc(o.phone)}) placed ${inr(o.total_inr)} via ${esc(o.payment_method)}.`;
      showItems = true;
      extraHtml = `${shipTo}<div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:#EFF6FF;color:#1E3A8A;font-size:13px;"><strong>Dispatch Plan:</strong> ${esc(modeText)}</div>`;
      cta = [`${adminBase}/admin/orders/${o.id}`, "Open Order · Choose Manual / 3PL"];
      break;
    }
    case "admin_attention":
      admin = true;
      heading = `Attention: ${num}`;
      intro = `Reason: ${esc(extra.reason ?? o.needs_attention ?? "check admin")}`;
      cta = null;
      break;
    default:
      heading = `Update on ${num}`;
      intro = `Hi ${esc(first)}, there is an update on your order.`;
  }

  const isCancelledMail = template === "order_cancelled" || String(o.status ?? "") === "cancelled";
  const body = `<p style="font-size:14px;line-height:1.55;margin:0 0 14px;color:#334155">${intro}</p>
    ${showItems ? itemsTable(items) + totalsTable(o, isCancelledMail) : ""}${extraHtml}${cta ? button(cta[0], cta[1], isCancelledMail) : ""}`;
  const html = layout(brand, siteUrl, num, heading, heading, body, footer, isCancelledMail);

  const textLines = [
    heading, "", `Order number: ${num}`, "",
    intro.replace(/<[^>]+>/g, ""),
    "",
    ...(showItems ? [...items.map((i: any) => `- ${i.name} (${i.variant_label ?? ""}) x${i.quantity}  ${inr(i.line_total_inr)}`), "", `Total: ${inr(o.total_inr)}`] : []),
    ...(cta ? ["", `${cta[1]}: ${cta[0]}`] : []),
    "", `${brand}${seller.phone ? " | " + seller.phone : ""}`,
  ];
  void admin;
  return { html, text: textLines.join("\n") };
}
