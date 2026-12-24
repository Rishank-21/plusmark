import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  buildBlankCatalogTemplateBuffer,
  buildCatalogWorkbookBuffer,
  buildSortedCatalogExportRows,
  type CatalogExcelDataset
} from "../src/lib/server/catalog-excel";
import { planCatalogImport } from "../src/lib/server/catalog-import-planner";
import { parseSpreadsheetBuffer } from "../src/lib/server/spreadsheet-parser";

function extractXmlFromZip(buf: Buffer, entryName: string): string {
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("Missing ZIP EOCD");
  const total = buf.readUInt16LE(eocdOffset + 10);
  let cursor = buf.readUInt32LE(eocdOffset + 16);
  for (let i = 0; i < total; i++) {
    const method = buf.readUInt16LE(cursor + 10);
    const compSize = buf.readUInt32LE(cursor + 20);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.toString("utf8", cursor + 46, cursor + 46 + nameLen);
    cursor += 46 + nameLen + extraLen + commentLen;
    if (name !== entryName) continue;
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(start, start + compSize);
    return method === 0 ? data.toString("utf8") : inflateRawSync(data).toString("utf8");
  }
  throw new Error(`Entry ${entryName} not found in ZIP`);
}

function makeFixtureDataset(): CatalogExcelDataset {
  return {
    series: [
      { id: "metallic-premium", name: "Metallic Premium", rank: 1 },
      { id: "eco-premium", name: "Eco Premium", rank: 2 }
    ],
    categories: [
      { id: "white-boards", name: "White Boards", parent_id: null, sort_order: 1 },
      { id: "chalk-boards", name: "Chalk Boards", parent_id: null, sort_order: 2 },
      { id: "notice-boards", name: "Notice Boards", parent_id: null, sort_order: 3 }
    ],
    products: [
      {
        id: "p-eco-nb",
        slug: "eco-premium-notice-board",
        name: "Eco Premium Notice Board",
        category_id: "notice-boards",
        series_id: "eco-premium",
        board_type: "n/a",
        surface_kind: "pin-up",
        magnetic: false,
        double_sided: false,
        surface: "Super Fine Velvet Pin-Up Cloth",
        frame: "Ribbed aluminium frame",
        corners: "ABS Dual-Tone corners",
        hsn_code: "96100000",
        gst_rate: 12,
        blurb: "Pin-up notice board",
        specs: [
          { label: "Surface", value: "Velvet pin-up cloth" },
          { label: "Mounting", value: "Quick wall mount" }
        ],
        tags: ["notice board", "velvet"],
        price_mode: "fixed",
        minimum_order_quantity: 1,
        bulk_suggestion_quantity: 10,
        published: true,
        featured: false,
        enquiry_only: false,
        sort_order: 1
      },
      {
        id: "p-met-wb",
        slug: "metallic-premium-white-board",
        name: "Metallic Premium Non-Magnetic White Board",
        category_id: "white-boards",
        series_id: "metallic-premium",
        board_type: "non-magnetic",
        surface_kind: "marker",
        magnetic: false,
        double_sided: false,
        surface: "High gloss melamine surface",
        frame: "Heavy-duty metallic frame",
        corners: "Dual-tone ABS corners",
        hsn_code: "96100000",
        gst_rate: 12,
        blurb: "Heavy-duty whiteboard",
        specs: [{ label: "Type", value: "Non-Magnetic White Board" }],
        tags: ["whiteboard", "metallic"],
        price_mode: "fixed",
        minimum_order_quantity: 1,
        bulk_suggestion_quantity: 10,
        published: true,
        featured: true,
        enquiry_only: false,
        sort_order: 1
      },
      {
        id: "p-met-cb",
        slug: "metallic-premium-chalk-board",
        name: "Metallic Premium Chalk Board",
        category_id: "chalk-boards",
        series_id: "metallic-premium",
        board_type: "non-magnetic",
        surface_kind: "chalk",
        magnetic: false,
        double_sided: false,
        surface: "Matte green chalk surface",
        frame: "Heavy-duty metallic frame",
        corners: "Dual-tone ABS corners",
        hsn_code: "96100000",
        gst_rate: 12,
        blurb: "Green chalk board",
        specs: [{ label: "Surface", value: "Matte green; glare-free finish" }],
        tags: ["chalkboard"],
        price_mode: "fixed",
        minimum_order_quantity: 1,
        bulk_suggestion_quantity: 10,
        published: true,
        featured: false,
        enquiry_only: false,
        sort_order: 2
      }
    ],
    options: [
      {
        product_id: "p-eco-nb",
        name: "Colour",
        kind: "color",
        product_option_values: [
          { value: "Maroon", swatch_hex: "#6D1B2B", sort_order: 2 },
          { value: "Blue", swatch_hex: "#1D55C0", sort_order: 0 },
          { value: "Green", swatch_hex: "#1A7A42", sort_order: 1 }
        ]
      }
    ],
    variants: [
      {
        id: "v-nb-23",
        product_id: "p-eco-nb",
        sku: "PM-EP-NOT-2X3",
        title: "2 x 3 ft",
        options: { Size: "2 x 3 ft" },
        price_mode: "fixed",
        price_inr: 1299,
        compare_at_inr: 1599,
        stock: 15,
        weight_g: 3200,
        pack_qty: 1,
        available: true,
        sort_order: 1
      },
      {
        id: "v-wb-34",
        product_id: "p-met-wb",
        sku: "PM-MP-WHI-3X4",
        title: "3 x 4 ft",
        options: { Size: "3 x 4 ft" },
        price_mode: "fixed",
        price_inr: 2499,
        compare_at_inr: 2999,
        stock: 8,
        weight_g: 5400,
        length_cm: 127,
        breadth_cm: 96,
        height_cm: 6,
        pack_qty: 1,
        available: true,
        sort_order: 2
      },
      {
        id: "v-wb-12",
        product_id: "p-met-wb",
        sku: "PM-MP-WHI-1X2",
        title: "1 x 2 ft",
        options: { Size: "1 x 2 ft" },
        price_mode: "fixed",
        price_inr: 899,
        compare_at_inr: 1099,
        stock: 20,
        weight_g: 1600,
        length_cm: 66,
        breadth_cm: 36,
        height_cm: 6,
        pack_qty: 1,
        available: true,
        sort_order: 1
      },
      {
        id: "v-cb-23",
        product_id: "p-met-cb",
        sku: "PM-MP-CHK-2X3",
        title: "2 x 3 ft",
        options: { Size: "2 x 3 ft" },
        price_mode: "fixed",
        price_inr: 1199,
        compare_at_inr: 1499,
        stock: 12,
        weight_g: 3000,
        pack_qty: 1,
        available: true,
        sort_order: 1
      }
    ]
  };
}

describe("Catalog Excel Export & Round-Trip Import", () => {
  it("groups by Series -> Category -> Size and expands Pinboard colours in exact swatch colours", () => {
    const dataset = makeFixtureDataset();
    const { rows } = buildSortedCatalogExportRows(dataset);

    // Metallic Premium (rank 1) comes first: White Boards (1x2 then 3x4), then Chalk Boards (2x3)
    // Eco Premium (rank 2) Notice Board comes next, expanded in canonical Blue -> Green -> Maroon order
    expect(rows.map((r) => `${r.seriesName}|${r.categoryName}|${r.size}|${r.colour}`)).toEqual([
      "Metallic Premium|White Boards|1 x 2 ft|",
      "Metallic Premium|White Boards|3 x 4 ft|",
      "Metallic Premium|Chalk Boards|2 x 3 ft|",
      "Eco Premium|Notice Boards|2 x 3 ft|Blue",
      "Eco Premium|Notice Boards|2 x 3 ft|Green",
      "Eco Premium|Notice Boards|2 x 3 ft|Maroon"
    ]);

    expect(rows[3].colourHex).toBe("#2563EB");
    expect(rows[4].colourHex).toBe("#16A34A");
    expect(rows[5].colourHex).toBe("#881337");
  });

  it("produces valid OOXML XLSX with AutoFilter, frozen header, Series/Pinboard colors and zero false diffs on re-import", () => {
    const dataset = makeFixtureDataset();
    const xlsxBuf = buildCatalogWorkbookBuffer(dataset);

    // Check XML styling + AutoFilter + Frozen Top Row
    const sheet1Xml = extractXmlFromZip(xlsxBuf, "xl/worksheets/sheet1.xml");
    const stylesXml = extractXmlFromZip(xlsxBuf, "xl/styles.xml");
    const wbXml = extractXmlFromZip(xlsxBuf, "xl/workbook.xml");

    expect(sheet1Xml).toContain('<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>');
    // 1 header + 6 data rows + 2 blank separator rows (White->Chalk, Metallic->Eco) = 9 rows
    expect(sheet1Xml).toMatch(/<autoFilter ref="A1:[A-Z]+9"\/>/);
    expect(sheet1Xml).toContain('<row r="4" ht="11"');
    expect(sheet1Xml).toContain('<row r="6" ht="15"');
    expect(sheet1Xml).toContain("<dataValidations");
    expect(sheet1Xml).toContain("&quot;g,kg&quot;");
    expect(sheet1Xml).toContain("&quot;cm,mm,in,ft&quot;");
    expect(sheet1Xml).toContain("&quot;ft,cm,mm,in&quot;");
    expect(wbXml).toContain("_xlnm._FilterDatabase");
    expect(wbXml).toContain("officeDocument/2006/relationships");
    expect(stylesXml).toContain('rgb="FF2563EB"'); // Notice Board Blue
    expect(stylesXml).toContain('rgb="FF16A34A"'); // Notice Board Green
    expect(stylesXml).toContain('rgb="FF881337"'); // Notice Board Maroon
    expect(stylesXml).toContain('rgb="FFD6E4F5"'); // Metallic Premium Series color
    expect(stylesXml).toContain('rgb="FFD7EFE2"'); // Eco Premium Series color

    // Lossless parse back through zero-dep spreadsheet parser
    const parsedTables = parseSpreadsheetBuffer(xlsxBuf, "plusmark-catalog.xlsx");
    expect(parsedTables.length).toBe(2);
    expect(parsedTables[0].sheetName).toBe("Catalog");
    expect(parsedTables[0].rows.length).toBe(6);

    // Straight export -> re-import should detect ZERO spurious changes
    const plan = planCatalogImport(parsedTables, dataset);
    expect(plan.format).toBe("full-catalog");
    expect(plan.productUpdates).toEqual([]);
    expect(plan.variantUpdates).toEqual([]);
    expect(plan.newVariants).toEqual([]);
    expect(plan.newProducts).toEqual([]);
    expect(plan.unchangedCount).toBe(4);
    expect(plan.warnings).toEqual([]);
  });

  it("detects edited Series, Category, Feature columns, Colour additions, Variant Prices, and new SKUs", () => {
    const dataset = makeFixtureDataset();
    const xlsxBuf = buildCatalogWorkbookBuffer(dataset);
    const tables = parseSpreadsheetBuffer(xlsxBuf, "catalog.xlsx");
    const rows = tables[0].rows;

    // Edit Eco Premium Notice Board: update Blue row price + add Red colour + edit Feature 1
    const blueNoticeRow = rows.find((r) => r["Product Slug"] === "eco-premium-notice-board" && r["Colour"] === "Blue")!;
    blueNoticeRow["Price with GST (INR)"] = "1449";
    blueNoticeRow["Stock"] = "22";
    blueNoticeRow["Available Colours"] = "Blue, Green, Maroon, Red";
    blueNoticeRow["Feature 1"] = "Surface: Super fine luxury velvet";

    // Update weight in kg & box dimensions in inches via unit columns
    blueNoticeRow["Weight"] = "4.2";
    blueNoticeRow["Weight Unit"] = "kg";
    blueNoticeRow["Box L"] = "38";
    blueNoticeRow["Box B"] = "26";
    blueNoticeRow["Box H"] = "2.5";
    blueNoticeRow["Box Unit"] = "in";

    // Reclassify Metallic Chalk Board into Deluxe Standard? No, test known Series -> Eco Premium
    const chalkRow = rows.find((r) => r["Product Slug"] === "metallic-premium-chalk-board")!;
    chalkRow["Series"] = "Eco Premium";
    chalkRow["Published"] = "No";

    // Add a brand new size row to existing product (using legacy Weight header style too) & a brand new product with explicit Size/Weight/Box units
    rows.push({
      ...rows[0],
      Series: "Metallic Premium",
      Category: "White Boards",
      Size: "4 x 6",
      "Size Unit": "ft",
      "Product Name": "Metallic Premium Non-Magnetic White Board",
      SKU: "PM-MP-WHI-4X6",
      "Product Slug": "metallic-premium-white-board",
      "Price with GST (INR)": "3899",
      "MRP (INR)": "4499",
      Stock: "5",
      Weight: "9.2",
      "Weight Unit": "kg",
      "Box L": "188",
      "Box B": "127",
      "Box H": "8",
      "Box Unit": "cm"
    });

    rows.push({
      ...rows[0],
      Series: "Eco Premium",
      Category: "White Boards",
      Size: "60 x 90",
      "Size Unit": "cm",
      "Product Name": "Eco Premium Designer White Board",
      "Product Slug": "eco-premium-designer-white-board",
      SKU: "PM-EPD-2X3",
      "Board Type": "non-magnetic",
      "Surface Kind": "marker",
      Magnetic: "No",
      "Double Sided": "No",
      "Price with GST (INR)": "1399",
      "MRP (INR)": "1699",
      Stock: "10",
      Weight: "3100",
      "Weight Unit": "g",
      "Box L": "950",
      "Box B": "650",
      "Box H": "60",
      "Box Unit": "mm",
      "Feature 1": "Style: Ultra-slim frame"
    });

    const plan = planCatalogImport(tables, dataset);

    const nbUpdate = plan.variantUpdates.find((v) => v.sku === "PM-EP-NOT-2X3");
    expect(nbUpdate).toBeDefined();
    expect(nbUpdate?.newPriceInr).toBe(1449);
    expect(nbUpdate?.newStock).toBe(22);
    expect(nbUpdate?.newWeightG).toBe(4200);
    expect(nbUpdate?.newLengthCm).toBe(96.52);
    expect(nbUpdate?.newBreadthCm).toBe(66.04);
    expect(nbUpdate?.newHeightCm).toBe(6.35);

    const nbProdPatch = plan.productUpdates.find((p) => p.productSlug === "eco-premium-notice-board");
    expect(nbProdPatch?.changedFields).toEqual(expect.arrayContaining(["features", "colours"]));
    expect(nbProdPatch?.coloursUpdate?.map((c) => c.value)).toEqual(["Blue", "Green", "Maroon", "Red"]);

    const cbPatch = plan.productUpdates.find((p) => p.productSlug === "metallic-premium-chalk-board");
    expect(cbPatch?.patch.series_id).toBe("eco-premium");
    expect(cbPatch?.patch.published).toBe(false);

    expect(plan.newVariants.length).toBe(1);
    expect(plan.newVariants[0].sku).toBe("PM-MP-WHI-4X6");
    expect(plan.newVariants[0].size).toBe("4 x 6 ft");
    expect(plan.newVariants[0].weightG).toBe(9200);
    expect(plan.newVariants[0].lengthCm).toBe(188);

    expect(plan.newProducts.length).toBe(1);
    expect(plan.newProducts[0].slug).toBe("eco-premium-designer-white-board");
    expect(plan.newProducts[0].variants[0].size).toBe("60 x 90 cm");
    expect(plan.newProducts[0].variants[0].weightG).toBe(3100);
    expect(plan.newProducts[0].variants[0].lengthCm).toBe(95);
    expect(plan.newProducts[0].variants[0].breadthCm).toBe(65);
    expect(plan.newProducts[0].variants[0].heightCm).toBe(6);
    expect(plan.newProducts[0].specs).toEqual([{ label: "Style", value: "Ultra-slim frame" }]);
  });

  it("supports Amazon/Flipkart prices, clearing nullable fields, SKU/Size renames, Available toggle, 0-variant products, warnings, and blank template", () => {
    const dataset = makeFixtureDataset();
    // Add a 0-variant product (like plusmark-demo-project-notice-board)
    dataset.products.push({
      id: "p-empty",
      slug: "empty-demo-board",
      name: "Empty Demo Board",
      category_id: "notice-boards",
      series_id: null,
      board_type: "n/a",
      surface_kind: "pin-up",
      magnetic: false,
      double_sided: false,
      surface: null,
      frame: null,
      corners: null,
      hsn_code: null,
      gst_rate: 18,
      blurb: null,
      specs: [],
      tags: [],
      price_mode: "on_request",
      minimum_order_quantity: 1,
      bulk_suggestion_quantity: 10,
      published: false,
      featured: false,
      enquiry_only: false,
      sort_order: 99,
      amazon_price_inr: 1500,
      flipkart_price_inr: 1550
    });

    const buf = buildCatalogWorkbookBuffer(dataset);
    const cleanTables = parseSpreadsheetBuffer(buf, "clean.xlsx");
    const cleanPlan = planCatalogImport(cleanTables, dataset);
    expect(cleanPlan.productUpdates).toEqual([]);
    expect(cleanPlan.variantUpdates).toEqual([]);
    expect(cleanPlan.newVariants).toEqual([]);
    expect(cleanPlan.newProducts).toEqual([]);
    expect(cleanPlan.warnings).toEqual([]);

    // Edit Amazon/Flipkart prices, SKU rename (by matching Size), Size rename (by matching SKU), Available=No, clear MRP/Price/Weight/Box
    const editedTables = parseSpreadsheetBuffer(buf, "edited.xlsx");
    const wb12 = editedTables[0].rows.find((r) => r["Product Slug"] === "metallic-premium-white-board" && r["SKU"] === "PM-MP-WHI-1X2")!;
    wb12["SKU"] = "PM-MP-WHI-1X2-NEW";
    wb12["Amazon Price (INR)"] = "1199";
    wb12["Flipkart Price (INR)"] = "1249";
    wb12["Available"] = "No";

    const wb34 = editedTables[0].rows.find((r) => r["Product Slug"] === "metallic-premium-white-board" && r["SKU"] === "PM-MP-WHI-3X4")!;
    wb34["Size"] = "3.5 x 4.5";
    wb34["Size Unit"] = "ft";
    wb34["Price with GST (INR)"] = "";
    wb34["MRP (INR)"] = "";
    wb34["Weight"] = "";
    wb34["Box L"] = "";

    const cb = editedTables[0].rows.find((r) => r["Product Slug"] === "metallic-premium-chalk-board")!;
    cb["Board Type"] = "bogus-type";
    cb["MRP (INR)"] = "500"; // lower than price 1199 -> warning

    const plan = planCatalogImport(editedTables, dataset);
    const wbProd = plan.productUpdates.find((p) => p.productSlug === "metallic-premium-white-board");
    expect(wbProd?.patch.amazon_price_inr).toBe(1199);
    expect(wbProd?.patch.flipkart_price_inr).toBe(1249);

    const v12 = plan.variantUpdates.find((v) => v.oldSku === "PM-MP-WHI-1X2");
    expect(v12?.sku).toBe("PM-MP-WHI-1X2-NEW");
    expect(v12?.newAvailable).toBe(false);

    const v34 = plan.variantUpdates.find((v) => v.oldSku === "PM-MP-WHI-3X4");
    expect(v34?.newSize).toBe("3.5 x 4.5 ft");
    expect(v34?.newPriceInr).toBeNull();
    expect(v34?.newPriceMode).toBe("on_request");
    expect(v34?.newMrpInr).toBeNull();
    expect(v34?.newWeightG).toBeNull();
    expect(v34?.newLengthCm).toBeNull();

    expect(plan.newVariants).toEqual([]);
    expect(plan.warnings.some((w) => /Board Type/i.test(w.reason))).toBe(true);
    expect(plan.warnings.some((w) => /MRP.*lower/i.test(w.reason))).toBe(true);

    // Blank template has valid headers, guide sheet, dropdowns, and zero data rows
    const tplBuf = buildBlankCatalogTemplateBuffer(dataset.series, dataset.categories);
    const sheet1Xml = extractXmlFromZip(tplBuf, "xl/worksheets/sheet1.xml");
    expect(sheet1Xml).toContain("Available");
    expect(sheet1Xml).toContain("Amazon Price (INR)");
    expect(sheet1Xml).toContain("Metallic Premium,Eco Premium");
    expect(sheet1Xml).toContain("White Boards,Chalk Boards,Notice Boards");
  });
});
