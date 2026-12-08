// GST tax invoice & cancelled bill PDF. Allowed for: the order's owner (signed in), a guest with the order token or
// order number + email, or an admin. Available once invoiced or when cancelled.
// deno-lint-ignore-file no-explicit-any
import { PDFDocument, StandardFonts, degrees, rgb } from "npm:pdf-lib@1.17.1";
import { adminClient, callerClient, callerUserId, corsFor, json, preflight, timingSafeEqual } from "../_shared/common.ts";
import { PLUSMARK_LOGO_PNG_BASE64 } from "../_shared/logo.ts";

function decodeBase64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const safe = (s: unknown) => String(s ?? "").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const money = (n: unknown) => Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen",
  "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function below1000(n: number): string {
  const parts: string[] = [];
  if (n >= 100) { parts.push(ONES[Math.floor(n / 100)] + " Hundred"); n %= 100; }
  if (n >= 20) { parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "")); }
  else if (n > 0) parts.push(ONES[n]);
  return parts.join(" ");
}
function rupeesInWords(amount: number): string {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const units: [number, string][] = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]];
  let n = rupees;
  const out: string[] = [];
  for (const [v, name] of units) {
    if (n >= v) { out.push(below1000(Math.floor(n / v)) + " " + name); n %= v; }
  }
  if (n > 0) out.push(below1000(n));
  let words = (out.join(" ") || "Zero") + " Rupees";
  if (paise > 0) words += " and " + below1000(paise) + " Paise";
  return words + " Only";
}

// Plusmark sky-blue paper receipt palette & cancelled crimson void palette
const SKY_HEADER = rgb(0.863, 0.945, 0.996); // #DCF1FE
const SKY_SOFT = rgb(0.937, 0.973, 0.996);   // #EFF8FE
const SKY_ROW = rgb(0.965, 0.988, 1.0);
const SKY_BORDER = rgb(0.220, 0.741, 0.973); // #38BDF8
const SKY_INK = rgb(0.047, 0.290, 0.431);    // #0C4A6E
const SKY_ACCENT = rgb(0.008, 0.518, 0.780); // #0284C7
const CANCEL_HEADER = rgb(0.996, 0.894, 0.894); // #FEE2E2
const CANCEL_SOFT = rgb(0.996, 0.949, 0.949);   // #FEF2F2
const CANCEL_BORDER = rgb(0.863, 0.149, 0.149); // #DC2626
const CANCEL_INK = rgb(0.580, 0.082, 0.114);    // #991B1B
const INK = rgb(0.09, 0.11, 0.14);
const MUTED = rgb(0.40, 0.45, 0.51);
const LINE = rgb(0.88, 0.91, 0.94);

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const db = adminClient();
    let q = db.from("orders").select("*");
    if (/^[0-9a-f-]{36}$/i.test(String(b.order_id ?? ""))) q = q.eq("id", b.order_id);
    else if (b.order_number) q = q.eq("order_number", String(b.order_number).toUpperCase());
    else return json(req, { error: "bad_request" }, 400);
    const { data: o } = await q.maybeSingle();
    if (!o) return json(req, { error: "not_found" }, 404);

    const uid = await callerUserId(req);
    let allowed = Boolean(uid && o.user_id === uid);
    if (!allowed && b.guest_token) allowed = timingSafeEqual(String(b.guest_token), o.guest_token);
    if (!allowed && b.email) allowed = String(b.email).trim().toLowerCase() === String(o.email).toLowerCase();
    if (!allowed && uid) {
      const { data: isAdmin } = await callerClient(req).rpc("is_admin");
      allowed = isAdmin === true;
    }
    if (!allowed) return json(req, { error: "not_found" }, 404);
    const isCancelled = String(o.status ?? "") === "cancelled";
    if (!o.invoice_number && !isCancelled) {
      return json(req, { error: "no_invoice_yet", message: "Invoice is created once the order is paid or dispatched." }, 409);
    }

    const [{ data: items }, { data: s }] = await Promise.all([
      db.from("order_items").select("*").eq("order_id", o.id).order("name"),
      db.from("store_settings").select("*").single(),
    ]);
    const lines: any[] = items ?? [];

    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const W = 595, H = 842, M = 36;
    let page = pdf.addPage([W, H]);

    const text = (t: string, x: number, yy: number, size = 9, f = font, color = INK) =>
      page.drawText(safe(t), { x, y: yy, size, font: f, color });
    const right = (t: string, xr: number, yy: number, size = 9, f = font, color = INK) =>
      page.drawText(safe(t), { x: xr - f.widthOfTextAtSize(safe(t), size), y: yy, size, font: f, color });
    const hline = (yy: number, x1 = M, x2 = W - M, th = 0.6, color = LINE) =>
      page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: th, color });

    const hdrFill = isCancelled ? CANCEL_HEADER : SKY_HEADER;
    const hdrSoft = isCancelled ? CANCEL_SOFT : SKY_SOFT;
    const hdrBorder = isCancelled ? CANCEL_BORDER : SKY_BORDER;
    const hdrInk = isCancelled ? CANCEL_INK : SKY_INK;
    const hdrAccent = isCancelled ? CANCEL_BORDER : SKY_ACCENT;
    const docNum = String(o.invoice_number ?? o.order_number);

    // Top paper header strip + Plusmark logo + dashed paper tear divider
    const headerH = 114;
    page.drawRectangle({ x: 0, y: H - headerH, width: W, height: headerH, color: hdrFill });
    page.drawLine({
      start: { x: 0, y: H - headerH },
      end: { x: W, y: H - headerH },
      thickness: 1.2,
      color: hdrBorder,
      dashArray: [5, 3],
    });

    if (isCancelled) {
      page.drawText("CANCELLED", {
        x: 130,
        y: 320,
        size: 70,
        font: bold,
        color: rgb(0.985, 0.89, 0.89),
        rotate: degrees(32),
      });
    }

    let ly = H - 56;
    try {
      const logoImg = await pdf.embedPng(decodeBase64Bytes(PLUSMARK_LOGO_PNG_BASE64));
      const logoW = 108;
      const logoH = (logoImg.height / logoImg.width) * logoW;
      page.drawImage(logoImg, { x: M, y: H - 20 - logoH, width: logoW, height: logoH });
      text(s.seller_name ?? "Plusmark", M, H - 55, 10, bold, hdrInk);
      ly = H - 68;
    } catch {
      text(s.seller_name ?? "Plusmark", M, H - 40, 20, bold, hdrInk);
      ly = H - 56;
    }
    for (const l of [
      s.seller_address,
      s.seller_gstin ? `GSTIN: ${s.seller_gstin}` : null,
      [s.seller_phone, s.seller_email].filter(Boolean).join(" · "),
    ].filter(Boolean)) {
      text(String(l), M, ly, 8.2, font, hdrInk);
      ly -= 10.5;
    }

    const cancelledDateStr = o.cancelled_at
      ? new Date(o.cancelled_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })
      : null;
    const isPaidLike = o.payment_status === "paid" || o.payment_status === "partially_refunded" || o.payment_status === "refunded";
    const rightStatus = isCancelled
      ? Number(o.refunded_inr) > 0 || o.payment_status === "refunded"
        ? "CANCELLED · REFUNDED"
        : isPaidLike
          ? "CANCELLED · REFUND QUEUED"
          : "CANCELLED · VOID"
      : `${o.payment_status === "paid" ? "Paid" : "Pending"} (${String(o.payment_method ?? "").toUpperCase()})`;

    right(
      isCancelled ? (o.invoice_number ? "CANCELLED INVOICE" : "CANCELLED BILL") : "TAX INVOICE",
      W - M,
      H - 36,
      15,
      bold,
      hdrAccent
    );
    right(isCancelled ? `${docNum} (VOID)` : docNum, W - M, H - 52, 10, bold, hdrInk);
    right(
      isCancelled && cancelledDateStr
        ? `Order ${o.order_number} · Cancelled ${cancelledDateStr}`
        : `Order ${o.order_number} · ${new Date(o.paid_at ?? o.placed_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
      W - M,
      H - 67,
      8.5,
      font,
      hdrInk
    );
    right(rightStatus, W - M, H - 80, 8.5, bold, hdrInk);

    let y = H - headerH - 22;

    if (isCancelled) {
      page.drawRectangle({ x: M, y: y - 20, width: W - 2 * M, height: 22, color: CANCEL_HEADER });
      text(
        o.invoice_number
          ? `ORDER CANCELLED${cancelledDateStr ? " ON " + cancelledDateStr : ""} - ORIGINAL TAX INVOICE VOID FOR GST CREDIT`
          : `ORDER CANCELLED${cancelledDateStr ? " ON " + cancelledDateStr : ""} - CANCELLED BILL (ZERO PAYABLE)`,
        M + 10,
        y - 13,
        8,
        bold,
        CANCEL_INK
      );
      y -= 30;
    }

    // Minimal 2-column Bill To / Ship To cards
    const addr = (a: any) =>
      [
        a?.businessName ? String(a.businessName).trim() : null,
        a?.recipientName,
        a?.gstin ? `GSTIN: ${String(a.gstin).trim().toUpperCase()}` : null,
        a?.line1,
        a?.line2,
        a?.landmark,
        `${a?.city ?? ""}, ${a?.state ?? ""} ${a?.pincode ?? ""}`,
        a?.phone ? `Tel: ${a.phone}` : null,
      ].filter(Boolean) as string[];
    const bill = addr(o.billing_address);
    const ship = addr(o.shipping_address);
    const addrLines = Math.max(bill.length, ship.length, 1);
    const boxH = 26 + addrLines * 11;
    const halfW = (W - 2 * M - 12) / 2;

    page.drawRectangle({ x: M, y: y - boxH, width: halfW, height: boxH, color: SKY_ROW });
    page.drawRectangle({ x: M + halfW + 12, y: y - boxH, width: halfW, height: boxH, color: SKY_ROW });

    text("BILLED TO", M + 10, y - 14, 7.5, bold, hdrAccent);
    text(isCancelled ? "DELIVERY CANCELLED" : "DELIVERED TO", M + halfW + 22, y - 14, 7.5, bold, hdrAccent);
    for (let i = 0; i < addrLines; i++) {
      if (bill[i]) text(bill[i], M + 10, y - 27 - i * 11, 8.5, i === 0 ? bold : font, INK);
      if (ship[i]) text(ship[i], M + halfW + 22, y - 27 - i * 11, 8.5, i === 0 ? bold : font, INK);
    }

    y -= boxH + 14;
    text(`${o.customer_name ?? ""} · ${o.email}${o.phone ? " · " + o.phone : ""}`, M, y, 8, font, MUTED);
    y -= 16;

    // Clean 10-column GST table (exact 523pt total width)
    const cols = [
      { h: "#", x: M, w: 18, r: false },
      { h: "Item", x: M + 18, w: 155, r: false },
      { h: "HSN", x: M + 173, w: 40, r: false },
      { h: "Qty", x: M + 213, w: 24, r: true },
      { h: "Rate", x: M + 237, w: 52, r: true },
      { h: "Disc.", x: M + 289, w: 38, r: true },
      { h: "Taxable", x: M + 327, w: 54, r: true },
      { h: "GST%", x: M + 381, w: 32, r: true },
      { h: "GST", x: M + 413, w: 48, r: true },
      { h: "Amount", x: M + 461, w: 62, r: true },
    ];
    const head = () => {
      page.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 18, color: hdrFill });
      for (const c of cols) c.r ? right(c.h, c.x + c.w - 3, y, 8, bold, hdrInk) : text(c.h, c.x + 3, y, 8, bold, hdrInk);
      y -= 19;
    };
    head();

    let rowIdx = 0;
    const row = (cells: string[], boldRow = false) => {
      if (y < 148) {
        page = pdf.addPage([W, H]);
        y = H - M;
        head();
      }
      if (rowIdx % 2 === 1) {
        page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 14, color: SKY_ROW });
      }
      rowIdx += 1;
      const f = boldRow ? bold : font;
      cols.forEach((c, i) => {
        const t = cells[i] ?? "";
        if (c.r) right(t, c.x + c.w - 3, y, 8, f, INK);
        else {
          let tt = safe(t);
          while (f.widthOfTextAtSize(tt, 8) > c.w - 6 && tt.length > 1) tt = tt.slice(0, -1);
          text(tt, c.x + 3, y, 8, f, INK);
        }
      });
      y -= 15;
    };

    let sumTaxable = 0, sumGst = 0;
    lines.forEach((it, i) => {
      sumTaxable += Number(it.taxable_inr);
      sumGst += Number(it.gst_inr);
      row([
        String(i + 1),
        `${it.name}${it.variant_label ? " - " + it.variant_label : ""}`,
        it.hsn_code ?? "",
        String(it.quantity),
        money(it.unit_price_inr),
        money(it.discount_inr),
        money(it.taxable_inr),
        String(Number(it.gst_rate)),
        money(it.gst_inr),
        money(it.line_total_inr),
      ]);
    });
    const shipTaxable = Number(o.taxable_inr) - sumTaxable;
    const shipGst = Number(o.gst_inr) - sumGst;
    if (shipTaxable > 0.004 || shipGst > 0.004) {
      const rate = shipTaxable > 0 ? Math.round((shipGst / shipTaxable) * 100) : 0;
      row([
        String(lines.length + 1),
        "Shipping & handling",
        "9965",
        "1",
        "",
        "",
        money(shipTaxable),
        String(rate),
        money(shipGst),
        money(shipTaxable + shipGst),
      ]);
    }
    hline(y + 6, M, W - M, 0.7, hdrBorder);
    y -= 10;

    // Tinted summary block
    const summaryW = 240;
    const summaryX = W - M - summaryW;
    const totRows: [string, string, boolean][] = [
      ["Taxable value", "Rs " + money(o.taxable_inr), false],
      ...(Number(o.igst_inr) > 0
        ? ([["IGST", "Rs " + money(o.igst_inr), false]] as [string, string, boolean][])
        : ([
            ["CGST", "Rs " + money(o.cgst_inr), false],
            ["SGST / UTGST", "Rs " + money(o.sgst_inr), false],
          ] as [string, string, boolean][])),
      ...(Number(o.discount_inr) > 0
        ? ([[`Discount${o.coupon_code ? " (" + o.coupon_code + ")" : ""}`, "- Rs " + money(o.discount_inr), false]] as [string, string, boolean][])
        : []),
      ...(isCancelled
        ? ([
            ["Original Bill Value", "Rs " + money(o.total_inr), false],
            ...(Number(o.refunded_inr) > 0 && Number(o.total_inr) > Number(o.refunded_inr)
              ? ([
                  ["Cancellation Charge", "Rs " + money(Number(o.total_inr) - Number(o.refunded_inr)), false],
                  ["Refunded to Customer", "Rs " + money(o.refunded_inr), false],
                ] as [string, string, boolean][])
              : ([
                  ["Cancellation Credit", "- Rs " + money(o.total_inr), false],
                  ...(Number(o.refunded_inr) > 0 ? ([["Refunded", "Rs " + money(o.refunded_inr), false]] as [string, string, boolean][]) : []),
                ] as [string, string, boolean][])),
            ["Cancelled Total (Void)", "Rs 0.00", true],
          ] as [string, string, boolean][])
        : ([
            ["Invoice Total", "Rs " + money(o.total_inr), true],
            ...(Number(o.refunded_inr) > 0 ? ([["Refunded", "Rs " + money(o.refunded_inr), false]] as [string, string, boolean][]) : []),
          ] as [string, string, boolean][])),
    ];

    if (y - totRows.length * 16 - 50 < M) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }

    const boxTop = y;
    const boxHeight = totRows.length * 15 + 14;
    page.drawRectangle({ x: summaryX, y: boxTop - boxHeight, width: summaryW, height: boxHeight, color: hdrSoft });

    let ty = boxTop - 13;
    for (const [label, value, strong] of totRows) {
      if (strong) {
        page.drawRectangle({ x: summaryX + 4, y: ty - 4, width: summaryW - 8, height: 16, color: hdrFill });
      }
      text(label, summaryX + 10, ty, strong ? 9.5 : 8.5, strong ? bold : font, strong ? hdrInk : MUTED);
      right(value, W - M - 10, ty, strong ? 9.5 : 8.5, strong ? bold : font, strong ? hdrInk : INK);
      ty -= 15;
    }

    y = boxTop - boxHeight - 16;
    text(
      isCancelled
        ? `In words: Zero Rupees Only (Cancelled - original Rs ${money(o.total_inr)} void)`
        : `In words: ${rupeesInWords(Number(o.total_inr))}`,
      M,
      y,
      8.5,
      bold,
      hdrInk
    );
    y -= 13;
    text(
      isCancelled
        ? "This cancelled bill is void and not valid for supply or GST input tax credit."
        : o.prices_include_gst
          ? "Prices include applicable GST."
          : "GST charged on taxable value above.",
      M,
      y,
      8,
      font,
      MUTED
    );
    y -= 20;
    hline(y + 8, M, W - M, 0.5, LINE);
    text(
      isCancelled ? "Computer-generated cancelled order statement - void." : "Computer-generated invoice - no signature required.",
      M,
      y - 4,
      7.5,
      font,
      MUTED
    );
    right(`For ${s.seller_name ?? "Plusmark"}`, W - M, y - 4, 8.5, bold, hdrInk);

    const bytes = await pdf.save();
    return new Response(bytes, {
      status: 200,
      headers: {
        ...corsFor(req),
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${(isCancelled ? "CANCELLED-" : "") + docNum.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("invoice", e);
    return json(req, { error: "invoice_failed", message: (e as Error).message }, 500);
  }
});
