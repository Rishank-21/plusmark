/**
 * Pure Indian GST report transformation, official CBIC State/UT code mapping,
 * GSTR-1 Table 4A (B2B), Table 7 (B2CS State-wise), Table 12 (HSN/SKU Summary),
 * Sales Register, Credit Notes, RFC-4180 UTF-8 BOM CSV and multi-sheet Excel XML (.xls) builder.
 */

export interface GstSellerInfo {
  name: string;
  gstin: string;
  state: string;
  address: string;
  shipping_gst_rate: number;
}

export interface GstRawLine {
  order_id: string;
  order_number: string;
  invoice_number: string;
  has_official_invoice: boolean;
  invoice_date: string;
  order_date: string;
  month: string;
  order_status: string;
  payment_status: string;
  payment_method: string;
  recipient_name: string;
  email: string;
  phone: string;
  buyer_gstin: string;
  place_of_supply_state: string;
  billing_state: string;
  city: string;
  pincode: string;
  line_id: string;
  sku: string;
  item_name: string;
  hsn_code: string;
  uqc: string;
  is_shipping: boolean;
  quantity: number;
  returned_qty: number;
  unit_price_inr: number;
  discount_inr: number;
  taxable_inr: number;
  gst_rate: number;
  gst_inr: number;
  line_total_inr: number;
  invoice_total_inr: number;
}

export interface GstRawCreditNote {
  order_id: string;
  order_number: string;
  invoice_number: string;
  note_date: string;
  original_date: string;
  order_status: string;
  payment_status: string;
  recipient_name: string;
  buyer_gstin: string;
  place_of_supply_state: string;
  taxable_inr: number;
  cgst_inr: number;
  sgst_inr: number;
  igst_inr: number;
  gst_inr: number;
  total_inr: number;
  refunded_inr: number;
  skus: string;
}

export interface GstDetailedRpcPayload {
  seller: GstSellerInfo;
  period: { from: string; to: string };
  lines: GstRawLine[];
  credit_notes: GstRawCreditNote[];
}

export interface GstEnrichedLine extends GstRawLine {
  state_code: string;
  state_name: string;
  place_of_supply: string;
  supply_type: "B2B" | "B2C";
  tax_type: "CGST+SGST" | "IGST";
  cgst_inr: number;
  sgst_inr: number;
  igst_inr: number;
  cess_inr: number;
}

export interface GstStateSummaryRow {
  place_of_supply: string;
  state_code: string;
  state_name: string;
  tax_type: "CGST+SGST" | "IGST";
  gst_rate: number;
  orders: number;
  qty: number;
  taxable_inr: number;
  igst_inr: number;
  cgst_inr: number;
  sgst_inr: number;
  cess_inr: number;
  total_gst_inr: number;
  total_value_inr: number;
}

export interface GstHsnSkuSummaryRow {
  sku: string;
  hsn_code: string;
  description: string;
  uqc: string;
  gst_rate: number;
  qty: number;
  orders: number;
  states_count: number;
  taxable_inr: number;
  igst_inr: number;
  cgst_inr: number;
  sgst_inr: number;
  cess_inr: number;
  total_gst_inr: number;
  total_value_inr: number;
}

export interface GstB2bRow {
  gstin: string;
  receiver_name: string;
  invoice_number: string;
  invoice_date_gstr: string;
  invoice_value: number;
  place_of_supply: string;
  reverse_charge: "N";
  applicable_pct: string;
  invoice_type: "Regular B2B";
  ecommerce_gstin: string;
  rate: number;
  taxable_value: number;
  cess_amount: number;
}

export interface GstCreditNoteEnriched extends GstRawCreditNote {
  state_code: string;
  state_name: string;
  place_of_supply: string;
  supply_type: "B2B" | "B2C";
  note_type: "Credit Note (Refund)" | "Cancelled Invoice" | "Cancelled Order";
}

export interface GstFilters {
  state: string; // "" = all, else state_code or state_name
  sku: string; // "" = all, else exact SKU
  skuSearch: string; // free-text match on SKU / HSN / product name
  supplyType: "all" | "B2B" | "B2C";
  taxType: "all" | "INTRA" | "INTER";
  gstRate: string; // "" = all, else numeric rate string
  includeShipping: boolean;
}

/** Official CBIC 2-digit Indian GST State / Union Territory codes. */
const GST_STATES: [string, string, string[]][] = [
  ["01", "Jammu and Kashmir", ["j&k", "jammu & kashmir", "jammu kashmir"]],
  ["02", "Himachal Pradesh", ["hp"]],
  ["03", "Punjab", ["pb"]],
  ["04", "Chandigarh", ["ch"]],
  ["05", "Uttarakhand", ["uttaranchal", "uk"]],
  ["06", "Haryana", ["hr"]],
  ["07", "Delhi", ["new delhi", "nct of delhi", "delhi ncr", "dl"]],
  ["08", "Rajasthan", ["rj"]],
  ["09", "Uttar Pradesh", ["up"]],
  ["10", "Bihar", ["br"]],
  ["11", "Sikkim", ["sk"]],
  ["12", "Arunachal Pradesh", ["ar"]],
  ["13", "Nagaland", ["nl"]],
  ["14", "Manipur", ["mn"]],
  ["15", "Mizoram", ["mz"]],
  ["16", "Tripura", ["tr"]],
  ["17", "Meghalaya", ["ml"]],
  ["18", "Assam", ["as"]],
  ["19", "West Bengal", ["wb"]],
  ["20", "Jharkhand", ["jh"]],
  ["21", "Odisha", ["orissa", "od", "or"]],
  ["22", "Chhattisgarh", ["chattisgarh", "cg"]],
  ["23", "Madhya Pradesh", ["mp"]],
  ["24", "Gujarat", ["gj", "guj"]],
  ["26", "Dadra and Nagar Haveli and Daman and Diu", ["daman and diu", "daman & diu", "dadra and nagar haveli", "dnhdd", "dd", "dn"]],
  ["27", "Maharashtra", ["mh"]],
  ["29", "Karnataka", ["ka"]],
  ["30", "Goa", ["ga"]],
  ["31", "Lakshadweep", ["ld"]],
  ["32", "Kerala", ["kl"]],
  ["33", "Tamil Nadu", ["tamilnadu", "tn"]],
  ["34", "Puducherry", ["pondicherry", "py"]],
  ["35", "Andaman and Nicobar Islands", ["andaman & nicobar", "andaman and nicobar", "an"]],
  ["36", "Telangana", ["telengana", "ts", "tg"]],
  ["37", "Andhra Pradesh", ["ap"]],
  ["38", "Ladakh", ["la"]],
  ["97", "Other Territory", ["other"]]
];

const CODE_TO_STATE = new Map<string, string>();
const KEY_TO_STATE = new Map<string, { code: string; name: string }>();
for (const [code, name, aliases] of GST_STATES) {
  CODE_TO_STATE.set(code, name);
  KEY_TO_STATE.set(name.toLowerCase(), { code, name });
  KEY_TO_STATE.set(code, { code, name });
  for (const a of aliases) KEY_TO_STATE.set(a.toLowerCase(), { code, name });
}

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function isValidGstin(gstin: string | null | undefined): boolean {
  return GSTIN_RE.test((gstin ?? "").trim().toUpperCase());
}

export function resolveGstPlaceOfSupply(
  stateRaw: string | null | undefined,
  gstinRaw?: string | null
): { code: string; name: string; posLabel: string } {
  const cleanGstin = (gstinRaw ?? "").trim().toUpperCase();
  if (cleanGstin.length >= 2 && CODE_TO_STATE.has(cleanGstin.slice(0, 2))) {
    const code = cleanGstin.slice(0, 2);
    const name = CODE_TO_STATE.get(code)!;
    return { code, name, posLabel: `${code}-${name}` };
  }

  const raw = (stateRaw ?? "").trim();
  if (!raw) return { code: "", name: "Unknown", posLabel: "Unknown" };

  // Strip leading "24-" if already formatted
  const stripped = raw.replace(/^\d{2}\s*[-–]\s*/, "").trim();
  const hit =
    KEY_TO_STATE.get(raw.toLowerCase()) ??
    KEY_TO_STATE.get(stripped.toLowerCase()) ??
    null;
  if (hit) {
    return { code: hit.code, name: hit.name, posLabel: `${hit.code}-${hit.name}` };
  }
  return { code: "", name: stripped || raw, posLabel: stripped || raw };
}

export function isIntraStateSupply(
  pos: { code: string; name: string },
  sellerState: string,
  sellerGstin?: string | null
): boolean {
  const seller = resolveGstPlaceOfSupply(sellerState, sellerGstin);
  if (pos.code && seller.code) return pos.code === seller.code;
  return pos.name.trim().toLowerCase() === seller.name.trim().toLowerCase();
}

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function formatGstrDate(isoDate: string): string {
  const m = String(isoDate ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return `${m[3]}-${MONTHS_SHORT[monthIdx]}-${m[1]}`;
}

export function enrichGstLines(raw: GstDetailedRpcPayload): GstEnrichedLine[] {
  const seller = raw.seller;
  return (raw.lines ?? []).map((line) => {
    const cleanGstin = (line.buyer_gstin ?? "").trim().toUpperCase();
    const pos = resolveGstPlaceOfSupply(line.place_of_supply_state || line.billing_state, cleanGstin);
    const intra = isIntraStateSupply(pos, seller.state, seller.gstin);
    const gst = r2(Number(line.gst_inr));
    const cgst = intra ? r2(gst / 2) : 0;
    const sgst = intra ? r2(gst - cgst) : 0;
    const igst = intra ? 0 : gst;
    return {
      ...line,
      buyer_gstin: cleanGstin,
      sku: (line.sku || "NO-SKU").trim(),
      hsn_code: (line.hsn_code || "").trim(),
      quantity: Number(line.quantity ?? 0),
      unit_price_inr: r2(Number(line.unit_price_inr)),
      discount_inr: r2(Number(line.discount_inr)),
      taxable_inr: r2(Number(line.taxable_inr)),
      gst_rate: r2(Number(line.gst_rate)),
      gst_inr: gst,
      line_total_inr: r2(Number(line.line_total_inr)),
      invoice_total_inr: r2(Number(line.invoice_total_inr)),
      state_code: pos.code,
      state_name: pos.name,
      place_of_supply: pos.posLabel,
      supply_type: cleanGstin ? "B2B" : "B2C",
      tax_type: intra ? "CGST+SGST" : "IGST",
      cgst_inr: cgst,
      sgst_inr: sgst,
      igst_inr: igst,
      cess_inr: 0
    };
  });
}

export function enrichCreditNotes(raw: GstDetailedRpcPayload): GstCreditNoteEnriched[] {
  return (raw.credit_notes ?? []).map((cn) => {
    const cleanGstin = (cn.buyer_gstin ?? "").trim().toUpperCase();
    const pos = resolveGstPlaceOfSupply(cn.place_of_supply_state, cleanGstin);
    const note_type: GstCreditNoteEnriched["note_type"] =
      Number(cn.refunded_inr) > 0
        ? "Credit Note (Refund)"
        : cn.invoice_number !== cn.order_number
          ? "Cancelled Invoice"
          : "Cancelled Order";
    return {
      ...cn,
      buyer_gstin: cleanGstin,
      taxable_inr: r2(Number(cn.taxable_inr)),
      cgst_inr: r2(Number(cn.cgst_inr)),
      sgst_inr: r2(Number(cn.sgst_inr)),
      igst_inr: r2(Number(cn.igst_inr)),
      gst_inr: r2(Number(cn.gst_inr)),
      total_inr: r2(Number(cn.total_inr)),
      refunded_inr: r2(Number(cn.refunded_inr)),
      state_code: pos.code,
      state_name: pos.name,
      place_of_supply: pos.posLabel,
      supply_type: cleanGstin ? "B2B" : "B2C",
      note_type
    };
  });
}

export function filterGstLines(lines: GstEnrichedLine[], f: GstFilters): GstEnrichedLine[] {
  const q = f.skuSearch.trim().toLowerCase();
  return lines.filter((l) => {
    if (!f.includeShipping && l.is_shipping) return false;
    if (f.state) {
      const target = f.state.toLowerCase();
      if (l.place_of_supply.toLowerCase() !== target && l.state_name.toLowerCase() !== target && l.state_code !== f.state) {
        return false;
      }
    }
    if (f.sku && l.sku.toLowerCase() !== f.sku.toLowerCase()) return false;
    if (q && !`${l.sku} ${l.hsn_code} ${l.item_name} ${l.invoice_number} ${l.order_number}`.toLowerCase().includes(q)) {
      return false;
    }
    if (f.supplyType !== "all" && l.supply_type !== f.supplyType) return false;
    if (f.taxType === "INTRA" && l.tax_type !== "CGST+SGST") return false;
    if (f.taxType === "INTER" && l.tax_type !== "IGST") return false;
    if (f.gstRate !== "" && Math.abs(l.gst_rate - Number(f.gstRate)) > 0.01) return false;
    return true;
  });
}

export function filterCreditNotes(notes: GstCreditNoteEnriched[], f: GstFilters): GstCreditNoteEnriched[] {
  const q = f.skuSearch.trim().toLowerCase();
  return notes.filter((n) => {
    if (f.state) {
      const target = f.state.toLowerCase();
      if (n.place_of_supply.toLowerCase() !== target && n.state_name.toLowerCase() !== target && n.state_code !== f.state) {
        return false;
      }
    }
    if (f.sku && !n.skus.toLowerCase().includes(f.sku.toLowerCase())) return false;
    if (q && !`${n.skus} ${n.invoice_number} ${n.order_number} ${n.recipient_name}`.toLowerCase().includes(q)) {
      return false;
    }
    if (f.supplyType !== "all" && n.supply_type !== f.supplyType) return false;
    if (f.taxType === "INTRA" && n.igst_inr > 0) return false;
    if (f.taxType === "INTER" && n.igst_inr === 0 && (n.cgst_inr > 0 || n.sgst_inr > 0)) return false;
    return true;
  });
}

export function buildStateSummary(lines: GstEnrichedLine[]): GstStateSummaryRow[] {
  const map = new Map<string, GstStateSummaryRow & { _orders: Set<string> }>();
  for (const l of lines) {
    const key = `${l.place_of_supply}|${l.tax_type}|${l.gst_rate}`;
    let row = map.get(key);
    if (!row) {
      row = {
        place_of_supply: l.place_of_supply,
        state_code: l.state_code,
        state_name: l.state_name,
        tax_type: l.tax_type,
        gst_rate: l.gst_rate,
        orders: 0,
        qty: 0,
        taxable_inr: 0,
        igst_inr: 0,
        cgst_inr: 0,
        sgst_inr: 0,
        cess_inr: 0,
        total_gst_inr: 0,
        total_value_inr: 0,
        _orders: new Set<string>()
      };
      map.set(key, row);
    }
    row._orders.add(l.order_id);
    row.orders = row._orders.size;
    row.qty += l.is_shipping ? 0 : l.quantity;
    row.taxable_inr = r2(row.taxable_inr + l.taxable_inr);
    row.igst_inr = r2(row.igst_inr + l.igst_inr);
    row.cgst_inr = r2(row.cgst_inr + l.cgst_inr);
    row.sgst_inr = r2(row.sgst_inr + l.sgst_inr);
    row.total_gst_inr = r2(row.total_gst_inr + l.gst_inr);
    row.total_value_inr = r2(row.total_value_inr + l.line_total_inr);
  }
  return [...map.values()]
    .map(({ _orders: _unused, ...rest }) => {
      void _unused;
      return rest;
    })
    .sort((a, b) => a.place_of_supply.localeCompare(b.place_of_supply) || a.gst_rate - b.gst_rate);
}

export function buildHsnSkuSummary(lines: GstEnrichedLine[]): GstHsnSkuSummaryRow[] {
  const map = new Map<string, GstHsnSkuSummaryRow & { _orders: Set<string>; _states: Set<string> }>();
  for (const l of lines) {
    const key = `${l.sku}|${l.hsn_code}|${l.gst_rate}`;
    let row = map.get(key);
    if (!row) {
      row = {
        sku: l.sku,
        hsn_code: l.hsn_code,
        description: l.item_name,
        uqc: l.uqc || (l.is_shipping ? "OTH" : "NOS"),
        gst_rate: l.gst_rate,
        qty: 0,
        orders: 0,
        states_count: 0,
        taxable_inr: 0,
        igst_inr: 0,
        cgst_inr: 0,
        sgst_inr: 0,
        cess_inr: 0,
        total_gst_inr: 0,
        total_value_inr: 0,
        _orders: new Set<string>(),
        _states: new Set<string>()
      };
      map.set(key, row);
    }
    row._orders.add(l.order_id);
    row._states.add(l.place_of_supply);
    row.orders = row._orders.size;
    row.states_count = row._states.size;
    row.qty += l.quantity;
    row.taxable_inr = r2(row.taxable_inr + l.taxable_inr);
    row.igst_inr = r2(row.igst_inr + l.igst_inr);
    row.cgst_inr = r2(row.cgst_inr + l.cgst_inr);
    row.sgst_inr = r2(row.sgst_inr + l.sgst_inr);
    row.total_gst_inr = r2(row.total_gst_inr + l.gst_inr);
    row.total_value_inr = r2(row.total_value_inr + l.line_total_inr);
  }
  return [...map.values()]
    .map(({ _orders: _o, _states: _s, ...rest }) => {
      void _o;
      void _s;
      return rest;
    })
    .sort((a, b) => b.total_value_inr - a.total_value_inr || a.sku.localeCompare(b.sku));
}

/** Official GSTR-1 Table 4A B2B layout grouped by (invoice_number, gst_rate). */
export function buildB2bGstr1(lines: GstEnrichedLine[]): GstB2bRow[] {
  const map = new Map<string, GstB2bRow>();
  for (const l of lines) {
    if (l.supply_type !== "B2B") continue;
    const key = `${l.invoice_number}|${l.gst_rate}`;
    let row = map.get(key);
    if (!row) {
      row = {
        gstin: l.buyer_gstin,
        receiver_name: l.recipient_name,
        invoice_number: l.invoice_number,
        invoice_date_gstr: formatGstrDate(l.invoice_date),
        invoice_value: l.invoice_total_inr,
        place_of_supply: l.place_of_supply,
        reverse_charge: "N",
        applicable_pct: "",
        invoice_type: "Regular B2B",
        ecommerce_gstin: "",
        rate: l.gst_rate,
        taxable_value: 0,
        cess_amount: 0
      };
      map.set(key, row);
    }
    row.taxable_value = r2(row.taxable_value + l.taxable_inr);
  }
  return [...map.values()].sort(
    (a, b) => a.invoice_number.localeCompare(b.invoice_number) || a.rate - b.rate
  );
}

export function computeGstTotals(lines: GstEnrichedLine[]) {
  const orders = new Set<string>();
  const states = new Set<string>();
  const skus = new Set<string>();
  let qty = 0;
  let taxable = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  let gst = 0;
  let value = 0;
  for (const l of lines) {
    orders.add(l.order_id);
    states.add(l.place_of_supply);
    if (!l.is_shipping) {
      skus.add(l.sku);
      qty += l.quantity;
    }
    taxable = r2(taxable + l.taxable_inr);
    cgst = r2(cgst + l.cgst_inr);
    sgst = r2(sgst + l.sgst_inr);
    igst = r2(igst + l.igst_inr);
    gst = r2(gst + l.gst_inr);
    value = r2(value + l.line_total_inr);
  }
  return {
    orders: orders.size,
    states: states.size,
    skus: skus.size,
    qty,
    taxable_inr: taxable,
    cgst_inr: cgst,
    sgst_inr: sgst,
    igst_inr: igst,
    total_gst_inr: gst,
    total_value_inr: value
  };
}

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  let s = String(v);
  // Neutralize spreadsheet formula injection for untrusted text fields
  if (/^[=+@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toBomCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const body = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(","))
  ].join("\r\n");
  return `\uFEFF${body}`;
}

export function salesRegisterCsv(lines: GstEnrichedLine[]): string {
  const headers = [
    "Invoice Number",
    "Invoice Date",
    "Order Number",
    "Order Status",
    "Supply Type",
    "Recipient Name",
    "GSTIN/UIN of Recipient",
    "Place of Supply",
    "State Code",
    "State Name",
    "City",
    "PIN Code",
    "Reverse Charge",
    "SKU",
    "Product / Description",
    "HSN/SAC",
    "UQC",
    "Quantity",
    "Unit Rate",
    "Discount",
    "Taxable Value",
    "GST Rate (%)",
    "Tax Type",
    "IGST Amount",
    "CGST Amount",
    "SGST/UTGST Amount",
    "Cess Amount",
    "Total Tax",
    "Invoice Line Total"
  ];
  const t = computeGstTotals(lines);
  const rows: (string | number)[][] = lines.map((l) => [
    l.invoice_number,
    l.invoice_date,
    l.order_number,
    l.order_status,
    l.supply_type,
    l.recipient_name,
    l.buyer_gstin,
    l.place_of_supply,
    l.state_code,
    l.state_name,
    l.city,
    l.pincode,
    "N",
    l.sku,
    l.item_name,
    l.hsn_code,
    l.uqc,
    l.quantity,
    l.unit_price_inr.toFixed(2),
    l.discount_inr.toFixed(2),
    l.taxable_inr.toFixed(2),
    l.gst_rate,
    l.tax_type,
    l.igst_inr.toFixed(2),
    l.cgst_inr.toFixed(2),
    l.sgst_inr.toFixed(2),
    "0.00",
    l.gst_inr.toFixed(2),
    l.line_total_inr.toFixed(2)
  ]);
  if (rows.length > 0) {
    rows.push([
      "TOTAL", "", "", "", "", "", "", `${t.states} states`, "", "", "", "", "", `${t.skus} SKUs`, "", "", "",
      t.qty, "", "", t.taxable_inr.toFixed(2), "", "", t.igst_inr.toFixed(2), t.cgst_inr.toFixed(2),
      t.sgst_inr.toFixed(2), "0.00", t.total_gst_inr.toFixed(2), t.total_value_inr.toFixed(2)
    ]);
  }
  return toBomCsv(headers, rows);
}

export function stateSummaryCsv(rows: GstStateSummaryRow[]): string {
  const headers = [
    "Place Of Supply",
    "State Code",
    "State Name",
    "Tax Type",
    "Applicable % of Tax Rate",
    "Rate",
    "Orders",
    "Qty",
    "Taxable Value",
    "Integrated Tax (IGST)",
    "Central Tax (CGST)",
    "State/UT Tax (SGST)",
    "Cess Amount",
    "Total Tax",
    "Total Invoice Value"
  ];
  const body: (string | number)[][] = rows.map((r) => [
    r.place_of_supply,
    r.state_code,
    r.state_name,
    r.tax_type,
    "",
    r.gst_rate,
    r.orders,
    r.qty,
    r.taxable_inr.toFixed(2),
    r.igst_inr.toFixed(2),
    r.cgst_inr.toFixed(2),
    r.sgst_inr.toFixed(2),
    "0.00",
    r.total_gst_inr.toFixed(2),
    r.total_value_inr.toFixed(2)
  ]);
  if (body.length > 0) {
    const sum = (k: keyof GstStateSummaryRow) => r2(rows.reduce((a, b) => a + Number(b[k] || 0), 0)).toFixed(2);
    body.push([
      "TOTAL", "", "", "", "", "",
      rows.reduce((a, b) => a + b.orders, 0),
      rows.reduce((a, b) => a + b.qty, 0),
      sum("taxable_inr"), sum("igst_inr"), sum("cgst_inr"), sum("sgst_inr"), "0.00", sum("total_gst_inr"), sum("total_value_inr")
    ]);
  }
  return toBomCsv(headers, body);
}

export function hsnSkuSummaryCsv(rows: GstHsnSkuSummaryRow[]): string {
  const headers = [
    "SKU",
    "HSN",
    "Description",
    "UQC",
    "Total Quantity",
    "Total Value",
    "Rate",
    "Taxable Value",
    "Integrated Tax Amount",
    "Central Tax Amount",
    "State/UT Tax Amount",
    "Cess Amount",
    "Total Tax",
    "Orders",
    "States"
  ];
  const body: (string | number)[][] = rows.map((r) => [
    r.sku,
    r.hsn_code,
    r.description,
    r.uqc,
    r.qty,
    r.total_value_inr.toFixed(2),
    r.gst_rate,
    r.taxable_inr.toFixed(2),
    r.igst_inr.toFixed(2),
    r.cgst_inr.toFixed(2),
    r.sgst_inr.toFixed(2),
    "0.00",
    r.total_gst_inr.toFixed(2),
    r.orders,
    r.states_count
  ]);
  if (body.length > 0) {
    const sum = (k: keyof GstHsnSkuSummaryRow) => r2(rows.reduce((a, b) => a + Number(b[k] || 0), 0)).toFixed(2);
    body.push([
      "TOTAL", "", "", "",
      rows.reduce((a, b) => a + b.qty, 0),
      sum("total_value_inr"), "", sum("taxable_inr"), sum("igst_inr"), sum("cgst_inr"), sum("sgst_inr"), "0.00", sum("total_gst_inr"),
      "", ""
    ]);
  }
  return toBomCsv(headers, body);
}

export function b2bGstr1Csv(rows: GstB2bRow[]): string {
  const headers = [
    "GSTIN/UIN of Recipient",
    "Receiver Name",
    "Invoice Number",
    "Invoice date",
    "Invoice Value",
    "Place Of Supply",
    "Reverse Charge",
    "Applicable % of Tax Rate",
    "Invoice Type",
    "E-Commerce GSTIN",
    "Rate",
    "Taxable Value",
    "Cess Amount"
  ];
  return toBomCsv(
    headers,
    rows.map((r) => [
      r.gstin,
      r.receiver_name,
      r.invoice_number,
      r.invoice_date_gstr,
      r.invoice_value.toFixed(2),
      r.place_of_supply,
      r.reverse_charge,
      r.applicable_pct,
      r.invoice_type,
      r.ecommerce_gstin,
      r.rate,
      r.taxable_value.toFixed(2),
      r.cess_amount.toFixed(2)
    ])
  );
}

export function creditNotesCsv(notes: GstCreditNoteEnriched[]): string {
  const headers = [
    "Note Type",
    "Note Date",
    "Original Invoice No.",
    "Order Number",
    "Original Date",
    "Status",
    "Supply Type",
    "Recipient Name",
    "GSTIN/UIN",
    "Place of Supply",
    "SKUs",
    "Taxable Value",
    "IGST Amount",
    "CGST Amount",
    "SGST/UTGST Amount",
    "Total GST",
    "Original Order Value",
    "Refunded Amount"
  ];
  return toBomCsv(
    headers,
    notes.map((n) => [
      n.note_type,
      n.note_date,
      n.invoice_number,
      n.order_number,
      n.original_date,
      n.order_status,
      n.supply_type,
      n.recipient_name,
      n.buyer_gstin,
      n.place_of_supply,
      n.skus,
      n.taxable_inr.toFixed(2),
      n.igst_inr.toFixed(2),
      n.cgst_inr.toFixed(2),
      n.sgst_inr.toFixed(2),
      n.gst_inr.toFixed(2),
      n.total_inr.toFixed(2),
      n.refunded_inr.toFixed(2)
    ])
  );
}

function xmlEscape(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function xmlCell(value: string | number | null | undefined, styleId?: string): string {
  const st = styleId ? ` ss:StyleID="${styleId}"` : "";
  if (value === null || value === undefined || value === "") {
    return `<Cell${st}><Data ss:Type="String"></Data></Cell>`;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<Cell${st}><Data ss:Type="Number">${value}</Data></Cell>`;
  }
  return `<Cell${st}><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`;
}

/**
 * Generates a real multi-sheet Microsoft Excel XML workbook (.xls) with zero external dependencies.
 * Includes Summary header metadata, typed numeric cells (immune to formula injection),
 * and 5 separate CA-ready GST tabs.
 */
export function buildGstExcelWorkbook(input: {
  seller: GstSellerInfo;
  from: string;
  to: string;
  filterSummary: string;
  lines: GstEnrichedLine[];
  stateSummary: GstStateSummaryRow[];
  hsnSkuSummary: GstHsnSkuSummaryRow[];
  b2bRows: GstB2bRow[];
  creditNotes: GstCreditNoteEnriched[];
}): string {
  const t = computeGstTotals(input.lines);
  const sheet = (
    name: string,
    headers: string[],
    rows: (string | number | null | undefined)[][],
    totalRow?: (string | number | null | undefined)[]
  ) => {
    const safeName = xmlEscape(name.slice(0, 31));
    const metaRows = [
      `<Row>${xmlCell(`${input.seller.name} — ${name}`, "Title")}</Row>`,
      `<Row>${xmlCell(`Seller GSTIN: ${input.seller.gstin || "Not Set"}  |  Seller State: ${input.seller.state}  |  Period: ${input.from} to ${input.to}  |  Filters: ${input.filterSummary}`, "Meta")}</Row>`,
      `<Row></Row>`
    ].join("");
    const headerRow = `<Row>${headers.map((h) => xmlCell(h, "Header")).join("")}</Row>`;
    const dataRows = rows
      .map(
        (r) =>
          `<Row>${r
            .map((v) => xmlCell(v, typeof v === "number" ? "Num" : undefined))
            .join("")}</Row>`
      )
      .join("");
    const tRow = totalRow
      ? `<Row>${totalRow
          .map((v) => xmlCell(v, typeof v === "number" ? "TotalNum" : "Total"))
          .join("")}</Row>`
      : "";
    return `<Worksheet ss:Name="${safeName}"><Table>${metaRows}${headerRow}${dataRows}${tRow}</Table></Worksheet>`;
  };

  const s1 = sheet(
    "Sales Register",
    [
      "Invoice Number", "Invoice Date", "Order Number", "Status", "Supply Type",
      "Recipient Name", "GSTIN/UIN", "Place of Supply", "State Code", "State Name",
      "City", "PIN", "Reverse Charge", "SKU", "Description", "HSN/SAC", "UQC",
      "Qty", "Unit Rate", "Discount", "Taxable Value", "GST Rate %", "Tax Type",
      "IGST", "CGST", "SGST/UTGST", "Cess", "Total GST", "Line Total"
    ],
    input.lines.map((l) => [
      l.invoice_number, l.invoice_date, l.order_number, l.order_status, l.supply_type,
      l.recipient_name, l.buyer_gstin, l.place_of_supply, l.state_code, l.state_name,
      l.city, l.pincode, "N", l.sku, l.item_name, l.hsn_code, l.uqc,
      l.quantity, l.unit_price_inr, l.discount_inr, l.taxable_inr, l.gst_rate, l.tax_type,
      l.igst_inr, l.cgst_inr, l.sgst_inr, 0, l.gst_inr, l.line_total_inr
    ]),
    input.lines.length > 0
      ? [
          "TOTAL", "", "", "", "", "", "", `${t.states} states`, "", "", "", "", "",
          `${t.skus} SKUs`, "", "", "", t.qty, "", "", t.taxable_inr, "", "",
          t.igst_inr, t.cgst_inr, t.sgst_inr, 0, t.total_gst_inr, t.total_value_inr
        ]
      : undefined
  );

  const s2 = sheet(
    "State Summary (B2CS)",
    [
      "Place of Supply", "State Code", "State Name", "Tax Type", "Rate %",
      "Orders", "Qty", "Taxable Value", "IGST", "CGST", "SGST/UTGST", "Cess", "Total GST", "Total Value"
    ],
    input.stateSummary.map((r) => [
      r.place_of_supply, r.state_code, r.state_name, r.tax_type, r.gst_rate,
      r.orders, r.qty, r.taxable_inr, r.igst_inr, r.cgst_inr, r.sgst_inr, 0, r.total_gst_inr, r.total_value_inr
    ]),
    input.stateSummary.length > 0
      ? [
          "TOTAL", "", "", "", "",
          input.stateSummary.reduce((a, b) => a + b.orders, 0),
          input.stateSummary.reduce((a, b) => a + b.qty, 0),
          r2(input.stateSummary.reduce((a, b) => a + b.taxable_inr, 0)),
          r2(input.stateSummary.reduce((a, b) => a + b.igst_inr, 0)),
          r2(input.stateSummary.reduce((a, b) => a + b.cgst_inr, 0)),
          r2(input.stateSummary.reduce((a, b) => a + b.sgst_inr, 0)),
          0,
          r2(input.stateSummary.reduce((a, b) => a + b.total_gst_inr, 0)),
          r2(input.stateSummary.reduce((a, b) => a + b.total_value_inr, 0))
        ]
      : undefined
  );

  const s3 = sheet(
    "HSN-SKU Summary (T12)",
    [
      "SKU", "HSN/SAC", "Description", "UQC", "Rate %", "Qty", "Orders", "States",
      "Taxable Value", "IGST", "CGST", "SGST/UTGST", "Cess", "Total GST", "Total Value"
    ],
    input.hsnSkuSummary.map((r) => [
      r.sku, r.hsn_code, r.description, r.uqc, r.gst_rate, r.qty, r.orders, r.states_count,
      r.taxable_inr, r.igst_inr, r.cgst_inr, r.sgst_inr, 0, r.total_gst_inr, r.total_value_inr
    ]),
    input.hsnSkuSummary.length > 0
      ? [
          "TOTAL", "", "", "", "",
          input.hsnSkuSummary.reduce((a, b) => a + b.qty, 0),
          "", "",
          r2(input.hsnSkuSummary.reduce((a, b) => a + b.taxable_inr, 0)),
          r2(input.hsnSkuSummary.reduce((a, b) => a + b.igst_inr, 0)),
          r2(input.hsnSkuSummary.reduce((a, b) => a + b.cgst_inr, 0)),
          r2(input.hsnSkuSummary.reduce((a, b) => a + b.sgst_inr, 0)),
          0,
          r2(input.hsnSkuSummary.reduce((a, b) => a + b.total_gst_inr, 0)),
          r2(input.hsnSkuSummary.reduce((a, b) => a + b.total_value_inr, 0))
        ]
      : undefined
  );

  const s4 = sheet(
    "B2B GSTR-1 (T4A)",
    [
      "GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date",
      "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate",
      "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"
    ],
    input.b2bRows.map((r) => [
      r.gstin, r.receiver_name, r.invoice_number, r.invoice_date_gstr,
      r.invoice_value, r.place_of_supply, r.reverse_charge, r.applicable_pct,
      r.invoice_type, r.ecommerce_gstin, r.rate, r.taxable_value, r.cess_amount
    ])
  );

  const s5 = sheet(
    "Credit Notes & Cancelled",
    [
      "Note Type", "Note Date", "Original Invoice", "Order Number", "Original Date",
      "Status", "Supply Type", "Recipient Name", "GSTIN/UIN", "Place of Supply", "SKUs",
      "Taxable Value", "IGST", "CGST", "SGST/UTGST", "Total GST", "Order Value", "Refunded"
    ],
    input.creditNotes.map((n) => [
      n.note_type, n.note_date, n.invoice_number, n.order_number, n.original_date,
      n.order_status, n.supply_type, n.recipient_name, n.buyer_gstin, n.place_of_supply, n.skus,
      n.taxable_inr, n.igst_inr, n.cgst_inr, n.sgst_inr, n.gst_inr, n.total_inr, n.refunded_inr
    ])
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Title"><Font ss:Bold="1" ss:Size="13" ss:Color="#0C4A6E"/></Style>
  <Style ss:ID="Meta"><Font ss:Size="9" ss:Color="#475569"/></Style>
  <Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#0C4A6E"/><Interior ss:Color="#DCF1FE" ss:Pattern="Solid"/></Style>
  <Style ss:ID="Num"><NumberFormat ss:Format="#,##0.00"/></Style>
  <Style ss:ID="Total"><Font ss:Bold="1"/><Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/></Style>
  <Style ss:ID="TotalNum"><Font ss:Bold="1"/><Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0.00"/></Style>
 </Styles>
 ${s1}${s2}${s3}${s4}${s5}
</Workbook>`;
}
