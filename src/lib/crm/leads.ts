// Base de datos del CRM en Supabase (tablas crm_leads, crm_busquedas, crm_ajustes).
// Portado de prospector-crm: mismas etapas, prioridad automática y reglas de seguimiento.
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { LeadEncontrado } from "./treg";
import { esRevendedor } from "./perfil";

type LeadDb = Database["public"]["Tables"]["crm_leads"]["Row"];
type LeadDbInsert = Database["public"]["Tables"]["crm_leads"]["Insert"];
type LeadDbUpdate = Database["public"]["Tables"]["crm_leads"]["Update"];

export type EtapaId = "nuevo" | "contactado" | "reunion" | "cliente" | "descartado";

export const ETAPAS: { id: EtapaId; nombre: string; hex: string; bg: string }[] = [
  { id: "nuevo", nombre: "Nuevo", hex: "#64748b", bg: "rgba(100,116,139,.10)" },
  { id: "contactado", nombre: "Contactado", hex: "#2563eb", bg: "rgba(37,99,235,.09)" },
  { id: "reunion", nombre: "Reunión agendada", hex: "#c27c0e", bg: "rgba(217,140,20,.11)" },
  { id: "cliente", nombre: "Cliente", hex: "#0f9d6e", bg: "rgba(15,157,110,.10)" },
  { id: "descartado", nombre: "Sin interés", hex: "#be3455", bg: "rgba(190,52,85,.08)" },
];
export const etapaPorId = (id: string) => ETAPAS.find((e) => e.id === id) ?? ETAPAS[0];

export interface Lead {
  id: string;
  placeId: string | null;
  nombre: string;
  categoria: string | null;
  direccion: string | null;
  ciudad: string | null;
  pais: string | null;
  telefono: string | null;
  tipoTel: string | null;
  wa: string | null;
  web: string | null;
  email: string | null;
  rating: number | null;
  resenas: number | null;
  maps: string | null;
  busqueda: string | null;
  etapa: EtapaId;
  notas: string;
  venta: number | null;
  prioridad: number;
  creado: number;
  contactado: number | null;
  seguimiento: number | null;
  cerrado: number | null;
  ultimo: number;
}

export interface Busqueda {
  id: string;
  fecha: number;
  busqueda: string;
  encontrados: number;
  agregados: number;
  repetidos: number;
  costoUsd: number;
  servidoPor: string | null;
}

export interface Ajustes {
  negocio: string;
  pais: string;
  diasSeguimiento: number;
  mensaje: string;
  emailApp: "gmail" | "mailto";
  emailRemitente: string;
  emailAsunto: string;
  emailMensaje: string;
}

export const AJUSTES_BASE: Ajustes = {
  negocio: "Truccos",
  pais: "co",
  diasSeguimiento: 3,
  mensaje:
    "Hola, ¿cómo están? Soy de {negocio}, fabricamos jeans y ropa en Colombia. Vi {nombre} en Google Maps y les quería preguntar: ¿manejan proveedores de jean al por mayor?",
  emailApp: "gmail",
  emailRemitente: "",
  emailAsunto: "Jeans al por mayor para {nombre}",
  emailMensaje:
    "Hola, ¿cómo están?\n\nSoy de {negocio}. Fabricamos jeans y ropa en Colombia y vendemos al por mayor a tiendas como {nombre}.\n\nQuería preguntarles: ¿quién se encarga de las compras de la tienda? Con gusto les comparto nuestro catálogo y precios mayoristas.\n\nSaludos,",
};

const ms = (t: string | null | undefined) => (t ? new Date(t).getTime() : null);
const iso = (t: number | null | undefined) => (t ? new Date(t).toISOString() : null);

function fromDb(r: LeadDb): Lead {
  return {
    id: r.id,
    placeId: r.place_id,
    nombre: r.nombre,
    categoria: r.categoria,
    direccion: r.direccion,
    ciudad: r.ciudad,
    pais: r.pais,
    telefono: r.telefono,
    tipoTel: r.tipo_tel,
    wa: r.wa,
    web: r.web,
    email: r.email,
    rating: r.rating != null ? Number(r.rating) : null,
    resenas: r.resenas,
    maps: r.maps,
    busqueda: r.busqueda,
    etapa: (r.etapa as EtapaId) || "nuevo",
    notas: r.notas || "",
    venta: r.venta != null ? Number(r.venta) : null,
    prioridad: prioridad({
      tipoTel: r.tipo_tel,
      telefono: r.telefono,
      resenas: r.resenas,
      rating: r.rating != null ? Number(r.rating) : null,
      web: r.web,
      email: r.email,
      nombre: r.nombre,
      categoria: r.categoria,
    }),
    creado: ms(r.created_at) ?? Date.now(),
    contactado: ms(r.contactado_at),
    seguimiento: ms(r.seguimiento_at),
    cerrado: ms(r.cerrado_at),
    ultimo: ms(r.updated_at) ?? Date.now(),
  };
}

// Prioridad automática: qué tan fácil es contactarlo y qué tan activo está el negocio.
export function prioridad(
  l: Pick<Lead, "tipoTel" | "telefono" | "resenas" | "rating" | "web" | "email"> &
    Partial<Pick<Lead, "nombre" | "categoria">>,
): number {
  let p = 0;
  if (l.tipoTel === "movil") p += 40;
  else if (l.tipoTel === "?") p += 25;
  else if (l.telefono) p += 12;
  // Buscamos emprendimientos activos, no negocios masivos: el punto ideal está entre
  // 10 y 300 reseñas; con muchas más suele ser una cadena.
  const r = l.resenas || 0;
  p += r > 1000 ? 0 : r > 300 ? 8 : r >= 10 ? 15 : r > 0 ? 8 : 4;
  if ((l.rating || 0) >= 4.3) p += 10;
  else if ((l.rating || 0) >= 3.8) p += 5;
  if (l.web) p += 10;
  if (l.email) p += 5;
  // Revende marcas de otros (multimarca, boutique, bodega, mayorista): cliente ideal.
  if (esRevendedor({ nombre: l.nombre || "", categoria: l.categoria ?? null, web: l.web, resenas: l.resenas }))
    p += 20;
  return Math.min(100, p);
}

const clave = (l: { placeId: string | null; telefono: string | null; nombre: string; direccion: string | null }) =>
  l.placeId || (l.telefono ? "tel:" + l.telefono : "n:" + (l.nombre + "|" + (l.direccion || "")).toLowerCase());

// ─── Lectura ─────────────────────────────────────────────────────────
export async function cargarLeads(): Promise<Lead[]> {
  const out: Lead[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from("crm_leads")
      .select("*")
      .order("created_at", { ascending: true })
      .range(from, from + page - 1);
    if (error) throw error;
    out.push(...(data ?? []).map(fromDb));
    if (!data || data.length < page) break;
  }
  return out;
}

export async function cargarBusquedas(): Promise<Busqueda[]> {
  const { data, error } = await supabase
    .from("crm_busquedas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((b) => ({
    id: b.id,
    fecha: ms(b.created_at) ?? Date.now(),
    busqueda: b.busqueda,
    encontrados: b.encontrados,
    agregados: b.agregados,
    repetidos: b.repetidos,
    costoUsd: Number(b.costo_usd) || 0,
    servidoPor: b.servido_por,
  }));
}

export async function cargarAjustes(): Promise<Ajustes> {
  const { data } = await supabase.from("crm_ajustes").select("datos").eq("id", 1).maybeSingle();
  return { ...AJUSTES_BASE, ...((data?.datos as Partial<Ajustes>) || {}) };
}

export async function guardarAjustes(a: Ajustes): Promise<Ajustes> {
  const limpio: Ajustes = {
    negocio: a.negocio.slice(0, 80),
    pais: a.pais,
    diasSeguimiento: Math.max(1, Math.min(60, Math.round(Number(a.diasSeguimiento) || 3))),
    mensaje: a.mensaje.slice(0, 1000),
    emailApp: a.emailApp === "mailto" ? "mailto" : "gmail",
    emailRemitente: a.emailRemitente.trim().slice(0, 120),
    emailAsunto: a.emailAsunto.slice(0, 200),
    emailMensaje: a.emailMensaje.slice(0, 3000),
  };
  const { error } = await supabase
    .from("crm_ajustes")
    .upsert({ id: 1, datos: limpio as unknown as Database["public"]["Tables"]["crm_ajustes"]["Insert"]["datos"], updated_at: new Date().toISOString() });
  if (error) throw error;
  return limpio;
}

// ─── Escritura ───────────────────────────────────────────────────────
/** Agrega los leads de una búsqueda sin duplicar (por place_id, teléfono o nombre+dirección). */
export async function agregarLeads(
  existentes: Lead[],
  nuevos: (Omit<LeadEncontrado, "busqueda"> & { busqueda: string; email?: string | null })[],
  meta?: { busqueda: string; costoUsd: number; servidoPor: string | null; callId: string | null },
) {
  const ya = new Set(existentes.map(clave));
  const tels = new Set(existentes.map((l) => l.telefono).filter(Boolean));
  const filas: LeadDbInsert[] = [];
  let repetidos = 0;
  for (const n of nuevos) {
    const k = clave({ placeId: n.placeId, telefono: n.telefono, nombre: n.nombre, direccion: n.direccion });
    if (ya.has(k) || (n.telefono && tels.has(n.telefono))) {
      repetidos++;
      continue;
    }
    ya.add(k);
    if (n.telefono) tels.add(n.telefono);
    filas.push({
      place_id: n.placeId,
      nombre: n.nombre,
      categoria: n.categoria,
      direccion: n.direccion,
      ciudad: n.ciudad,
      pais: n.pais,
      telefono: n.telefono,
      tipo_tel: n.tipoTel,
      wa: n.wa,
      web: n.web,
      email: n.email ?? null,
      rating: n.rating,
      resenas: n.resenas,
      maps: n.maps,
      busqueda: n.busqueda,
      etapa: "nuevo",
      prioridad: prioridad({ ...n, email: n.email ?? null }),
    });
  }
  let insertados: Lead[] = [];
  for (let i = 0; i < filas.length; i += 500) {
    const { data, error } = await supabase.from("crm_leads").insert(filas.slice(i, i + 500)).select("*");
    if (error) throw error;
    insertados = insertados.concat((data ?? []).map(fromDb));
  }
  if (meta) {
    await supabase.from("crm_busquedas").insert({
      busqueda: meta.busqueda,
      encontrados: nuevos.length,
      agregados: insertados.length,
      repetidos,
      costo_usd: meta.costoUsd,
      servido_por: meta.servidoPor,
      call_id: meta.callId,
    });
  }
  return { agregados: insertados.length, repetidos, insertados };
}

export type CambiosLead = Partial<
  Pick<Lead, "etapa" | "notas" | "venta" | "email" | "web" | "telefono" | "tipoTel" | "wa" | "nombre" | "seguimiento" | "direccion">
>;

/** Cambia campos de un lead y aplica las reglas automáticas de etapas y seguimientos. */
export async function actualizarLead(l: Lead, cambios: CambiosLead, diasSeguimiento: number): Promise<Lead> {
  const ahora = Date.now();
  const n: Lead = { ...l, ...cambios };
  if (cambios.etapa) {
    if (cambios.etapa !== "nuevo" && !n.contactado) n.contactado = ahora;
    if (cambios.etapa === "nuevo") n.contactado = null;
    // Recordatorio automático: si lo contactaste, te avisa en N días si no avanzó.
    if (cambios.etapa === "contactado" && !("seguimiento" in cambios)) n.seguimiento = ahora + diasSeguimiento * 864e5;
    if (cambios.etapa === "cliente" || cambios.etapa === "descartado") n.seguimiento = null;
    n.cerrado = cambios.etapa === "cliente" ? n.cerrado || ahora : null;
    if (cambios.etapa !== "cliente") n.venta = null;
  }
  if ("telefono" in cambios || "email" in cambios || "web" in cambios) n.prioridad = prioridad(n);

  const upd: LeadDbUpdate = {
    etapa: n.etapa,
    notas: n.notas,
    venta: n.venta,
    email: n.email,
    web: n.web,
    telefono: n.telefono,
    tipo_tel: n.tipoTel,
    wa: n.wa,
    nombre: n.nombre,
    direccion: n.direccion,
    prioridad: n.prioridad,
    contactado_at: iso(n.contactado),
    seguimiento_at: iso(n.seguimiento),
    cerrado_at: iso(n.cerrado),
    updated_at: new Date(ahora).toISOString(),
  };
  const { data, error } = await supabase.from("crm_leads").update(upd).eq("id", l.id).select("*").single();
  if (error) throw error;
  return fromDb(data);
}

export async function borrarLeads(ids: string[]): Promise<number> {
  let borrados = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const { error, count } = await supabase
      .from("crm_leads")
      .delete({ count: "exact" })
      .in("id", ids.slice(i, i + 200));
    if (error) throw error;
    borrados += count ?? 0;
  }
  return borrados;
}

// ─── Utilidades de pantalla ──────────────────────────────────────────
export const DIA = 864e5;
export const inicioHoy = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const paraSeguirHoy = (l: Lead) =>
  !!l.seguimiento && l.seguimiento < inicioHoy() + DIA && l.etapa !== "cliente" && l.etapa !== "descartado";

export function rellenar(plantilla: string, l: Lead, aj: Ajustes): string {
  return (plantilla || "")
    .replaceAll("{nombre}", l.nombre)
    .replaceAll("{negocio}", aj.negocio || "")
    .replaceAll("{rubro}", (l.categoria || "").toLowerCase())
    .replaceAll("{ciudad}", l.ciudad || "");
}

export const linkWhatsApp = (l: Lead, aj: Ajustes) =>
  l.wa ? `https://wa.me/${l.wa}?text=${encodeURIComponent(rellenar(aj.mensaje, l, aj))}` : null;

/** Link que abre el correo (Gmail/Workspace o la app de correo) con asunto y mensaje listos. Lo envía la persona. */
export function linkCorreo(l: Lead, aj: Ajustes): string | null {
  if (!l.email) return null;
  const su = rellenar(aj.emailAsunto, l, aj);
  const body = rellenar(aj.emailMensaje, l, aj);
  if (aj.emailApp === "mailto")
    return `mailto:${encodeURIComponent(l.email)}?subject=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`;
  const u = new URLSearchParams({ view: "cm", fs: "1", to: l.email, su, body });
  if (aj.emailRemitente) u.set("authuser", aj.emailRemitente);
  return "https://mail.google.com/mail/?" + u.toString();
}

export function leadsACsv(leads: Lead[]): string {
  const cols: [string, (l: Lead) => unknown][] = [
    ["Negocio", (l) => l.nombre],
    ["Categoría", (l) => l.categoria],
    ["Teléfono", (l) => l.telefono],
    ["Tipo", (l) => l.tipoTel],
    ["WhatsApp", (l) => (l.wa ? "https://wa.me/" + l.wa : "")],
    ["Web", (l) => l.web],
    ["Correo", (l) => l.email],
    ["Dirección", (l) => l.direccion],
    ["Rating", (l) => l.rating],
    ["Reseñas", (l) => l.resenas],
    ["Prioridad", (l) => l.prioridad],
    ["Etapa", (l) => etapaPorId(l.etapa).nombre],
    ["Venta", (l) => l.venta],
    ["Notas", (l) => l.notas],
    ["Búsqueda", (l) => l.busqueda],
  ];
  const cell = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return "﻿" + [cols.map((c) => c[0]).join(","), ...leads.map((l) => cols.map(([, f]) => cell(f(l))).join(","))].join("\n");
}
