import { inflateRawSync } from "node:zlib";

export interface ParsedSheetTable {
  sheetName: string;
  headers: string[];
  rows: Record<string, string>[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function stripTags(xml: string): string {
  return decodeXmlEntities(xml.replace(/<[^>]+>/g, ""));
}

function buildUniqueHeaders(cells: string[]): string[] {
  const counts = new Map<string, number>();
  return cells.map((raw, idx) => {
    const base = raw.trim() || `Column_${idx + 1}`;
    const key = base.toLowerCase();
    const seen = counts.get(key) ?? 0;
    counts.set(key, seen + 1);
    return seen === 0 ? base : `${base} (${seen + 1})`;
  });
}

function findHeaderRowIndex(matrix: string[][]): number {
  const hint = /(sku|price|mrp|series|category|product\s*name|frame|board|size|weight|image\s*name)/i;
  for (let i = 0; i < Math.min(matrix.length - 1, 6); i++) {
    const row = matrix[i];
    if (row.filter(Boolean).length >= 2 && row.some((c) => hint.test(c))) return i;
  }
  return matrix.findIndex((r) => r.filter(Boolean).length >= 2);
}
/**
 * Minimal RFC-4180 CSV/TSV parser supporting quoted newlines, escaped quotes, and auto delimiter detection.
 */
export function parseDelimitedText(text: string, sheetName = "Sheet1"): ParsedSheetTable {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter =
    firstLine.includes("\t") && !firstLine.includes(",")
      ? "\t"
      : firstLine.split(";").length > firstLine.split(",").length + 1
        ? ";"
        : ",";

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) matrix.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) matrix.push(row);

  return matrixToTable(matrix, sheetName) ?? { sheetName, headers: matrix[0] ?? [], rows: [] };
}

/** Extracts uncompressed ZIP entries via Central Directory so Excel files with data descriptors decode cleanly. */
function extractZipEntries(buf: Buffer): Map<string, string> {
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid Excel (.xlsx/.xlsm) archive: ZIP directory not found.");
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = new Map<string, string>();
  let cursor = cdOffset;

  for (let n = 0; n < totalEntries && cursor + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = buf.readUInt16LE(cursor + 10);
    const compSize = buf.readUInt32LE(cursor + 20);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.toString("utf8", cursor + 46, cursor + 46 + nameLen);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
    if (localHeaderOffset + 30 > buf.length) continue;
    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(name, compressed.toString("utf8"));
    } else if (method === 8) {
      entries.set(name, inflateRawSync(compressed).toString("utf8"));
    }
  }
  return entries;
}

function columnLettersToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, "").toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

function parseSharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  const out: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml)) !== null) {
    const inner = m[1];
    // Exclude phonetic <rPh> blocks so shared strings contain only visible cell text
    const visible = inner.replace(/<rPh\b[^>]*>[\s\S]*?<\/rPh>/g, "");
    const parts: string[] = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(visible)) !== null) {
      parts.push(decodeXmlEntities(tm[1]));
    }
    out.push(parts.length > 0 ? parts.join("") : stripTags(visible));
  }
  return out;
}

function parseWorksheetMatrix(xml: string, shared: string[]): string[][] {
  const matrix: string[][] = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml)) !== null) {
    const rowCells: string[] = [];
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;
    while ((cm = cellRe.exec(rm[1])) !== null) {
      const attrs = cm[1];
      const body = cm[2] ?? "";
      const refMatch = /\br="([A-Z]+\d+)"/i.exec(attrs);
      const colIdx = refMatch ? columnLettersToIndex(refMatch[1]) : rowCells.length;
      const typeMatch = /\bt="([^"]+)"/i.exec(attrs);
      const cellType = typeMatch?.[1] ?? "n";

      let val = "";
      if (cellType === "inlineStr") {
        const isMatch = /<is\b[^>]*>([\s\S]*?)<\/is>/.exec(body);
        val = isMatch ? stripTags(isMatch[1]).trim() : "";
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]).trim() : "";
        if (cellType === "s" && rawVal !== "") {
          val = (shared[Number(rawVal)] ?? "").trim();
        } else {
          val = rawVal;
        }
      }
      while (rowCells.length <= colIdx) rowCells.push("");
      rowCells[colIdx] = val;
    }
    if (rowCells.some((c) => c !== "")) {
      matrix.push(rowCells);
    }
  }
  return matrix;
}

function matrixToTable(matrix: string[][], sheetName: string): ParsedSheetTable | null {
  if (matrix.length < 2) return null;
  const headerIdx = findHeaderRowIndex(matrix);
  if (headerIdx < 0 || headerIdx >= matrix.length - 1) return null;
  const headers = buildUniqueHeaders(matrix[headerIdx]);
  const rows = matrix.slice(headerIdx + 1).map((cells) => {
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => {
      rec[h] = (cells[i] ?? "").trim();
    });
    return rec;
  });
  return { sheetName, headers, rows };
}

/**
 * Parses `.xlsx`, `.xlsm`, `.csv`, `.tsv`, or `.txt` pricing spreadsheets into structured tables
 * with zero external npm dependencies.
 */
export function parseSpreadsheetBuffer(buffer: Buffer, fileName: string): ParsedSheetTable[] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".tsv") || lower.endsWith(".txt")) {
    return [parseDelimitedText(buffer.toString("utf8"), fileName)];
  }
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".xlsm")) {
    throw new Error("Unsupported file type. Upload .xlsx, .xlsm, or .csv.");
  }

  const zip = extractZipEntries(buffer);
  const shared = parseSharedStrings(zip.get("xl/sharedStrings.xml"));

  // Map sheet names via workbook.xml + workbook.xml.rels when present
  const sheetPaths: { name: string; path: string }[] = [];
  const wbXml = zip.get("xl/workbook.xml");
  const relsXml = zip.get("xl/_rels/workbook.xml.rels");
  if (wbXml && relsXml) {
    const relMap = new Map<string, string>();
    const relRe = /<Relationship\b([^>]+)\/?>/g;
    let rm: RegExpExecArray | null;
    while ((rm = relRe.exec(relsXml)) !== null) {
      const idM = /\bId="([^"]+)"/.exec(rm[1]);
      const targetM = /\bTarget="([^"]+)"/.exec(rm[1]);
      if (idM && targetM) {
        const cleanTarget = targetM[1].replace(/^\/+/, "");
        relMap.set(idM[1], cleanTarget.startsWith("xl/") ? cleanTarget : `xl/${cleanTarget}`);
      }
    }
    const shRe = /<sheet\b([^>]+)\/?>/g;
    let sm: RegExpExecArray | null;
    while ((sm = shRe.exec(wbXml)) !== null) {
      const nameM = /\bname="([^"]+)"/.exec(sm[1]);
      const ridM = /\br:id="([^"]+)"/.exec(sm[1]);
      const target = ridM ? relMap.get(ridM[1]) : undefined;
      if (nameM && target && zip.has(target)) {
        sheetPaths.push({ name: decodeXmlEntities(nameM[1]), path: target });
      }
    }
  }

  if (sheetPaths.length === 0) {
    for (const key of Array.from(zip.keys()).sort()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) {
        sheetPaths.push({ name: key.split("/").pop() ?? key, path: key });
      }
    }
  }

  const tables: ParsedSheetTable[] = [];
  for (const sheet of sheetPaths) {
    const xml = zip.get(sheet.path);
    if (!xml) continue;
    const matrix = parseWorksheetMatrix(xml, shared);
    const tbl = matrixToTable(matrix, sheet.name);
    if (tbl && tbl.rows.length > 0) tables.push(tbl);
  }
  return tables;
}
