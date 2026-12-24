import { describe, expect, it } from "vitest";
import {
  b2bGstr1Csv,
  buildB2bGstr1,
  buildGstExcelWorkbook,
  buildHsnSkuSummary,
  buildStateSummary,
  computeGstTotals,
  enrichCreditNotes,
  enrichGstLines,
  filterCreditNotes,
  filterGstLines,
  formatGstrDate,
  hsnSkuSummaryCsv,
  isIntraStateSupply,
  resolveGstPlaceOfSupply,
  salesRegisterCsv,
  stateSummaryCsv,
  type GstDetailedRpcPayload
} from "../src/lib/gst-report";

const SAMPLE_PAYLOAD: GstDetailedRpcPayload = {
  seller: {
    name: "Plusmark",
    gstin: "24ABCDE1234F1Z5",
    state: "Gujarat",
    address: "Ahmedabad",
    shipping_gst_rate: 18
  },
  period: { from: "2026-12-01T00:00:00Z", to: "2026-12-31T23:59:59Z" },
  lines: [
    {
      order_id: "o1",
      order_number: "PM-2612-1001",
      invoice_number: "PM/26-27/001",
      has_official_invoice: true,
      invoice_date: "2026-12-05",
      order_date: "2026-12-05",
      month: "2026-12",
      order_status: "delivered",
      payment_status: "paid",
      payment_method: "razorpay",
      recipient_name: "Ahmedabad School",
      email: "a@school.in",
      phone: "9876543210",
      buyer_gstin: "24XYZAB5678C1Z2",
      place_of_supply_state: "Gujarat",
      billing_state: "Gujarat",
      city: "Ahmedabad",
      pincode: "380001",
      line_id: "l1",
      sku: "PM-WB-43",
      item_name: "Ceramic White Board - 4 × 3 ft",
      hsn_code: "96100000",
      uqc: "NOS",
      is_shipping: false,
      quantity: 2,
      returned_qty: 0,
      unit_price_inr: 1180,
      discount_inr: 0,
      taxable_inr: 2000,
      gst_rate: 18,
      gst_inr: 360,
      line_total_inr: 2360,
      invoice_total_inr: 2360
    },
    {
      order_id: "o2",
      order_number: "PM-2612-1002",
      invoice_number: "PM/26-27/002",
      has_official_invoice: true,
      invoice_date: "2026-12-10",
      order_date: "2026-12-10",
      month: "2026-12",
      order_status: "dispatched",
      payment_status: "paid",
      payment_method: "razorpay",
      recipient_name: "=SUM(1+1) Buyer",
      email: "b@example.com",
      phone: "9876543211",
      buyer_gstin: "",
      place_of_supply_state: "New Delhi",
      billing_state: "Delhi",
      city: "Delhi",
      pincode: "110001",
      line_id: "l2",
      sku: "PM-CB-32",
      item_name: "Green Chalk Board - 3 × 2 ft",
      hsn_code: "96100000",
      uqc: "NOS",
      is_shipping: false,
      quantity: 1,
      returned_qty: 0,
      unit_price_inr: 1180,
      discount_inr: 0,
      taxable_inr: 1000,
      gst_rate: 18,
      gst_inr: 180,
      line_total_inr: 1180,
      invoice_total_inr: 1298
    },
    {
      order_id: "o2",
      order_number: "PM-2612-1002",
      invoice_number: "PM/26-27/002",
      has_official_invoice: true,
      invoice_date: "2026-12-10",
      order_date: "2026-12-10",
      month: "2026-12",
      order_status: "dispatched",
      payment_status: "paid",
      payment_method: "razorpay",
      recipient_name: "=SUM(1+1) Buyer",
      email: "b@example.com",
      phone: "9876543211",
      buyer_gstin: "",
      place_of_supply_state: "New Delhi",
      billing_state: "Delhi",
      city: "Delhi",
      pincode: "110001",
      line_id: "o2:shipping",
      sku: "SHIPPING",
      item_name: "Shipping & Handling Charges",
      hsn_code: "9965",
      uqc: "OTH",
      is_shipping: true,
      quantity: 1,
      returned_qty: 0,
      unit_price_inr: 100,
      discount_inr: 0,
      taxable_inr: 100,
      gst_rate: 18,
      gst_inr: 18,
      line_total_inr: 118,
      invoice_total_inr: 1298
    }
  ],
  credit_notes: [
    {
      order_id: "o3",
      order_number: "PM-2612-1003",
      invoice_number: "PM-2612-1003",
      note_date: "2026-12-12",
      original_date: "2026-12-11",
      order_status: "cancelled",
      payment_status: "partially_refunded",
      recipient_name: "Pune Buyer",
      buyer_gstin: "",
      place_of_supply_state: "Maharashtra",
      taxable_inr: 500,
      cgst_inr: 0,
      sgst_inr: 0,
      igst_inr: 90,
      gst_inr: 90,
      total_inr: 590,
      refunded_inr: 540,
      skus: "PM-WB-43"
    }
  ]
};

describe("GST Report Builder (CBIC State Codes, SKU/HSN, GSTR-1 CSV & Excel XML)", () => {
  it("resolves official CBIC 2-digit state codes from GSTIN prefix and state aliases", () => {
    expect(resolveGstPlaceOfSupply("Gujarat")).toEqual({ code: "24", name: "Gujarat", posLabel: "24-Gujarat" });
    expect(resolveGstPlaceOfSupply("New Delhi")).toEqual({ code: "07", name: "Delhi", posLabel: "07-Delhi" });
    expect(resolveGstPlaceOfSupply("Orissa")).toEqual({ code: "21", name: "Odisha", posLabel: "21-Odisha" });
    expect(resolveGstPlaceOfSupply("Other State", "27ABCDE1234F1Z5")).toEqual({
      code: "27",
      name: "Maharashtra",
      posLabel: "27-Maharashtra"
    });
    expect(isIntraStateSupply({ code: "24", name: "Gujarat" }, "Gujarat")).toBe(true);
    expect(isIntraStateSupply({ code: "07", name: "Delhi" }, "Gujarat")).toBe(false);
    expect(formatGstrDate("2026-12-05")).toBe("05-Dec-2026");
  });

  it("splits intra-state CGST+SGST vs inter-state IGST accurately and filters by State and SKU", () => {
    const lines = enrichGstLines(SAMPLE_PAYLOAD);
    expect(lines[0].tax_type).toBe("CGST+SGST");
    expect(lines[0].cgst_inr).toBe(180);
    expect(lines[0].sgst_inr).toBe(180);
    expect(lines[0].igst_inr).toBe(0);
    expect(lines[0].supply_type).toBe("B2B");

    expect(lines[1].tax_type).toBe("IGST");
    expect(lines[1].igst_inr).toBe(180);
    expect(lines[1].cgst_inr).toBe(0);
    expect(lines[1].place_of_supply).toBe("07-Delhi");

    const baseFilter = { state: "", sku: "", skuSearch: "", supplyType: "all" as const, taxType: "all" as const, gstRate: "", includeShipping: true };
    const onlyDelhi = filterGstLines(lines, { ...baseFilter, state: "07-Delhi" });
    expect(onlyDelhi).toHaveLength(2);
    expect(computeGstTotals(onlyDelhi).total_gst_inr).toBe(198);

    const onlySku = filterGstLines(lines, { ...baseFilter, sku: "PM-WB-43" });
    expect(onlySku).toHaveLength(1);
    expect(onlySku[0].order_number).toBe("PM-2612-1001");

    const onlyB2b = filterGstLines(lines, { ...baseFilter, supplyType: "B2B" });
    expect(onlyB2b).toHaveLength(1);
    expect(buildB2bGstr1(onlyB2b)[0]).toMatchObject({
      gstin: "24XYZAB5678C1Z2",
      invoice_date_gstr: "05-Dec-2026",
      place_of_supply: "24-Gujarat",
      taxable_value: 2000,
      rate: 18
    });

    const notes = enrichCreditNotes(SAMPLE_PAYLOAD);
    expect(filterCreditNotes(notes, { ...baseFilter, state: "27-Maharashtra" })).toHaveLength(1);
    expect(filterCreditNotes(notes, { ...baseFilter, sku: "PM-CB-32" })).toHaveLength(0);
  });

  it("generates UTF-8 BOM CSVs with neutralized formula text and valid 5-tab Excel XML", () => {
    const lines = enrichGstLines(SAMPLE_PAYLOAD);
    const notes = enrichCreditNotes(SAMPLE_PAYLOAD);
    const stateSummary = buildStateSummary(lines);
    const hsnSku = buildHsnSkuSummary(lines);
    const b2b = buildB2bGstr1(lines);

    const regCsv = salesRegisterCsv(lines);
    expect(regCsv.startsWith("\uFEFFInvoice Number,Invoice Date")).toBe(true);
    expect(regCsv).toContain("'=SUM(1+1) Buyer");
    expect(regCsv).toContain("24-Gujarat");
    expect(regCsv).toContain("07-Delhi");
    expect(regCsv).toContain("PM-WB-43");

    expect(stateSummaryCsv(stateSummary)).toContain("TOTAL");
    expect(hsnSkuSummaryCsv(hsnSku)).toContain("96100000");
    expect(b2bGstr1Csv(b2b)).toContain("GSTIN/UIN of Recipient");

    const xls = buildGstExcelWorkbook({
      seller: SAMPLE_PAYLOAD.seller,
      from: "2026-12-01",
      to: "2026-12-31",
      filterSummary: "None",
      lines,
      stateSummary,
      hsnSkuSummary: hsnSku,
      b2bRows: b2b,
      creditNotes: notes
    });
    expect(xls).toContain('<Worksheet ss:Name="Sales Register">');
    expect(xls).toContain('<Worksheet ss:Name="State Summary (B2CS)">');
    expect(xls).toContain('<Worksheet ss:Name="HSN-SKU Summary (T12)">');
    expect(xls).toContain('<Worksheet ss:Name="B2B GSTR-1 (T4A)">');
    expect(xls).toContain('<Worksheet ss:Name="Credit Notes &amp; Cancelled">');
    expect(xls).toContain('<Data ss:Type="String">=SUM(1+1) Buyer</Data>');
  });
});
