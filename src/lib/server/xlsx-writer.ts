import { deflateRawSync } from "node:zlib";

export type CellValue = string | number | null | undefined;

export interface CellStyleSpec {
  fillHex?: string;
  textHex?: string;
  bold?: boolean;
  italic?: boolean;
  fontSize?: number;
  numFmt?: "text" | "inr" | "int" | "decimal" | "percent";
  wrapText?: boolean;
  hAlign?: "left" | "center" | "right";
  vAlign?: "top" | "center" | "bottom";
  topBorder?: "none" | "thin" | "medium";
  topBorderHex?: string;
  bottomBorder?: "none" | "thin" | "medium";
  bottomBorderHex?: string;
  noBorders?: boolean;
}

export interface StyledCell {
  value: CellValue;
  style?: CellStyleSpec;
}

export interface WorksheetListValidation {
  sqref: string;
  options: string[];
}

export interface StyledWorksheet {
  name: string;
  freezeTopRow?: boolean;
  autoFilter?: boolean;
  columnWidths?: number[];
  defaultRowHeight?: number;
  headerRowHeight?: number;
  validations?: WorksheetListValidation[];
  rows: {
    height?: number;
    cells: StyledCell[];
  }[];
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeArgb(hex: string | undefined, fallback = "FF000000"): string {
  if (!hex) return fallback;
  const clean = hex.replace(/^#/, "").trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean)) return `FF${clean}`;
  if (/^[0-9A-F]{8}$/.test(clean)) return clean;
  return fallback;
}

export function columnIndexToLetters(zeroBasedIdx: number): string {
  let n = zeroBasedIdx + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || "A";
}

/** WCAG-style relative luminance in [0, 1] for picking readable dark/white text on swatch fills. */
export function hexLuminance(hex: string): number {
  const clean = hex.replace(/^#/, "").trim();
  const six = clean.length === 8 ? clean.slice(2) : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(six)) return 0.9;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(parseInt(six.slice(0, 2), 16));
  const g = toLinear(parseInt(six.slice(2, 4), 16));
  const b = toLinear(parseInt(six.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function readableTextHexForBg(bgHex: string): string {
  return hexLuminance(bgHex) < 0.36 ? "#FFFFFF" : "#0F172A";
}

interface FontDef {
  key: string;
  size: number;
  bold: boolean;
  italic: boolean;
  argb: string;
}

interface FillDef {
  key: string;
  argb: string | null;
}

interface BorderDef {
  key: string;
  noBorders: boolean;
  topStyle: "thin" | "medium";
  topArgb: string;
  bottomStyle: "thin" | "medium";
  bottomArgb: string;
}

interface XfDef {
  key: string;
  fontId: number;
  fillId: number;
  borderId: number;
  numFmtId: number;
  wrapText: boolean;
  hAlign: "left" | "center" | "right";
  vAlign: "top" | "center" | "bottom";
}

const NUM_FMT_MAP: Record<NonNullable<CellStyleSpec["numFmt"]>, number> = {
  text: 0,
  int: 1,
  inr: 164,
  percent: 165,
  decimal: 166
};

class StyleRegistry {
  fonts: FontDef[] = [];
  private fontIdx = new Map<string, number>();

  fills: FillDef[] = [];
  private fillIdx = new Map<string, number>();

  borders: BorderDef[] = [];
  private borderIdx = new Map<string, number>();

  xfs: XfDef[] = [];
  private xfIdx = new Map<string, number>();

  constructor() {
    // OOXML requires fills 0 = none, 1 = gray125
    this.fills.push({ key: "__none__", argb: null });
    this.fillIdx.set("__none__", 0);
    this.fills.push({ key: "__gray125__", argb: "GRAY125" });
    this.fillIdx.set("__gray125__", 1);

    this.getFontId({ bold: false, italic: false, size: 10, argb: "FF0F172A" });
    this.getBorderId({ noBorders: false, topStyle: "thin", topArgb: "FFE2E8F0", bottomStyle: "thin", bottomArgb: "FFE2E8F0" });
    this.register({});
  }

  private getFontId(spec: { bold: boolean; italic: boolean; size: number; argb: string }): number {
    const key = `${spec.size}|${spec.bold ? 1 : 0}|${spec.italic ? 1 : 0}|${spec.argb}`;
    const existing = this.fontIdx.get(key);
    if (existing !== undefined) return existing;
    const id = this.fonts.length;
    this.fonts.push({ key, ...spec });
    this.fontIdx.set(key, id);
    return id;
  }

  private getFillId(argb: string | null): number {
    if (!argb) return 0;
    const existing = this.fillIdx.get(argb);
    if (existing !== undefined) return existing;
    const id = this.fills.length;
    this.fills.push({ key: argb, argb });
    this.fillIdx.set(argb, id);
    return id;
  }

  private getBorderId(spec: {
    noBorders: boolean;
    topStyle: "thin" | "medium";
    topArgb: string;
    bottomStyle: "thin" | "medium";
    bottomArgb: string;
  }): number {
    const key = spec.noBorders
      ? "none"
      : `${spec.topStyle}:${spec.topArgb}|${spec.bottomStyle}:${spec.bottomArgb}`;
    const existing = this.borderIdx.get(key);
    if (existing !== undefined) return existing;
    const id = this.borders.length;
    this.borders.push({ key, ...spec });
    this.borderIdx.set(key, id);
    return id;
  }

  register(style?: CellStyleSpec): number {
    const s = style ?? {};
    const fontId = this.getFontId({
      size: s.fontSize ?? 10,
      bold: Boolean(s.bold),
      italic: Boolean(s.italic),
      argb: normalizeArgb(s.textHex, "FF0F172A")
    });
    const fillArgb = s.fillHex ? normalizeArgb(s.fillHex) : null;
    const fillId = this.getFillId(fillArgb);
    const borderId = this.getBorderId({
      noBorders: Boolean(s.noBorders),
      topStyle: s.topBorder === "medium" ? "medium" : "thin",
      topArgb: normalizeArgb(s.topBorderHex, s.topBorder === "medium" ? "FF475569" : "FFE2E8F0"),
      bottomStyle: s.bottomBorder === "medium" ? "medium" : "thin",
      bottomArgb: normalizeArgb(s.bottomBorderHex, s.bottomBorder === "medium" ? "FF475569" : "FFE2E8F0")
    });
    const numFmtId = NUM_FMT_MAP[s.numFmt ?? "text"] ?? 0;
    const wrapText = s.wrapText ?? true;
    const hAlign = s.hAlign ?? "left";
    const vAlign = s.vAlign ?? "center";

    const key = `${fontId}|${fillId}|${borderId}|${numFmtId}|${wrapText ? 1 : 0}|${hAlign}|${vAlign}`;
    const existing = this.xfIdx.get(key);
    if (existing !== undefined) return existing;
    const id = this.xfs.length;
    this.xfs.push({ key, fontId, fillId, borderId, numFmtId, wrapText, hAlign, vAlign });
    this.xfIdx.set(key, id);
    return id;
  }

  toXml(): string {
    const numFmtsXml = `<numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;₹&quot;#,##0"/><numFmt numFmtId="165" formatCode="0.##&quot;%&quot;"/><numFmt numFmtId="166" formatCode="0.##"/></numFmts>`;
    const fontsXml = `<fonts count="${this.fonts.length}">${this.fonts
      .map(
        (f) =>
          `<font>${f.bold ? "<b/>" : ""}${f.italic ? "<i/>" : ""}<sz val="${f.size}"/><color rgb="${f.argb}"/><name val="Calibri"/><family val="2"/></font>`
      )
      .join("")}</fonts>`;

    const fillsXml = `<fills count="${this.fills.length}">${this.fills
      .map((fl) => {
        if (fl.argb === null) return `<fill><patternFill patternType="none"/></fill>`;
        if (fl.argb === "GRAY125") return `<fill><patternFill patternType="gray125"/></fill>`;
        return `<fill><patternFill patternType="solid"><fgColor rgb="${fl.argb}"/><bgColor indexed="64"/></patternFill></fill>`;
      })
      .join("")}</fills>`;

    const bordersXml = `<borders count="${this.borders.length}">${this.borders
      .map((b) =>
        b.noBorders
          ? `<border><left/><right/><top/><bottom/><diagonal/></border>`
          : `<border><left style="thin"><color rgb="FFE2E8F0"/></left><right style="thin"><color rgb="FFE2E8F0"/></right><top style="${b.topStyle}"><color rgb="${b.topArgb}"/></top><bottom style="${b.bottomStyle}"><color rgb="${b.bottomArgb}"/></bottom><diagonal/></border>`
      )
      .join("")}</borders>`;

    const xfsXml = `<cellXfs count="${this.xfs.length}">${this.xfs
      .map((xf) => {
        const applyNum = xf.numFmtId !== 0 ? ' applyNumberFormat="1"' : "";
        return `<xf numFmtId="${xf.numFmtId}" fontId="${xf.fontId}" fillId="${xf.fillId}" borderId="${xf.borderId}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${applyNum}><alignment horizontal="${xf.hAlign}" vertical="${xf.vAlign}" wrapText="${xf.wrapText ? 1 : 0}"/></xf>`;
      })
      .join("")}</cellXfs>`;

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmtsXml}${fontsXml}${fillsXml}${bordersXml}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${xfsXml}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBuffer(entries: { name: string; content: string }[]): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawBuf = Buffer.from(entry.content, "utf8");
    const compBuf = deflateRawSync(rawBuf);
    const sum = crc32(rawBuf);

    // Local File Header (30 bytes + name)
    const lfh = Buffer.allocUnsafe(30 + nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(8, 8); // deflate
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0, 12);
    lfh.writeUInt32LE(sum, 14);
    lfh.writeUInt32LE(compBuf.length, 18);
    lfh.writeUInt32LE(rawBuf.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    nameBuf.copy(lfh, 30);

    // Central Directory Header (46 bytes + name)
    const cd = Buffer.allocUnsafe(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(sum, 16);
    cd.writeUInt32LE(compBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    localParts.push(lfh, compBuf);
    cdParts.push(cd);
    offset += lfh.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.allocUnsafe(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function buildWorksheetXml(sheet: StyledWorksheet, styles: StyleRegistry): { xml: string; filterRange: string | null } {
  const maxCols = Math.max(1, ...sheet.rows.map((r) => r.cells.length));
  const widths = new Array<number>(maxCols).fill(14);
  for (let c = 0; c < maxCols; c++) {
    if (sheet.columnWidths?.[c]) {
      widths[c] = sheet.columnWidths[c];
      continue;
    }
    let widest = 10;
    for (let r = 0; r < sheet.rows.length; r++) {
      const raw = sheet.rows[r]?.cells[c]?.value;
      if (raw === null || raw === undefined) continue;
      const str = String(raw);
      const len = str.length + (r === 0 ? 4 : 2);
      if (len > widest) widest = len;
    }
    widths[c] = Math.min(44, Math.max(10, widest));
  }

  const colsXml = `<cols>${widths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w.toFixed(1)}" customWidth="1"/>`)
    .join("")}</cols>`;

  const sheetViewsXml = sheet.freezeTopRow
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  const rowsXml = sheet.rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const ht = row.height ?? (rIdx === 0 ? sheet.headerRowHeight ?? 28 : sheet.defaultRowHeight ?? 21);
      const cellsXml = row.cells
        .map((cell, cIdx) => {
          const ref = `${columnIndexToLetters(cIdx)}${rowNum}`;
          const xfId = styles.register(cell.style);
          const v = cell.value;
          if (typeof v === "number" && Number.isFinite(v)) {
            return `<c r="${ref}" s="${xfId}" t="n"><v>${v}</v></c>`;
          }
          const txt = v === null || v === undefined ? "" : String(v);
          if (!txt) {
            return `<c r="${ref}" s="${xfId}"></c>`;
          }
          const preserve = /^\s|\s$|\n/.test(txt) ? ' xml:space="preserve"' : "";
          return `<c r="${ref}" s="${xfId}" t="inlineStr"><is><t${preserve}>${xmlEscape(txt)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowNum}" ht="${ht}" customHeight="1">${cellsXml}</row>`;
    })
    .join("");

  const lastCol = columnIndexToLetters(maxCols - 1);
  const totalRows = Math.max(1, sheet.rows.length);
  const filterRange = sheet.autoFilter && totalRows >= 1 ? `A1:${lastCol}${totalRows}` : null;
  const autoFilterXml = filterRange ? `<autoFilter ref="${filterRange}"/>` : "";
  const validList = (sheet.validations ?? []).filter((v) => v.sqref.trim() && v.options.length > 0);
  const dataValidationsXml =
    validList.length > 0
      ? `<dataValidations count="${validList.length}">${validList
          .map((v) => {
            const listStr = v.options.join(",").replace(/"/g, "");
            return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="0" sqref="${xmlEscape(v.sqref)}"><formula1>${xmlEscape(`"${listStr}"`)}</formula1></dataValidation>`;
          })
          .join("")}</dataValidations>`
      : "";

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${sheetViewsXml}<sheetFormatPr defaultRowHeight="20"/>${colsXml}<sheetData>${rowsXml}</sheetData>${autoFilterXml}${dataValidationsXml}</worksheet>`;

  return { xml, filterRange };
}

function escapeSheetRefName(name: string): string {
  const safe = name.replace(/'/g, "''");
  return /[^A-Za-z0-9_]/.test(name) ? `'${safe}'` : safe;
}

/**
 * Generates a valid, styled OOXML `.xlsx` binary buffer with colors, borders, column widths,
 * frozen header row, and Excel AutoFilter dropdowns using zero external dependencies.
 */
export function buildXlsxBuffer(sheets: StyledWorksheet[]): Buffer {
  if (sheets.length === 0) {
    throw new Error("At least one worksheet is required.");
  }

  const styles = new StyleRegistry();
  const renderedSheets = sheets.map((s, idx) => ({
    name: s.name.slice(0, 31),
    fileName: `worksheets/sheet${idx + 1}.xml`,
    ...buildWorksheetXml(s, styles)
  }));

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${renderedSheets
    .map(
      (s) =>
        `<Override PartName="/xl/${s.fileName}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("")}</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${renderedSheets
    .map(
      (s, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${s.fileName}"/>`
    )
    .join("")}<Relationship Id="rId${renderedSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const filterDefinedNames = renderedSheets
    .map((s, idx) => {
      if (!s.filterRange) return "";
      const [startRef, endRef] = s.filterRange.split(":");
      const [startCol, startRow] = startRef.match(/^([A-Z]+)(\d+)$/)?.slice(1) ?? ["A", "1"];
      const [endCol, endRow] = endRef.match(/^([A-Z]+)(\d+)$/)?.slice(1) ?? [startCol, startRow];
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${idx}" hidden="1">${escapeSheetRefName(s.name)}!$${startCol}$${startRow}:$${endCol}$${endRow}</definedName>`;
    })
    .filter(Boolean)
    .join("");

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${renderedSheets
    .map((s, idx) => `<sheet name="${xmlEscape(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`)
    .join("")}</sheets>${filterDefinedNames ? `<definedNames>${filterDefinedNames}</definedNames>` : ""}</workbook>`;

  const entries: { name: string; content: string }[] = [
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: rootRels },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: wbRels },
    { name: "xl/styles.xml", content: styles.toXml() },
    ...renderedSheets.map((s) => ({ name: `xl/${s.fileName}`, content: s.xml }))
  ];

  return createZipBuffer(entries);
}
