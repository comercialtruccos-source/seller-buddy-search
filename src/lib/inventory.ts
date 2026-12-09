import * as XLSX from "xlsx";

export interface InventoryRow {
  referencia: string;
  descripcion: string;
  tallaLote: string;
  color: string;
  saldo: number;
  talla: string;
  codColor: string;
  sku: string;
  pvm: number; // precio mayorista (PVM UNIT)
  pvp: number; // precio detal (PVP UNIT)
  pvpUsd?: number; // precio detal en dólares (PVP USD)
  precioUsd: number; // precio mayorista en dólares (USD)
  imageUrl?: string;
  bodega?: string;
  ubicaciones?: string; // Ubicación en bodega principal o tiendas (UBICACIONES)
}

export interface VariantGroup extends InventoryRow {
  saldosPorBodega: Record<string, number>;
  ubicacionesPorBodega: Record<string, string>;
}

export interface ReferenceGroup {
  referencia: string;
  descripcion: string;
  pvm: number;
  pvp: number;
  pvpUsd?: number;
  precioUsd: number;
  totalSaldo: number;
  saldosPorBodega: Record<string, number>;
  ubicacionesPorBodega: Record<string, string>;
  ubicacion?: string; // Ubicación general o principal de la referencia (Bodega 1001)
  variantes: VariantGroup[];
  imageUrl?: string;
}

/** Check if a bodega is the main warehouse (Bodega 1001 / 1004 / Principal) */
export function isMainWarehouseBodega(bodegaName: string): boolean {
  if (!bodegaName) return false;
  const norm = bodegaName.toUpperCase().trim();
  return (
    norm.includes("1001") ||
    norm.includes("1004") ||
    norm.includes("PRINCIPAL")
  );
}

/**
 * Check if a bodega is one of the default warehouses shown on the initial home view
 * (Bodegas 901 and 1004, including Punto de Venta 901, Principal 1004, and Bodega 1001).
 */
export function isDefaultViewBodega(bodegaName?: string | null): boolean {
  if (!bodegaName) return false;
  const norm = normalizeBodegaName(bodegaName);
  return (
    norm.includes("901") ||
    norm.includes("1004") ||
    norm.includes("1001")
  );
}

/** Normalize bodega name for robust case- and whitespace-insensitive matching */
export function normalizeBodegaName(name?: string | null): string {
  if (!name) return "";
  return name
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();
}

/** Check if a bodega is a retail store or point of sale (Tienda 901, Mayorca, etc.) */
export function isStoreBodega(bodegaName: string): boolean {
  if (!bodegaName) return false;
  const norm = bodegaName.toUpperCase().trim();
  return (
    norm.includes("901") ||
    norm.includes("TIENDA") ||
    norm.includes("PUNTO DE VENTA") ||
    norm.includes("VENTA") ||
    norm.includes("MAYORCA")
  );
}

/**
 * Returns the single location for the main warehouse (Bodega 1001 / 1004).
 * Excludes retail stores like Tienda 901.
 */
export function getWarehouseLocation(group: ReferenceGroup): string {
  if (!group) return "";

  // 1. Check ubicacionesPorBodega for main warehouse
  if (group.ubicacionesPorBodega) {
    for (const [bName, uLoc] of Object.entries(group.ubicacionesPorBodega)) {
      if (uLoc && isMainWarehouseBodega(bName) && !isStoreBodega(bName)) {
        return uLoc.trim();
      }
    }
  }

  // 2. Check general group.ubicacion
  if (group.ubicacion && group.ubicacion.trim()) {
    return group.ubicacion.trim();
  }

  // 3. Check variants for main warehouse location
  for (const v of group.variantes || []) {
    if (v.ubicacionesPorBodega) {
      for (const [bName, uLoc] of Object.entries(v.ubicacionesPorBodega)) {
        if (uLoc && isMainWarehouseBodega(bName) && !isStoreBodega(bName)) {
          return uLoc.trim();
        }
      }
    }
    if (v.ubicaciones && v.ubicaciones.trim() && isMainWarehouseBodega(v.bodega || "")) {
      return v.ubicaciones.trim();
    }
  }

  // 4. Any non-store entry in ubicacionesPorBodega
  if (group.ubicacionesPorBodega) {
    for (const [bName, uLoc] of Object.entries(group.ubicacionesPorBodega)) {
      if (uLoc && !isStoreBodega(bName)) {
        return uLoc.trim();
      }
    }
  }

  return "";
}

/**
 * Detect if a talla value is empty or an Excel error / placeholder (e.g. #N/D, #N/A, #REF!, etc.)
 */
export function isInvalidTalla(t?: string | null): boolean {
  if (!t) return true;
  const s = String(t).trim().toLowerCase();
  return (
    s === "" ||
    s.startsWith("#") ||
    s === "n/d" ||
    s === "n/a" ||
    s === "null" ||
    s === "undefined" ||
    s === "nd"
  );
}

/**
 * Robust multi-tier talla decoder:
 * 1. Valid raw talla (not #N/D): padded to 2 digits if numeric.
 * 2. Extracted from tallaLote (e.g. "6[UBIC]AF1C4" -> "06", "7[UBIC]BAZAR" -> "07", "9316" -> "16").
 * 3. Extracted from SKU and Referencia / CodColor (e.g. SKU "B0102006106586" with ref "B01020061" and col "586" -> "06").
 */
export function extractTallaFromContext({
  rawTalla,
  tallaLote,
  sku,
  referencia,
  codColor,
}: {
  rawTalla?: string | null;
  tallaLote?: string | null;
  sku?: string | null;
  referencia?: string | null;
  codColor?: string | null;
}): string {
  // If rawTalla is valid and not an Excel formula error (#N/D, #N/A)
  if (!isInvalidTalla(rawTalla)) {
    const trimmed = String(rawTalla).trim();
    return /^\d+$/.test(trimmed) ? trimmed.padStart(2, "0") : trimmed.toUpperCase();
  }

  // 1. Try from tallaLote
  if (tallaLote) {
    let cleanLote = String(tallaLote).trim();
    if (cleanLote.includes("[UBIC]") || /\[PVPUSD\]/i.test(cleanLote)) {
      cleanLote = cleanLote.split(/\[UBIC\]|\[PVPUSD\]/i)[0].trim();
    }
    const parts = cleanLote.split(/[-_\s/]+/);
    const candidate = parts[0]?.trim();
    if (!isInvalidTalla(candidate)) {
      if (/^\d{4}$/.test(candidate)) {
        const lastTwo = candidate.slice(2);
        const lastTwoNum = parseInt(lastTwo, 10);
        if (lastTwoNum >= 4 && lastTwoNum <= 50) {
          return lastTwo;
        }
      }
      return /^\d+$/.test(candidate) ? candidate.padStart(2, "0") : candidate.toUpperCase();
    }
  }

  // 2. Try from SKU and Referencia / CodColor
  if (sku && referencia && sku.startsWith(referencia)) {
    const remainder = sku.slice(referencia.length);
    if (codColor && remainder.endsWith(codColor)) {
      let extracted = remainder.slice(0, remainder.length - codColor.length);
      if (/^\d{4,}$/.test(extracted)) {
        const lastTwo = extracted.slice(-2);
        const num = parseInt(lastTwo, 10);
        if (num >= 4 && num <= 50) {
          extracted = lastTwo;
        }
      }
      if (!isInvalidTalla(extracted)) {
        return /^\d+$/.test(extracted) ? extracted.padStart(2, "0") : extracted.toUpperCase();
      }
    }
    const m = remainder.match(/^(\d{1,2}|3XL|3XXL|2XL|XXXL|XXL|XL|XS|SM|ML|S|M|L|U|UN)/i);
    if (m && m[1]) {
      const extracted = m[1];
      return /^\d+$/.test(extracted) ? extracted.padStart(2, "0") : extracted.toUpperCase();
    }
  }

  return "";
}

export const STORAGE_DATA_KEY = "inventario_data";
export const STORAGE_UPDATED_KEY = "inventario_actualizado";

/** Parse a single CSV line respecting quoted fields and dynamic separator. */
function parseLine(line: string, separator: string = ","): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === separator && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result.map((v) => v.trim());
}

/** Robust number parsing supporting both Spanish (dots/commas thousands) and standard numbers. */
function toNumber(value: string): number {
  if (!value) return 0;

  // Clean spaces, currency labels and dollar signs
  let cleaned = value.trim().replace(/(?:US\$|USD|COP|\$|\s)/gi, "");
  
  // Check if it's formatted in Spanish (e.g., 98.651,00 or 98.651)
  if (cleaned.includes(",") && cleaned.includes(".")) {
    const lastCommaIdx = cleaned.lastIndexOf(",");
    const lastDotIdx = cleaned.lastIndexOf(".");
    if (lastCommaIdx > lastDotIdx) {
      // Dot is thousands, comma is decimal (Spanish format)
      cleaned = cleaned.replace(/\./g, "").replace(/,/g, ".");
    } else {
      // Comma is thousands, dot is decimal (English format)
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    // Only commas: could be thousands (e.g. 98,651) or decimal (e.g. 98,65)
    // If comma is followed by exactly 3 digits, it is likely a thousands separator.
    const parts = cleaned.split(",");
    if (parts.length === 2 && parts[1].length === 3) {
      cleaned = cleaned.replace(/,/g, "");
    } else {
      cleaned = cleaned.replace(/,/g, ".");
    }
  } else if (cleaned.includes(".")) {
    // Only dots: could be thousands (e.g. 98.651) or decimal (e.g. 98.65)
    const parts = cleaned.split(".");
    if (parts.length === 2 && parts[1].length === 3) {
      cleaned = cleaned.replace(/\./g, "");
    }
  }
  
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Decode a CSV file trying UTF-8 first and falling back to Windows-1252 when
 * the file was exported with the Spanish/Latin-1 encoding used by Excel on
 * Windows. This prevents tildes and "ñ" from becoming the "�" replacement
 * character.
 */
export async function readCsvFileText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

/**
 * Reads any uploaded inventory file: Excel (.xlsx, .xls, .xlsm) or CSV.
 * Converts Excel workbooks to CSV text automatically using the inventory sheet.
 */
export async function readUploadedFileText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls") || name.endsWith(".xlsm")) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
    if (!wb.SheetNames || wb.SheetNames.length === 0) {
      throw new Error("El archivo de Excel no contiene hojas de cálculo.");
    }
    let selectedSheet = wb.SheetNames[0];
    for (const sName of wb.SheetNames) {
      const sheet = wb.Sheets[sName];
      const csvSnippet = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).slice(0, 1000).toLowerCase();
      if (csvSnippet.includes("referencia")) {
        selectedSheet = sName;
        break;
      }
    }
    return XLSX.utils.sheet_to_csv(wb.Sheets[selectedSheet], { blankrows: false });
  }

  return readCsvFileText(file);
}

/**
 * Parse the inventory CSV. Expected headers:
 * Referencia, Bodega, Descripción, Talla - Lote, Color, Saldo, Talla, CodColor, UBICACIONES, SKU, PVM UNIT, PVP UNIT, PVP USD, IMG
 */
function isValidImageUrl(url: string | undefined): boolean {
  if (!url) return false;
  const u = url.trim().toLowerCase();
  if (
    u === "" ||
    u === "#n/d" ||
    u === "#n/a" ||
    u === "#ref!" ||
    u === "#value!" ||
    u === "#valor!" ||
    u === "n/a" ||
    u === "n/d" ||
    u === "null" ||
    u === "undefined"
  ) {
    return false;
  }
  // Ignore values that don't look like URLs or paths (must contain a dot or slash)
  return u.includes(".") || u.includes("/");
}

export function parseInventoryCsv(text: string, trm?: number): InventoryRow[] {
  // Remove UTF-8 BOM if present
  let cleanText = text;
  if (cleanText.startsWith("\ufeff")) {
    cleanText = cleanText.substring(1);
  }

  const lines = cleanText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return [];

  // Search for the header row within the first 25 lines (in case there are report titles or banners above it)
  let headerLineIndex = -1;
  for (let i = 0; i < Math.min(lines.length, 25); i++) {
    const rawLine = normalizeText(lines[i]);
    if (rawLine.includes("referencia") && (rawLine.includes("bodega") || rawLine.includes("almacen") || rawLine.includes("saldo") || rawLine.includes("descrip"))) {
      headerLineIndex = i;
      break;
    }
  }
  if (headerLineIndex === -1) {
    for (let i = 0; i < Math.min(lines.length, 25); i++) {
      if (normalizeText(lines[i]).includes("referencia")) {
        headerLineIndex = i;
        break;
      }
    }
  }

  const headerLine = headerLineIndex !== -1 ? lines[headerLineIndex] : lines[0];

  // Dynamically detect separator: count commas vs semicolons vs tabs vs pipes on the header line
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semicolonCount = (headerLine.match(/;/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const pipeCount = (headerLine.match(/\|/g) || []).length;
  
  let separator = ",";
  if (tabCount > commaCount && tabCount > semicolonCount && tabCount > pipeCount) {
    separator = "\t";
  } else if (semicolonCount > commaCount && semicolonCount > pipeCount) {
    separator = ";";
  } else if (pipeCount > commaCount && pipeCount > semicolonCount) {
    separator = "|";
  }

  const firstLineCols = parseLine(headerLine, separator);
  const headers = firstLineCols.map((h) => normalizeText(h).replace(/\s+/g, " "));

  const isHeaderRow = headerLineIndex !== -1;
  const dataLines = isHeaderRow ? lines.slice(headerLineIndex + 1) : lines;
  const colCount = firstLineCols.length;

  const isUsdHeader = (h: string) =>
    h.includes("usd") || h.includes("dolar") || h.includes("dol");
  const isDetalHeader = (h: string) =>
    h.includes("pvp") || h.includes("detal") || h.includes("minorista");

  let photoIdx = isHeaderRow
    ? headers.findIndex(
        (h) => h.includes("foto") || h.includes("imagen") || h.includes("image") || h === "img"
      )
    : -1;
  let iPvpUsd = isHeaderRow
    ? headers.findIndex(
        (h) =>
          h === "pvp usd" ||
          h === "pvp_usd" ||
          h === "pvp-usd" ||
          (isDetalHeader(h) && isUsdHeader(h))
      )
    : -1;
  const usdIdx = isHeaderRow
    ? headers.findIndex((h) => isUsdHeader(h) && !isDetalHeader(h))
    : -1;

  // Dynamic index detection with normalized matchers
  const getIdx = (matchers: string[], exact = false) => {
    if (isHeaderRow) {
      const normMatchers = matchers.map((m) => normalizeText(m).replace(/\s+/g, " "));
      return headers.findIndex((h) =>
        normMatchers.some((m) => (exact ? h === m : h.includes(m)))
      );
    }
    return -1; // If no headers, rely on layout-based fallbacks below
  };

  let iRef = getIdx(["referencia"]);
  let iBodega = getIdx([
    "bodega",
    "almacen",
    "sucursal",
    "tienda",
    "punto de venta",
    "punto venta",
    "nombodega",
    "intbodega",
    "codbodega",
    "cod_bodega",
    "pto_vta",
    "pto venta",
    "centro",
    "agencia",
    "local",
  ]);
  let iDesc = getIdx(["descripci"]);
  let iTallaLote = getIdx(["lote", "talla -"]);
  let iColor = getIdx(["color"], true);
  let iSaldo = getIdx(["saldo", "cantidad"]);
  let iTalla = getIdx(["talla"], true);
  let iCodColor = getIdx(["codcolor", "cod_color"]);
  let iUbicaciones = getIdx([
    "ubicaciones",
    "ubicacion",
    "ubic",
    "localizacion",
    "pasillo",
    "estante",
  ]);
  let iSku = getIdx(["sku"], true);
  let iPvm = isHeaderRow
    ? headers.findIndex((h) => h.includes("pvm") && !isUsdHeader(h))
    : -1;
  let iPvp = isHeaderRow
    ? headers.findIndex((h) => h.includes("pvp") && !isUsdHeader(h))
    : -1;

  // Fallbacks for data without headers
  // Supported layouts:
  // - 14 columns: Referencia, Bodega, Descripción, Talla-Lote, Color, Saldo, Talla, CodColor, UBICACIONES, SKU, PVM UNIT, PVP UNIT, PVP USD, IMG
  // - 13 columns: Referencia, Bodega, Descripción, Talla-Lote, Color, Saldo, Talla, CodColor, UBICACIONES, SKU, PVM UNIT, PVP UNIT, IMG
  // - 12 columns: Referencia, Bodega, Descripción, Talla-Lote, Color, Saldo, Talla, CodColor, SKU, PVM UNIT, PVP UNIT, IMG
  // - 10-11 columns without Bodega
  if (!isHeaderRow) {
    const is14ColFormat = colCount >= 14;
    const is13ColFormat = !is14ColFormat && colCount === 13;
    const is12ColFormat =
      !is14ColFormat &&
      !is13ColFormat &&
      (colCount >= 12 ||
        (firstLineCols[1] &&
          (firstLineCols[1].toUpperCase().includes("PRINCIPAL") ||
            firstLineCols[1].toUpperCase().includes("VENTA"))));

    if (is14ColFormat) {
      iRef = 0;
      iBodega = 1;
      iDesc = 2;
      iTallaLote = 3;
      iColor = 4;
      iSaldo = 5;
      iTalla = 6;
      iCodColor = 7;
      iUbicaciones = 8;
      iSku = 9;
      iPvm = 10;
      iPvp = 11;
      iPvpUsd = 12;
      photoIdx = 13;
    } else if (is13ColFormat) {
      iRef = 0;
      iBodega = 1;
      iDesc = 2;
      iTallaLote = 3;
      iColor = 4;
      iSaldo = 5;
      iTalla = 6;
      iCodColor = 7;
      iUbicaciones = 8;
      iSku = 9;
      iPvm = 10;
      iPvp = 11;
      photoIdx = 12;
    } else if (is12ColFormat) {
      iRef = 0;
      iBodega = 1;
      iDesc = 2;
      iTallaLote = 3;
      iColor = 4;
      iSaldo = 5;
      iTalla = 6;
      iCodColor = 7;
      iSku = 8;
      iPvm = 9;
      iPvp = 10;
      photoIdx = 11;
    } else {
      // Old format without Bodega (10 or 11 columns)
      iRef = 0;
      iDesc = 1;
      iTallaLote = 2;
      iColor = 3;
      iSaldo = 4;
      iTalla = 5;
      iCodColor = 6;
      iSku = 7;
      iPvm = 8;
      iPvp = 9;
      photoIdx = colCount >= 12 ? 11 : 10;
    }
  } else if (iBodega === -1 && iRef === 0 && iDesc !== 1 && colCount >= 12) {
    // If bodega was not detected by name and col 1 isn't description in a 12+ col layout, default bodega to col 1
    iBodega = 1;
  }

  const rows: InventoryRow[] = [];

  for (const line of dataLines) {
    const cols = parseLine(line, separator);
    const rawRef = iRef !== -1 ? cols[iRef]?.trim() : "";
    if (!rawRef) continue;
    // Skip if it is a repeated header row inside the data
    if (normalizeText(rawRef) === "referencia") continue;

    const referencia = rawRef;
    const rawTalla = (iTalla !== -1 ? (cols[iTalla] ?? "") : "").trim();
    const rawTallaLote = iTallaLote !== -1 ? (cols[iTallaLote] ?? "") : "";
    const rawCodColor = (iCodColor !== -1 ? (cols[iCodColor] ?? "") : "").trim();
    const codColor = /^\d+$/.test(rawCodColor) ? rawCodColor.padStart(2, "0") : rawCodColor;
    const rawSku = (iSku !== -1 ? (cols[iSku] ?? "") : "").trim();

    const talla = extractTallaFromContext({
      rawTalla,
      tallaLote: rawTallaLote,
      sku: rawSku,
      referencia,
      codColor,
    });

    const pvm = iPvm !== -1 ? toNumber(cols[iPvm]) : 0;
    const pvp = iPvp !== -1 ? toNumber(cols[iPvp]) : 0;
    const pvpUsd = iPvpUsd !== -1 ? toNumber(cols[iPvpUsd]) : 0;

    let precioUsd = 0;
    if (trm && trm > 0) {
      precioUsd = Math.ceil((((pvm / 1.19) + 1000) / trm) * 100) / 100;
    } else if (usdIdx !== -1 && cols[usdIdx]) {
      precioUsd = toNumber(cols[usdIdx]);
    } else if (!isHeaderRow && colCount <= 11 && cols[10] && !isValidImageUrl(cols[10])) {
      precioUsd = toNumber(cols[10]);
    }

    const rawUbicacion = iUbicaciones !== -1 && cols[iUbicaciones] ? cols[iUbicaciones].trim() : "";
    const cleanLower = rawUbicacion.toLowerCase();
    const ubicaciones =
      !rawUbicacion ||
      cleanLower === "#n/d" ||
      cleanLower === "#n/a" ||
      cleanLower === "#ref!" ||
      cleanLower === "null" ||
      cleanLower === "undefined" ||
      cleanLower === "n/a" ||
      cleanLower === "n/d" ||
      cleanLower === "-"
        ? ""
        : rawUbicacion;

    const rawBodega = iBodega !== -1 && cols[iBodega] ? cols[iBodega].trim() : "";
    const cleanBodega =
      !rawBodega ||
      rawBodega.toLowerCase() === "#n/d" ||
      rawBodega.toLowerCase() === "#n/a" ||
      rawBodega.toLowerCase() === "null" ||
      rawBodega.toLowerCase() === "undefined"
        ? "PRINCIPAL 1004"
        : rawBodega;

    const row: InventoryRow = {
      referencia,
      descripcion: iDesc !== -1 ? (cols[iDesc] ?? "") : "",
      tallaLote: rawTallaLote,
      color: iColor !== -1 ? (cols[iColor] ?? "") : "",
      saldo: iSaldo !== -1 ? toNumber(cols[iSaldo]) : 0,
      talla,
      codColor,
      sku: rawSku,
      pvm,
      pvp,
      pvpUsd,
      precioUsd,
      bodega: cleanBodega,
      ubicaciones,
    };

    let rawImgUrl = "";
    if (photoIdx !== -1) {
      rawImgUrl = cols[photoIdx] ?? "";
    } else if (!isHeaderRow && colCount < 13 && cols[11]) {
      rawImgUrl = cols[11];
    } else if (!isHeaderRow && colCount < 12 && cols[10] && isValidImageUrl(cols[10])) {
      rawImgUrl = cols[10];
    }

    if (isValidImageUrl(rawImgUrl)) {
      row.imageUrl = rawImgUrl.trim();
    } else {
      row.imageUrl = "";
    }

    rows.push(row);
  }

  return rows;
}

/** Group rows by Referencia to build a reference card. */
export function groupByReferencia(rows: InventoryRow[]): ReferenceGroup[] {
  const map = new Map<string, ReferenceGroup>();
  for (const row of rows) {
    const existing = map.get(row.referencia);
    const bodegaName = (row.bodega || "PRINCIPAL 1004").trim();
    const ubi = (row.ubicaciones || "").trim();

    if (existing) {
      const existingVariant = existing.variantes.find((v) => v.sku === row.sku);
      if (existingVariant) {
        existingVariant.saldo += row.saldo;
        existingVariant.saldosPorBodega[bodegaName] =
          (existingVariant.saldosPorBodega[bodegaName] || 0) + row.saldo;
        if (!existingVariant.pvpUsd && row.pvpUsd) {
          existingVariant.pvpUsd = row.pvpUsd;
        }
        if (ubi) {
          existingVariant.ubicacionesPorBodega[bodegaName] = ubi;
          if (!existingVariant.ubicaciones) existingVariant.ubicaciones = ubi;
        }
      } else {
        existing.variantes.push({
          ...row,
          saldosPorBodega: { [bodegaName]: row.saldo },
          ubicacionesPorBodega: ubi ? { [bodegaName]: ubi } : {},
        });
      }
      existing.totalSaldo += row.saldo;
      existing.saldosPorBodega[bodegaName] =
        (existing.saldosPorBodega[bodegaName] || 0) + row.saldo;
      if (ubi) {
        existing.ubicacionesPorBodega[bodegaName] = ubi;
        if (!existing.ubicacion) existing.ubicacion = ubi;
      }
      // Keep the max known prices in case of inconsistencies.
      existing.pvm = existing.pvm || row.pvm;
      existing.pvp = existing.pvp || row.pvp;
      existing.pvpUsd = existing.pvpUsd || row.pvpUsd || 0;
      existing.precioUsd = existing.precioUsd || row.precioUsd;
      if (!existing.imageUrl && row.imageUrl) {
        existing.imageUrl = row.imageUrl;
      }
    } else {
      map.set(row.referencia, {
        referencia: row.referencia,
        descripcion: row.descripcion,
        pvm: row.pvm,
        pvp: row.pvp,
        pvpUsd: row.pvpUsd ?? 0,
        precioUsd: row.precioUsd,
        totalSaldo: row.saldo,
        saldosPorBodega: { [bodegaName]: row.saldo },
        ubicacionesPorBodega: ubi ? { [bodegaName]: ubi } : {},
        ubicacion: ubi || undefined,
        variantes: [
          {
            ...row,
            saldosPorBodega: { [bodegaName]: row.saldo },
            ubicacionesPorBodega: ubi ? { [bodegaName]: ubi } : {},
          },
        ],
        imageUrl: row.imageUrl,
      });
    }
  }

  // Ensure that if a reference has a general location and main warehouse has none, main warehouse inherits it
  for (const group of map.values()) {
    if (group.ubicacion) {
      for (const b of Object.keys(group.saldosPorBodega)) {
        if (!isStoreBodega(b) && isMainWarehouseBodega(b)) {
          group.ubicacionesPorBodega[b] = group.ubicacion;
        }
      }
    }
  }

  return Array.from(map.values());
}

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function normalizeCode(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/gi, "").trim();
}

/**
 * Extracts the base SKU / Reference from raw scanned barcodes or variant SKUs.
 * E.g., "T12032107S580" -> "T12032107", "B2910735606599" -> "B29107356"
 */
export function extractBaseSku(rawCode: string): string {
  if (!rawCode) return "";
  const cleaned = rawCode.trim();
  // Extract 9-character reference (1 letter + 8 digits, e.g., T12032107)
  const match = cleaned.match(/^([a-zA-Z]\d{8})/);
  if (match) {
    return match[1].toUpperCase();
  }
  return cleaned;
}

export function searchReferences(
  groups: ReferenceGroup[],
  query: string,
): ReferenceGroup[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  // Normalize query words for text search
  const words = normalizeText(cleanQuery).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  // Code-based query (remove spaces, hyphens, dots, etc.)
  const queryCode = normalizeCode(cleanQuery);
  const extractedSku = extractBaseSku(cleanQuery);
  const normExtractedSku = normalizeCode(extractedSku);

  return groups.filter((group) => {
    const normRef = normalizeText(group.referencia);
    const normRefCode = normalizeCode(group.referencia);
    const normDesc = normalizeText(group.descripcion);

    // 1. Direct code search (Reference code or SKU exact/prefix/extracted match)
    if (queryCode.length >= 3) {
      if (
        normRefCode.includes(queryCode) ||
        queryCode.includes(normRefCode) ||
        normRefCode.includes(normExtractedSku) ||
        (normExtractedSku.length >= 3 && normExtractedSku.includes(normRefCode))
      ) {
        return true;
      }

      const matchesSku = group.variantes.some((v) => {
        const normSku = normalizeCode(v.sku);
        return (
          normSku.includes(queryCode) ||
          queryCode.includes(normSku) ||
          normSku.includes(normExtractedSku)
        );
      });
      if (matchesSku) return true;
    }

    // 2. Word-by-word search (AND logic across Reference, Description, Color, SKU)
    return words.every((word) => {
      // Word matches reference
      if (normRef.includes(word)) return true;
      // Word matches description
      if (normDesc.includes(word)) return true;
      // Word matches color in any variant
      const matchesColor = group.variantes.some((v) =>
        normalizeText(v.color).includes(word)
      );
      if (matchesColor) return true;
      // Word matches SKU in any variant
      const matchesSku = group.variantes.some((v) =>
        normalizeText(v.sku).includes(word)
      );
      if (matchesSku) return true;
      // Word matches Ubicación in any bodega or variant
      const matchesUbicacion =
        Object.values(group.ubicacionesPorBodega || {}).some((u) =>
          normalizeText(u).includes(word)
        ) ||
        group.variantes.some((v) =>
          normalizeText(v.ubicaciones || "").includes(word)
        );
      if (matchesUbicacion) return true;

      // Word matches Bodega name in saldosPorBodega or ubicacionesPorBodega
      const matchesBodega =
        Object.keys(group.saldosPorBodega || {}).some((b) =>
          normalizeText(b).includes(word)
        ) ||
        Object.keys(group.ubicacionesPorBodega || {}).some((b) =>
          normalizeText(b).includes(word)
        );
      if (matchesBodega) return true;

      return false;
    });
  });
}

const currencyFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatUsd(value: number): string {
  return usdFormatter.format(value);
}

const dateTimeFormatter = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return dateTimeFormatter.format(date);
}

import { supabase } from "@/integrations/supabase/client";

interface InventoryDbRow {
  referencia: string;
  descripcion: string;
  talla_lote: string;
  color: string;
  saldo: number;
  talla: string;
  cod_color: string;
  sku: string;
  pvm: number;
  pvp: number;
  pvp_usd?: number | null;
  precio_usd?: number;
  image_url?: string;
  bodega?: string;
  ubicaciones?: string;
  created_at?: string;
}

/**
 * Fix common mojibake produced when a Windows-1252 / Latin-1 CSV is decoded as
 * UTF-8. Once the bad decode happens, the original byte is replaced by U+FFFD
 * ("�") and information is lost, so we map known Spanish words back by hand.
 */
const MOJIBAKE_WORD_MAP: Array<[RegExp, string]> = [
  [/Champa\uFFFDa/gi, "Champaña"],
  [/Casta\uFFFDo/gi, "Castaño"],
  [/Casta\uFFFDa/gi, "Castaña"],
  [/Ma\uFFFDana/gi, "Mañana"],
  [/Pi\uFFFDa/gi, "Piña"],
  [/A\uFFFDil/gi, "Añil"],
  [/Se\uFFFDora/gi, "Señora"],
  [/Caf\uFFFD/gi, "Café"],
  [/Marr\uFFFDn/gi, "Marrón"],
  [/Lim\uFFFDn/gi, "Limón"],
  [/Melocot\uFFFDn/gi, "Melocotón"],
  [/Salm\uFFFDn/gi, "Salmón"],
  [/Turqu\uFFFDs/gi, "Turquesa"],
  [/P\uFFFDrpura/gi, "Púrpura"],
  [/N\uFFFDcar/gi, "Nácar"],
  [/Fucs\uFFFDa/gi, "Fucsia"],
  [/Rub\uFFFD/gi, "Rubí"],
];

export function fixMojibake(input: string): string {
  if (!input || !input.includes("\uFFFD")) return input;
  let out = input;
  for (const [re, replacement] of MOJIBAKE_WORD_MAP) {
    out = out.replace(re, (match) =>
      match === match.toUpperCase() ? replacement.toUpperCase() : replacement,
    );
  }
  // Preserve original casing of the corrected word; leftover � is unrecoverable.
  return out;
}

function fromDb(row: InventoryDbRow): InventoryRow {
  let rawTallaLote = row.talla_lote || "";
  let extractedPvpUsd = 0;
  const pvpUsdMatch = rawTallaLote.match(/\[PVPUSD\]([0-9.]+)$/i);
  if (pvpUsdMatch) {
    extractedPvpUsd = Number(pvpUsdMatch[1]) || 0;
    rawTallaLote = rawTallaLote.slice(0, pvpUsdMatch.index);
  }

  let tallaLote = rawTallaLote;
  let ubicaciones = (row.ubicaciones || "").trim();

  // Dual-layer decoding fallback: if DB column 'ubicaciones' was empty/null, extract from talla_lote encoding
  if (tallaLote.includes("[UBIC]")) {
    const parts = tallaLote.split("[UBIC]");
    tallaLote = parts[0] || "";
    if (!ubicaciones) {
      ubicaciones = (parts[1] || "").trim();
    }
  }

  const talla = extractTallaFromContext({
    rawTalla: row.talla,
    tallaLote: row.talla_lote,
    sku: row.sku,
    referencia: row.referencia,
    codColor: row.cod_color,
  });

  const pvpUsd =
    row.pvp_usd != null && Number(row.pvp_usd) > 0
      ? Number(row.pvp_usd)
      : extractedPvpUsd;

  return {
    referencia: row.referencia,
    descripcion: fixMojibake(row.descripcion),
    tallaLote,
    color: fixMojibake(row.color),
    saldo: row.saldo,
    talla,
    codColor: row.cod_color,
    sku: row.sku,
    pvm: row.pvm,
    pvp: row.pvp,
    pvpUsd,
    precioUsd: row.precio_usd ?? 0,
    imageUrl: row.image_url ?? "",
    bodega: row.bodega ?? "PRINCIPAL 1004",
    ubicaciones,
  };
}

function toDb(row: InventoryRow): InventoryDbRow {
  const ubic = (row.ubicaciones || "").trim();
  const pvpUsd = Number(row.pvpUsd) || 0;
  const rawTallaLote = (row.tallaLote || "")
    .replace(/\[PVPUSD\][0-9.]+$/i, "")
    .split("[UBIC]")[0]
    .trim();

  // Dual-layer encoding fallback: encode in talla_lote in case remote DB lacks 'ubicaciones' / 'pvp_usd' columns
  let encodedTallaLote = rawTallaLote;
  if (ubic) {
    encodedTallaLote += `[UBIC]${ubic}`;
  }
  if (pvpUsd > 0) {
    encodedTallaLote += `[PVPUSD]${pvpUsd}`;
  }

  const talla = extractTallaFromContext({
    rawTalla: row.talla,
    tallaLote: row.tallaLote,
    sku: row.sku,
    referencia: row.referencia,
    codColor: row.codColor,
  });

  return {
    referencia: row.referencia,
    descripcion: row.descripcion,
    talla_lote: encodedTallaLote,
    color: row.color,
    saldo: row.saldo,
    talla,
    cod_color: row.codColor,
    sku: row.sku,
    pvm: row.pvm,
    pvp: row.pvp,
    pvp_usd: pvpUsd,
    precio_usd: row.precioUsd,
    image_url: row.imageUrl ?? "",
    bodega: row.bodega ?? "PRINCIPAL 1004",
  };
}

/** Load the shared inventory from the database. */
export async function loadInventory(): Promise<{
  rows: InventoryRow[];
  updatedAt: string | null;
}> {
  // Fetch reserved quantities from order_items
  const { data: orderedData, error: orderedError } = await supabase
    .from("order_items")
    .select("sku, cantidad");

  const orderedQtys: Record<string, number> = {};
  if (!orderedError && orderedData) {
    for (const item of orderedData) {
      orderedQtys[item.sku] = (orderedQtys[item.sku] || 0) + item.cantidad;
    }
  }

  const pageSize = 1000;
  let from = 0;
  const all: InventoryDbRow[] = [];
  // Paginate to bypass PostgREST's default 1000-row cap.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await supabase
      .from("inventory")
      .select("*")
      .order("referencia", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = (data ?? []) as InventoryDbRow[];
    all.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }
  const data = all;

  const rows = (data ?? []).map(fromDb).map((r) => {
    const reserved = orderedQtys[r.sku] || 0;
    return {
      ...r,
      saldo: Math.max(0, r.saldo - reserved),
    };
  });

  // Also merge with browser cache if available and DB rows had no ubicaciones
  if (typeof window !== "undefined") {
    try {
      const cacheStr = localStorage.getItem("inventario_ubicaciones_cache");
      if (cacheStr) {
        const locCache: Record<string, Record<string, string>> = JSON.parse(cacheStr);
        for (const r of rows) {
          if (!r.ubicaciones && locCache[r.referencia]) {
            const bName = r.bodega || "PRINCIPAL 1004";
            r.ubicaciones = locCache[r.referencia][bName] || Object.values(locCache[r.referencia])[0] || "";
          }
        }
      }
    } catch (e) {
      console.error("Error reading ubicaciones cache", e);
    }
  }

  const updatedAt = (data ?? []).reduce<string | null>((latest, row) => {
    const created = (row as InventoryDbRow).created_at ?? null;
    if (!created) return latest;
    if (!latest || created > latest) return created;
    return latest;
  }, null);

  return { rows, updatedAt };
}

/** Replace the shared inventory. Replaces data only for the bodegas present in the payload. */
export async function saveInventory(rows: InventoryRow[], _disabledBodegas: string[] = []): Promise<string> {
  const bodegasToReplace = Array.from(new Set([
    ...rows.map(r => r.bodega || "PRINCIPAL 1004"),
    "Principal" // Limpiar la data corrupta que se guardó con el fallback antiguo
  ]));

  // Clear existing inventory for the detected bodegas.
  const { error: deleteError } = await supabase
    .from("inventory")
    .delete()
    .in("bodega", bodegasToReplace);
  if (deleteError) throw deleteError;

  // Update browser localStorage cache of locations
  if (typeof window !== "undefined") {
    try {
      const locCache: Record<string, Record<string, string>> = {};
      for (const r of rows) {
        const u = (r.ubicaciones || "").trim();
        if (u) {
          if (!locCache[r.referencia]) locCache[r.referencia] = {};
          locCache[r.referencia][r.bodega || "PRINCIPAL 1004"] = u;
        }
      }
      localStorage.setItem("inventario_ubicaciones_cache", JSON.stringify(locCache));
    } catch (e) {
      console.error("Error saving ubicaciones cache", e);
    }
  }

  // Insert new records in batches.
  const payload = rows.map((r) => toDb({ ...r, bodega: r.bodega || "PRINCIPAL 1004" }));
  const stripOptionalCols = (batch: InventoryDbRow[]) =>
    batch.map(({ ubicaciones: _u, pvp_usd: _p, ...rest }) => rest);
  const batchSize = 500;
  let stripExtraColumns = false;
  for (let i = 0; i < payload.length; i += batchSize) {
    const rawBatch = payload.slice(i, i + batchSize);
    const batch = stripExtraColumns ? stripOptionalCols(rawBatch) : rawBatch;
    const { error: insertError } = await supabase.from("inventory").insert(batch);
    if (insertError) {
      // Graceful fallback if remote DB migration hasn't added 'ubicaciones' or 'pvp_usd' yet
      if (
        insertError.message?.includes("ubicaciones") ||
        insertError.message?.includes("pvp_usd") ||
        insertError.code === "PGRST204" ||
        insertError.code === "42703"
      ) {
        stripExtraColumns = true;
        const { error: retryError } = await supabase
          .from("inventory")
          .insert(stripOptionalCols(rawBatch));
        if (retryError) throw retryError;
      } else {
        throw insertError;
      }
    }
  }

  // Read back the latest timestamp for an accurate "last updated" value.
  const { data } = await supabase
    .from("inventory")
    .select("created_at")
    .order("created_at", { ascending: false })
    .limit(1);

  return data?.[0]?.created_at ?? new Date().toISOString();
}

/** Recalculate all USD prices in the database using the provided TRM. */
export async function updateAllPricesWithTrm(trm: number): Promise<number> {
  if (!trm || trm <= 0) {
    throw new Error("La TRM debe ser un número mayor a 0.");
  }

  // 1. Fetch all rows currently in the database
  const pageSize = 1000;
  let from = 0;
  const all: any[] = [];
  while (true) {
    const { data, error } = await supabase
      .from("inventory")
      .select("*")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = data ?? [];
    all.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  if (all.length === 0) return 0;

  // 2. Recalculate precio_usd for each row
  const updatedRows = all.map((row) => {
    const pvm = Number(row.pvm) || 0;
    // pvm / 1.19 removes 19% IVA
    const precioUsd = Math.ceil((((pvm / 1.19) + 1000) / trm) * 100) / 100;
    return {
      ...row,
      precio_usd: precioUsd,
    };
  });

  // 3. Upsert them back in batches of 500
  const batchSize = 500;
  for (let i = 0; i < updatedRows.length; i += batchSize) {
    const batch = updatedRows.slice(i, i + batchSize);
    const { error: upsertError } = await supabase
      .from("inventory")
      .upsert(batch);
    if (upsertError) throw upsertError;
  }

  return updatedRows.length;
}

/** Fetch all unique bodega names currently stored in the database (paginated for large DBs). */
export async function fetchBodegasFromDb(): Promise<string[]> {
  const set = new Set<string>();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("inventory")
      .select("bodega")
      .order("referencia", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error || !data) break;

    for (const r of data) {
      if (r.bodega) {
        set.add(r.bodega.trim());
      }
    }

    if (data.length < pageSize) break;
    from += pageSize;
  }

  return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
}

/** Quickly extract all unique bodega names present in a CSV/Excel text payload. */
export function extractBodegasFromCsvText(text: string): string[] {
  if (!text) return [];
  const parsed = parseInventoryCsv(text);
  const set = new Set<string>();
  for (const r of parsed) {
    if (r.bodega) set.add(r.bodega.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
}


/** Delete all inventory rows for the specified bodegas. */
export async function deleteBodegasFromDb(bodegas: string[]): Promise<number> {
  if (!bodegas || bodegas.length === 0) return 0;
  
  const cleanBodegas = bodegas.map((b) => b.trim()).filter(Boolean);
  if (cleanBodegas.length === 0) return 0;

  const { error, count } = await supabase
    .from("inventory")
    .delete({ count: "exact" })
    .in("bodega", cleanBodegas);

  if (error) throw error;
  return count ?? 0;
}

/**
 * Exporta un archivo Excel (.xlsx) con la referencia y la ubicación física en la Bodega 1001.
 * Contiene únicamente 3 columnas: REFERENCIA, DESCRIPCIÓN, UBICACIÓN BODEGA 1001.
 */
export function exportUbicacionesBodega1001(groups: ReferenceGroup[]): void {
  if (!groups || groups.length === 0) {
    throw new Error("No hay referencias para exportar.");
  }

  const refRows = groups.map((g) => {
    const ubicacion = getWarehouseLocation(g);
    return {
      "REFERENCIA": g.referencia,
      "DESCRIPCIÓN": g.descripcion,
      "UBICACIÓN BODEGA 1001": ubicacion || "SIN UBICACIÓN",
    };
  });

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(refRows);
  ws1["!cols"] = [
    { wch: 18 }, // REFERENCIA
    { wch: 38 }, // DESCRIPCIÓN
    { wch: 25 }, // UBICACIÓN BODEGA 1001
  ];
  XLSX.utils.book_append_sheet(wb, ws1, "Ubicaciones Bodega 1001");

  const today = new Date().toISOString().slice(0, 10);
  const filename = `UBICACIONES_BODEGA_1001_${today}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Exporta un archivo plano CSV con únicamente 3 columnas: REFERENCIA, DESCRIPCIÓN, UBICACIÓN BODEGA 1001.
 */
export function exportUbicacionesBodega1001Csv(groups: ReferenceGroup[]): void {
  if (!groups || groups.length === 0) {
    throw new Error("No hay referencias para exportar.");
  }

  const headers = ["REFERENCIA", "DESCRIPCIÓN", "UBICACIÓN BODEGA 1001"];
  const rows = groups.map((g) => {
    const ubicacion = getWarehouseLocation(g);
    const cleanDesc = (g.descripcion || "").replace(/"/g, '""');
    const cleanUbic = (ubicacion || "SIN UBICACIÓN").replace(/"/g, '""');
    return [
      g.referencia,
      `"${cleanDesc}"`,
      `"${cleanUbic}"`,
    ].join(",");
  });

  const csvContent = "\ufeff" + [headers.join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  const today = new Date().toISOString().slice(0, 10);
  link.setAttribute("download", `UBICACIONES_BODEGA_1001_${today}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface QuotedItemInput {
  referencia: string;
  sku?: string;
  descripcion?: string;
  color?: string;
  talla?: string;
  cantidad?: number;
  ubicacion?: string;
  pvm?: number;
  pvp?: number;
  precioMayorista?: number;
  precioDetal?: number;
  unitPrice?: number;
}

/**
 * Resuelve la ubicación física de la Bodega 1001 para una referencia o SKU.
 * Excluye tiendas y puntos de venta como Tienda 901.
 */
export function resolveBodega1001Location(
  referencia: string,
  sku?: string,
  inventory?: InventoryRow[] | Record<string, InventoryRow>
): string {
  if (!referencia) return "";
  const normRef = referencia.trim().toUpperCase();

  const rows: InventoryRow[] = Array.isArray(inventory)
    ? inventory
    : inventory
    ? Object.values(inventory)
    : [];

  // 1. Check exact SKU if provided
  if (sku) {
    const normSku = sku.trim().toUpperCase();
    const row = rows.find(
      (r) =>
        r.sku?.trim().toUpperCase() === normSku &&
        !isStoreBodega(r.bodega || "") &&
        r.ubicaciones?.trim()
    );
    if (row && row.ubicaciones) return row.ubicaciones.trim();
  }

  // 2. Check main warehouse rows for this referencia
  for (const r of rows) {
    if (
      r.referencia?.trim().toUpperCase() === normRef &&
      isMainWarehouseBodega(r.bodega || "") &&
      !isStoreBodega(r.bodega || "") &&
      r.ubicaciones?.trim()
    ) {
      return r.ubicaciones.trim();
    }
  }

  // 3. Any non-store row with ubicaciones for this referencia
  for (const r of rows) {
    if (
      r.referencia?.trim().toUpperCase() === normRef &&
      !isStoreBodega(r.bodega || "") &&
      r.ubicaciones?.trim()
    ) {
      return r.ubicaciones.trim();
    }
  }

  // 4. Check cached localStorage map
  if (typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem("truccos_ubicaciones_map");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed[normRef]) return parsed[normRef];
      }
    } catch {
      // ignore
    }
  }

  return "";
}

/**
 * Exporta un archivo Excel (.xlsx) con las referencias seleccionadas en la cotización
 * y su ubicación física en la Bodega 1001.
 * Contiene únicamente las 3 columnas solicitadas:
 * 1. REFERENCIA
 * 2. DESCRIPCIÓN
 * 3. UBICACIÓN BODEGA 1001
 */
export function exportQuotationUbicacionesBodega1001(
  items: QuotedItemInput[],
  options?: {
    quotationNumber?: string;
    customerName?: string;
    advisorName?: string;
    inventory?: InventoryRow[] | Record<string, InventoryRow>;
  }
): void {
  const activeItems = (items || []).filter((it) => (it.cantidad ?? 1) > 0);
  if (activeItems.length === 0) {
    throw new Error("No hay referencias seleccionadas en la cotización.");
  }

  // Agrupar por referencia para consolidar exactamente 1 fila por referencia seleccionada
  const refMap = new Map<string, { referencia: string; descripcion: string; ubicacion: string }>();

  for (const it of activeItems) {
    const ref = it.referencia.trim().toUpperCase();
    if (!refMap.has(ref)) {
      const ubi =
        (it.ubicacion || "").trim() ||
        resolveBodega1001Location(ref, it.sku, options?.inventory) ||
        "SIN UBICACIÓN";

      refMap.set(ref, {
        referencia: it.referencia,
        descripcion: it.descripcion || "PRENDA",
        ubicacion: ubi,
      });
    } else {
      const existing = refMap.get(ref)!;
      if ((!existing.ubicacion || existing.ubicacion === "SIN UBICACIÓN") && it.ubicacion) {
        existing.ubicacion = it.ubicacion;
      }
    }
  }

  const rows = Array.from(refMap.values()).map((entry) => ({
    "REFERENCIA": entry.referencia,
    "DESCRIPCIÓN": entry.descripcion,
    "UBICACIÓN BODEGA 1001": entry.ubicacion,
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);

  ws["!cols"] = [
    { wch: 18 }, // REFERENCIA
    { wch: 38 }, // DESCRIPCIÓN
    { wch: 25 }, // UBICACIÓN BODEGA 1001
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Ubicaciones Bodega 1001");

  const qNum = (options?.quotationNumber || "").replace(/[^A-Za-z0-9]/g, "_");
  const cust = (options?.customerName || "").replace(/[^A-Za-z0-9]/g, "_");
  const today = new Date().toISOString().slice(0, 10);
  const nameParts = ["UBICACIONES_1001"];
  if (qNum) nameParts.push(qNum);
  else if (cust) nameParts.push(cust);
  else nameParts.push("COTIZACION");
  nameParts.push(today);

  const filename = `${nameParts.join("_")}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Exporta un archivo plano CSV con las referencias seleccionadas en la cotización
 * y su ubicación en Bodega 1001.
 * Contiene únicamente las 3 columnas: REFERENCIA, DESCRIPCIÓN, UBICACIÓN BODEGA 1001.
 */
export function exportQuotationUbicacionesBodega1001Csv(
  items: QuotedItemInput[],
  options?: {
    quotationNumber?: string;
    customerName?: string;
    inventory?: InventoryRow[] | Record<string, InventoryRow>;
  }
): void {
  const activeItems = (items || []).filter((it) => (it.cantidad ?? 1) > 0);
  if (activeItems.length === 0) {
    throw new Error("No hay referencias seleccionadas en la cotización.");
  }

  const refMap = new Map<string, { referencia: string; descripcion: string; ubicacion: string }>();

  for (const it of activeItems) {
    const ref = it.referencia.trim().toUpperCase();
    if (!refMap.has(ref)) {
      const ubi =
        (it.ubicacion || "").trim() ||
        resolveBodega1001Location(it.referencia, it.sku, options?.inventory) ||
        "SIN UBICACION";

      refMap.set(ref, {
        referencia: it.referencia,
        descripcion: it.descripcion || "PRENDA",
        ubicacion: ubi,
      });
    } else {
      const existing = refMap.get(ref)!;
      if ((!existing.ubicacion || existing.ubicacion === "SIN UBICACION") && it.ubicacion) {
        existing.ubicacion = it.ubicacion;
      }
    }
  }

  const headers = ["REFERENCIA", "DESCRIPCIÓN", "UBICACIÓN BODEGA 1001"];
  const rows = Array.from(refMap.values()).map((entry) => {
    const cleanDesc = (entry.descripcion || "").replace(/"/g, '""');
    const cleanUbic = (entry.ubicacion || "").replace(/"/g, '""');
    return [
      entry.referencia,
      `"${cleanDesc}"`,
      `"${cleanUbic}"`,
    ].join(",");
  });

  const csvContent = "\ufeff" + [headers.join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);

  const qNum = (options?.quotationNumber || "").replace(/[^A-Za-z0-9]/g, "_");
  const cust = (options?.customerName || "").replace(/[^A-Za-z0-9]/g, "_");
  const today = new Date().toISOString().slice(0, 10);
  const nameParts = ["UBICACIONES_1001"];
  if (qNum) nameParts.push(qNum);
  else if (cust) nameParts.push(cust);
  else nameParts.push("COTIZACION");
  nameParts.push(today);

  link.setAttribute("download", `${nameParts.join("_")}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

