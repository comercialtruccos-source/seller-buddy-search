import { supabase } from "@/integrations/supabase/client";
import type { InventoryRow } from "./inventory";
import { normalizeBodegaName } from "./inventory";
import { extractNormalizedSize, sizeSort } from "./inventoryAnalytics";

// ─── Referencias esenciales de la marca ─────────────────────────────
export const ESSENTIAL_REFERENCES: { referencia: string; descripcion: string }[] = [
  { referencia: "P12029038", descripcion: "CHAQUETA CLASIC@" },
  { referencia: "P22092337", descripcion: "JEAN SKINNY" },
  { referencia: "P22092497", descripcion: "JEAN SKINNY" },
  { referencia: "P22092498", descripcion: "JEAN SKINNY" },
  { referencia: "P22092532", descripcion: "JEAN SKINNY" },
  { referencia: "T01029018", descripcion: "BERMUDA CLASIC@" },
  { referencia: "T093", descripcion: "JEAN DAMA" },
  { referencia: "T12029032", descripcion: "CHAQUETA CLASIC@" },
  { referencia: "T12029037", descripcion: "CHAQUETA CLASIC@" },
  { referencia: "T22017407", descripcion: "JEAN BOTA CAMPANA" },
  { referencia: "T22090453", descripcion: "JEAN SEMICAMPANA" },
  { referencia: "T22092404", descripcion: "JEAN SKINNY" },
  { referencia: "T22092408", descripcion: "JEAN SKINNY" },
  { referencia: "T22092435", descripcion: "JEAN SKINNY" },
  { referencia: "T22092436", descripcion: "JEAN SKINNY" },
  { referencia: "T22092455", descripcion: "JEAN SKINNY" },
  { referencia: "T22092474", descripcion: "JEAN SKINNY" },
  { referencia: "T29029029", descripcion: "PANTALÓN CLASIC@" },
  { referencia: "T32029052", descripcion: "SHORT CLASICO" },
  { referencia: "T22092843", descripcion: "JEAN SKINNY" },
  { referencia: "T22092709", descripcion: "JEAN SKINNY" },
  { referencia: "T22036004", descripcion: "JEAN BOTA RECTA" },
  { referencia: "T22036759", descripcion: "JEAN BOTA RECTA" },
  { referencia: "T22092005", descripcion: "JEAN SKINNY" },
  { referencia: "T22092818", descripcion: "JEAN SKINNY" },
  { referencia: "T22092722", descripcion: "JEAN SKINNY" },
  { referencia: "P22092788", descripcion: "JEAN SKINNY" },
  { referencia: "P22036872", descripcion: "JEAN BOTA RECTA" },
  { referencia: "P22092006", descripcion: "JEAN SKINNY" },
  { referencia: "P22036007", descripcion: "JEAN BOTA RECTA" },
  { referencia: "T22092126", descripcion: "JEAN SKINNY" },
  { referencia: "T29036272", descripcion: "PANTALÓN BOTA RECTA" },
  { referencia: "T22036765", descripcion: "JEAN BOTA RECTA" },
  { referencia: "B29029313", descripcion: "PANTALÓN CLASIC@" },
  { referencia: "B29029320", descripcion: "PANTALÓN CLASIC@" },
  { referencia: "B29029300", descripcion: "PANTALÓN CLASIC@" },
  { referencia: "T12029064", descripcion: "CHAQUETA CLASIC@" },
  { referencia: "T12020071", descripcion: "CHAQUETA CARGO" },
  { referencia: "R29063005", descripcion: "PANTALÓN NEW CHINO" },
  { referencia: "T22036042", descripcion: "JEAN BOTA RECTA" },
  { referencia: "B01097050", descripcion: "BERMUDA TIRO ALTO" },
  { referencia: "B01029025", descripcion: "BERMUDA CLASIC@" },
  { referencia: "P01029044", descripcion: "BERMUDA CLASIC@" },
  { referencia: "P12029021", descripcion: "CHAQUETA CLASIC@" },
  { referencia: "T22092143", descripcion: "JEAN SKINNY" },
  { referencia: "T22090010", descripcion: "JEAN SEMICAMPANA" },
  { referencia: "T22090055", descripcion: "JEAN SEMICAMPANA" },
  { referencia: "C2", descripcion: "BOLSA GRANDE" },
  { referencia: "C3", descripcion: "BOLSA PEQUEÑA" },
  { referencia: "R09114041", descripcion: "CAMISETA POLO" },
  { referencia: "R29063022", descripcion: "" },
  { referencia: "T22107055", descripcion: "JEAN WIDE LEG" },
  { referencia: "T22036039", descripcion: "JEAN BOTA RECTA" },
  { referencia: "T22092037", descripcion: "JEAN SKINNY" },
  { referencia: "T22090038", descripcion: "JEAN SEMICAMPANA" },
  { referencia: "P22036040", descripcion: "JEAN BOTA RECTA" },
  { referencia: "P22092041", descripcion: "JEAN SKINNY" },
];

/** Bodegas que cuentan como disponible para producción por defecto. */
export const DEFAULT_BUFFER_BODEGAS = ["PRINCIPAL 1004", "PUNTO DE VENTA 901", "INSUMOS"];
export const DEFAULT_BUFFER_SIZE = 100;

// ─── Semáforo ────────────────────────────────────────────────────────
export type BufferZone = "black" | "red" | "yellow" | "green" | "blue";

export const ZONE_ORDER: BufferZone[] = ["black", "red", "yellow", "green", "blue"];

export const ZONE_META: Record<
  BufferZone,
  { label: string; action: string; dot: string; chip: string; ring: string; bar: string }
> = {
  black: {
    label: "Agotado",
    action: "Reprogramar ya",
    dot: "bg-neutral-900",
    chip: "bg-neutral-900 text-white border-neutral-900",
    ring: "ring-neutral-900",
    bar: "bg-neutral-900",
  },
  red: {
    label: "Rojo",
    action: "Reprogramar urgente",
    dot: "bg-red-600",
    chip: "bg-red-600 text-white border-red-600",
    ring: "ring-red-500",
    bar: "bg-red-600",
  },
  yellow: {
    label: "Amarillo",
    action: "Programar producción",
    dot: "bg-amber-400",
    chip: "bg-amber-400 text-neutral-900 border-amber-400",
    ring: "ring-amber-400",
    bar: "bg-amber-400",
  },
  green: {
    label: "Verde",
    action: "Sin acción",
    dot: "bg-emerald-600",
    chip: "bg-emerald-600 text-white border-emerald-600",
    ring: "ring-emerald-500",
    bar: "bg-emerald-600",
  },
  blue: {
    label: "Exceso",
    action: "No producir",
    dot: "bg-sky-600",
    chip: "bg-sky-600 text-white border-sky-600",
    ring: "ring-sky-500",
    bar: "bg-sky-600",
  },
};

/**
 * Zona según la penetración del buffer (método DBM / TOC):
 * - Agotado: disponible = 0
 * - Rojo: disponible ≤ 1/3 del buffer
 * - Amarillo: disponible ≤ 2/3 del buffer
 * - Verde: disponible ≤ buffer
 * - Exceso: disponible > buffer
 */
export function getBufferZone(disponible: number, buffer: number): BufferZone {
  if (disponible <= 0) return "black";
  if (buffer <= 0) return "blue";
  const ratio = disponible / buffer;
  if (ratio <= 1 / 3) return "red";
  if (ratio <= 2 / 3) return "yellow";
  if (ratio <= 1) return "green";
  return "blue";
}

export interface BufferSizeEntry {
  talla: string;
  disponible: number;
}

export interface BufferItem {
  referencia: string;
  descripcion: string;
  imageUrl?: string;
  enInventario: boolean;
  disponible: number;
  stockOtrasBodegas: number;
  buffer: number;
  bufferPersonalizado: boolean;
  penetracion: number; // 0..1+ (1 = buffer vacío)
  zona: BufferZone;
  aReprogramar: number;
  tallas: BufferSizeEntry[];
  tallasAgotadas: string[];
  unidadesPedidas: number;
}

const normRef = (r: string) => r.trim().toUpperCase();

export function computeProductionBuffer(params: {
  rows: InventoryRow[];
  bodegas: string[];
  buffers: Record<string, number>;
  defaultBuffer: number;
  pedidosPorReferencia?: Record<string, number>;
}): BufferItem[] {
  const { rows, bodegas, buffers, defaultBuffer, pedidosPorReferencia = {} } = params;
  const bodegaSet = new Set(bodegas.map(normalizeBodegaName));
  const essentialSet = new Set(ESSENTIAL_REFERENCES.map((e) => normRef(e.referencia)));

  type Acc = {
    descripcion: string;
    imageUrl?: string;
    disponible: number;
    otras: number;
    tallas: Map<string, number>;
  };
  const acc = new Map<string, Acc>();

  for (const r of rows) {
    const ref = normRef(r.referencia);
    if (!essentialSet.has(ref)) continue;
    let entry = acc.get(ref);
    if (!entry) {
      entry = { descripcion: r.descripcion, disponible: 0, otras: 0, tallas: new Map() };
      acc.set(ref, entry);
    }
    if (!entry.imageUrl && r.imageUrl) entry.imageUrl = r.imageUrl;
    if (!entry.descripcion && r.descripcion) entry.descripcion = r.descripcion;

    const talla = extractNormalizedSize(r);
    if (!entry.tallas.has(talla)) entry.tallas.set(talla, 0);

    const bodega = normalizeBodegaName(r.bodega || "PRINCIPAL 1004");
    if (bodegaSet.has(bodega)) {
      entry.disponible += r.saldo;
      entry.tallas.set(talla, (entry.tallas.get(talla) || 0) + r.saldo);
    } else {
      entry.otras += r.saldo;
    }
  }

  return ESSENTIAL_REFERENCES.map(({ referencia, descripcion }) => {
    const ref = normRef(referencia);
    const entry = acc.get(ref);
    const custom = buffers[ref];
    const buffer = custom && custom > 0 ? custom : defaultBuffer;
    const disponible = entry?.disponible ?? 0;
    const tallas = entry
      ? Array.from(entry.tallas.entries())
          .map(([talla, d]) => ({ talla, disponible: d }))
          .sort((a, b) => sizeSort(a.talla, b.talla))
      : [];
    return {
      referencia: ref,
      descripcion: descripcion || entry?.descripcion || "Sin descripción",
      imageUrl: entry?.imageUrl,
      enInventario: !!entry,
      disponible,
      stockOtrasBodegas: entry?.otras ?? 0,
      buffer,
      bufferPersonalizado: !!(custom && custom > 0),
      penetracion: buffer > 0 ? Math.max(0, 1 - disponible / buffer) : 0,
      zona: getBufferZone(disponible, buffer),
      aReprogramar: Math.max(0, buffer - disponible),
      tallas,
      tallasAgotadas: tallas.filter((t) => t.disponible <= 0).map((t) => t.talla),
      unidadesPedidas: pedidosPorReferencia[ref] || 0,
    };
  });
}

// ─── Persistencia de buffers (Supabase con respaldo local) ───────────
const LOCAL_BUFFERS_KEY = "production_buffers_v1";
const LOCAL_SETTINGS_KEY = "production_buffer_settings_v1";

export interface BufferSettings {
  defaultBuffer: number;
  bodegas: string[];
}

export function loadBufferSettings(): BufferSettings {
  const fallback = { defaultBuffer: DEFAULT_BUFFER_SIZE, bodegas: DEFAULT_BUFFER_BODEGAS };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BufferSettings>;
    return {
      defaultBuffer:
        typeof parsed.defaultBuffer === "number" && parsed.defaultBuffer > 0
          ? parsed.defaultBuffer
          : fallback.defaultBuffer,
      bodegas:
        Array.isArray(parsed.bodegas) && parsed.bodegas.length > 0
          ? parsed.bodegas
          : fallback.bodegas,
    };
  } catch {
    return fallback;
  }
}

export function saveBufferSettings(settings: BufferSettings) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
}

function readLocalBuffers(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(LOCAL_BUFFERS_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeLocalBuffers(buffers: Record<string, number>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LOCAL_BUFFERS_KEY, JSON.stringify(buffers));
}

/** Carga los buffers definidos por producción. Usa Supabase y cae a localStorage si la tabla no existe. */
export async function loadBuffers(): Promise<{ buffers: Record<string, number>; shared: boolean }> {
  const local = readLocalBuffers();
  try {
    const { data, error } = await supabase
      .from("production_buffers")
      .select("referencia, buffer_size");
    if (error) throw error;
    const buffers: Record<string, number> = {};
    for (const row of data ?? []) {
      buffers[normRef(row.referencia)] = Number(row.buffer_size) || 0;
    }
    return { buffers: { ...local, ...buffers }, shared: true };
  } catch (err) {
    console.warn("Tabla production_buffers no disponible, usando almacenamiento local", err);
    return { buffers: local, shared: false };
  }
}

/** Guarda (o borra si size ≤ 0) el buffer de una referencia. */
export async function saveBuffer(referencia: string, size: number): Promise<boolean> {
  const ref = normRef(referencia);
  const local = readLocalBuffers();
  if (size > 0) local[ref] = size;
  else delete local[ref];
  writeLocalBuffers(local);

  try {
    if (size > 0) {
      const { error } = await supabase
        .from("production_buffers")
        .upsert(
          { referencia: ref, buffer_size: size, updated_at: new Date().toISOString() },
          { onConflict: "referencia" }
        );
      if (error) throw error;
    } else {
      const { error } = await supabase.from("production_buffers").delete().eq("referencia", ref);
      if (error) throw error;
    }
    return true;
  } catch (err) {
    console.warn("No se pudo guardar el buffer en Supabase, quedó guardado localmente", err);
    return false;
  }
}

/** Unidades pedidas por referencia (historial de pedidos de la plataforma). */
export async function loadOrderedUnitsByReference(): Promise<Record<string, number>> {
  const { data, error } = await supabase.from("order_items").select("referencia, cantidad");
  if (error || !data) return {};
  const out: Record<string, number> = {};
  for (const item of data) {
    const ref = normRef(item.referencia);
    out[ref] = (out[ref] || 0) + (item.cantidad || 0);
  }
  return out;
}

export function bufferToCsv(items: BufferItem[]): string {
  const header = [
    "Semaforo",
    "Referencia",
    "Descripcion",
    "Disponible",
    "Buffer",
    "Penetracion %",
    "Unidades a reprogramar",
    "Tallas agotadas",
    "Stock otras bodegas",
  ];
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = items.map((i) =>
    [
      ZONE_META[i.zona].label,
      i.referencia,
      i.descripcion,
      i.disponible,
      i.buffer,
      Math.round(i.penetracion * 100),
      i.aReprogramar,
      i.tallasAgotadas.join(" "),
      i.stockOtrasBodegas,
    ]
      .map(esc)
      .join(";")
  );
  return "﻿" + [header.map(esc).join(";"), ...lines].join("\n");
}
