// Todo lo que habla con treg pasa por acá, y solo en el servidor.
// La cuenta de treg NO es la del dueño del proyecto: es la de la cuenta vinculada
// mediante el secreto TREG_TOKEN (un token de agente creado con `treg org agent-new`
// en esa otra cuenta). El token nunca llega al navegador ni vive en el código.
import { createServerFn } from "@tanstack/react-start";
import { analizarTelefono, paisPorIso } from "./paises";
import { motivoExclusion } from "./perfil";

const TREG_BASE = "https://treg.to";
/** Tope de gasto por llamada (USD). treg rechaza sin cobrar si la llamada costaría más. */
const MAX_COSTO_BUSQUEDA_USD = 0.05;
const MAX_COSTO_WEB_USD = 0.01;

export interface EstadoTreg {
  configurado: boolean; // existe TREG_TOKEN en el servidor
  conectado: boolean; // treg aceptó el token
  requiereClave: boolean; // CRM_ACCESS_KEY está configurada
  claveOk: boolean; // la clave enviada coincide (o no se requiere)
  email: string | null;
  equipo: string | null;
  saldo: number | null; // USD
  detalle?: string;
}

export interface LeadEncontrado {
  placeId: string | null;
  nombre: string;
  categoria: string | null;
  direccion: string | null;
  ciudad: string | null;
  pais: string;
  telefono: string | null;
  tipoTel: string | null;
  wa: string | null;
  web: string | null;
  rating: number | null;
  resenas: number | null;
  maps: string | null;
  busqueda: string;
}

function config() {
  return {
    token: (process.env.TREG_TOKEN || process.env.TREG_API_KEY || "").trim(),
    org: (process.env.TREG_ORG || "").trim(),
    claveAcceso: (process.env.CRM_ACCESS_KEY || "").trim(),
  };
}

function validarClave(clave?: string) {
  const { claveAcceso } = config();
  if (claveAcceso && (clave || "").trim() !== claveAcceso) {
    throw new Error("Clave de acceso del CRM incorrecta. Ingrésala en Ajustes para poder buscar.");
  }
}

function cabeceras(extra: Record<string, string> = {}): Record<string, string> {
  const { token, org } = config();
  const h: Record<string, string> = {
    "X-Treg-Token": token,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra,
  };
  if (org) h["X-Treg-Org"] = org;
  return h;
}

/** Busca un valor por nombre de clave en un objeto anidado (la respuesta de /home no tiene esquema fijo). */
function buscarClave(obj: unknown, claves: string[], prof = 0): unknown {
  if (!obj || typeof obj !== "object" || prof > 4) return undefined;
  const o = obj as Record<string, unknown>;
  for (const k of claves) if (o[k] != null && typeof o[k] !== "object") return o[k];
  for (const v of Object.values(o)) {
    const r = buscarClave(v, claves, prof + 1);
    if (r !== undefined) return r;
  }
  return undefined;
}

function leerSaldo(home: unknown): number | null {
  const micro = buscarClave(home, ["balance_micro", "available_micro"]);
  if (typeof micro === "number") return micro / 1e6;
  const usd = buscarClave(home, ["balance_usd", "balance"]);
  if (typeof usd === "number") return usd;
  if (typeof usd === "string" && !isNaN(Number(usd))) return Number(usd);
  return null;
}

function leerEquipo(home: unknown): string | null {
  if (home && typeof home === "object") {
    const o = home as Record<string, unknown>;
    for (const k of ["team", "org", "organization"]) {
      const t = o[k];
      if (typeof t === "string") return t;
      if (t && typeof t === "object") {
        const n = (t as Record<string, unknown>).name ?? (t as Record<string, unknown>).slug;
        if (typeof n === "string") return n;
      }
    }
  }
  return null;
}

async function errorDeTreg(r: Response): Promise<string> {
  let cuerpo: Record<string, unknown> = {};
  try {
    cuerpo = (await r.json()) as Record<string, unknown>;
  } catch {
    /* sin JSON */
  }
  const msg = String(cuerpo.message || cuerpo.detail || cuerpo.error || "").slice(0, 240);
  if (r.status === 401) return "El token de treg no es válido o fue revocado. Revisa el secreto TREG_TOKEN.";
  if (r.status === 402) return "La cuenta de treg vinculada no tiene saldo suficiente. Hay que recargarla en treg.to.";
  if (r.status === 403) return `treg rechazó la llamada (403)${msg ? ": " + msg : ""}.`;
  if (r.status === 429) return "treg está ocupado en este momento. Intenta de nuevo en unos segundos.";
  return `treg respondió ${r.status}${msg ? ": " + msg : ""}`;
}

/** ¿Está treg conectado con la cuenta vinculada? Devuelve correo, equipo y saldo. */
export const estadoTregFn = createServerFn({ method: "POST" })
  .validator((data: { clave?: string }) => data ?? {})
  .handler(async ({ data }): Promise<EstadoTreg> => {
    const { token, claveAcceso } = config();
    const requiereClave = !!claveAcceso;
    const claveOk = !requiereClave || (data.clave || "").trim() === claveAcceso;
    const base: EstadoTreg = {
      configurado: !!token,
      conectado: false,
      requiereClave,
      claveOk,
      email: null,
      equipo: null,
      saldo: null,
    };
    if (!token) return { ...base, detalle: "Falta el secreto TREG_TOKEN en el servidor." };
    try {
      const r = await fetch(`${TREG_BASE}/home`, { headers: cabeceras() });
      if (!r.ok) return { ...base, detalle: await errorDeTreg(r) };
      const home = (await r.json()) as unknown;
      const email = buscarClave(home, ["email"]);
      return {
        ...base,
        conectado: true,
        email: typeof email === "string" ? email : null,
        equipo: leerEquipo(home),
        saldo: leerSaldo(home),
      };
    } catch (e) {
      return { ...base, detalle: `No se pudo contactar a treg: ${String(e).slice(0, 200)}` };
    }
  });

// Convierte una fila de Google Maps (venga del proveedor que venga) en un lead.
function aLead(
  p: Record<string, any>,
  { pais, busqueda, rubro }: { pais: string; busqueda: string; rubro: string },
): LeadEncontrado {
  const ai = p.address_info || {};
  const tel = analizarTelefono(
    p.phone || p.phone_number || p.phoneNumber || p.international_phone_number,
    pais,
  );
  const web: string | null = p.url || p.website || p.site || null;
  const rating = typeof p.rating === "object" ? p.rating?.value : p.rating;
  const resenas =
    typeof p.rating === "object"
      ? p.rating?.votes_count
      : (p.reviews ?? p.reviews_count ?? p.user_ratings_total);
  const placeId: string | null = p.place_id || p.placeId || p.cid || null;
  return {
    placeId: placeId ? String(placeId) : null,
    nombre: String(p.title || p.name || "").trim(),
    categoria: p.category || p.type || rubro || null,
    direccion: p.address || p.snippet || p.formatted_address || null,
    ciudad: ai.city || null,
    pais,
    telefono: tel.telefono,
    tipoTel: tel.tipo,
    wa: tel.wa,
    web: web && !/google\.com\/maps/.test(web) ? web : null,
    rating: rating != null && !isNaN(Number(rating)) ? Number(rating) : null,
    resenas: resenas != null && !isNaN(Number(resenas)) ? Number(resenas) : null,
    maps:
      placeId && /^ChIJ/.test(String(placeId))
        ? `https://www.google.com/maps/place/?q=place_id:${placeId}`
        : p.cid
          ? `https://maps.google.com/?cid=${p.cid}`
          : null,
    busqueda,
  };
}

/**
 * Busca negocios en Google Maps con treg (hasta 100 por búsqueda, ≈ US$ 0,0014).
 * rubro: "tiendas de ropa" · zona: "Chapinero, Bogotá" · pais: "co"
 */
export const buscarEnMapsFn = createServerFn({ method: "POST" })
  .validator((data: { rubro: string; zona: string; pais: string; clave?: string }) => data)
  .handler(async ({ data }) => {
    validarClave(data.clave);
    if (!config().token) throw new Error("treg no está conectado: falta el secreto TREG_TOKEN.");
    const P = paisPorIso(data.pais);
    if (!P) throw new Error(`País no soportado: ${data.pais}`);
    const rubro = (data.rubro || "").trim().slice(0, 120);
    const zona = (data.zona || "").trim().slice(0, 120);
    if (!rubro || !zona) throw new Error("Falta el tipo de negocio o la zona.");
    const busqueda = `${rubro} en ${zona}`;

    const r = await fetch(`${TREG_BASE}/call/treg.google.serp.maps`, {
      method: "POST",
      headers: cabeceras({ "X-Treg-Route-Max-Cost": String(MAX_COSTO_BUSQUEDA_USD) }),
      body: JSON.stringify({ q: busqueda, country: P.iso, language: P.idioma }),
    });
    if (!r.ok) throw new Error(await errorDeTreg(r));
    const res = (await r.json()) as Record<string, any>;
    const places: Record<string, any>[] = res?.output?.places || [];
    const todos = places
      .map((p) => aLead(p, { pais: P.iso, busqueda, rubro }))
      .filter((l) => l.nombre);
    // Solo entran emprendimientos que pueden ser clientes mayoristas: fuera grandes
    // marcas, cadenas, centros comerciales y fábricas.
    const excluidos = todos
      .map((l) => ({ nombre: l.nombre, motivo: motivoExclusion(l) }))
      .filter((x): x is { nombre: string; motivo: string } => !!x.motivo);
    const leads = todos.filter((l) => !motivoExclusion(l));
    const costoMicro = Number(r.headers.get("X-Treg-Cost-Micro") ?? res?._treg?.charged_micro ?? 0);
    return {
      busqueda,
      leads,
      excluidos,
      costoUsd: (isNaN(costoMicro) ? 0 : costoMicro) / 1e6,
      servidoPor: r.headers.get("X-Treg-Served-By") || res?._treg?.served_by || null,
      callId: r.headers.get("X-Treg-Call-Id") || null,
    };
  });

// ─── Correo de contacto desde la web del negocio ─────────────────────
const GRATIS = /^(gmail|hotmail|outlook|yahoo|icloud|live|msn)\.[a-z.]+$/i;
const BASURA =
  /\.(png|jpe?g|gif|webp|svg|css|js)$|sentry|wixpress|example\.|domain\.com|shopify|godaddy|cloudflare|u00|^(you|your|name|email|usuario|tucorreo|correo)@/i;
export const REDES_SOCIALES =
  /instagram|facebook|linktr\.ee|wa\.me|whatsapp|tiktok|beacons|wixsite|business\.site|google\./i;

const dominio = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function sacarCorreos(html: string, host: string): string[] {
  const txt = html.replace(/&#0*64;|&commat;|\[at\]|\(at\)/gi, "@").replace(/%40/g, "@");
  const todos = new Set(
    (txt.match(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) || []).map((e) =>
      e.toLowerCase().replace(/^u003e/, ""),
    ),
  );
  const buenos = [...todos].filter((e) => !BASURA.test(e) && e.split("@")[1].includes("."));
  const propios = buenos.filter((e) => {
    const d = e.split("@")[1];
    return (
      host.endsWith(d) ||
      d.endsWith(host.split(".").slice(-2).join(".")) ||
      host.includes(d.split(".")[0])
    );
  });
  const gratis = buenos.filter((e) => GRATIS.test(e.split("@")[1]));
  const orden = (e: string) => {
    const u = e.split("@")[0];
    return /^(info|contacto|ventas|hola|servicio|cliente|atencion|comercial|tienda|hello)/.test(u)
      ? 0
      : /^(admin|soporte|ayuda)/.test(u)
        ? 1
        : 2;
  };
  return [...propios, ...gratis.filter((e) => !propios.includes(e))].sort(
    (a, b) => orden(a) - orden(b),
  );
}

const esShopify = (html: string) =>
  /cdn\.shopify\.com|Shopify\.theme|myshopify\.com|shopify-section|\/\/shopify\./i.test(html);

function linkContacto(html: string, base: string): string | null {
  const re = /href=["']([^"'#]*(?:contact|contacto|nosotros|quienes|about|ayuda|soporte)[^"']*)["']/gi;
  for (let m; (m = re.exec(html)); ) {
    try {
      const u = new URL(m[1], base);
      if (dominio(u.href) === dominio(base) && !/\.(jpg|png|css|js)/i.test(u.pathname)) return u.href;
    } catch {
      /* link inválido */
    }
  }
  return null;
}

async function leerPagina(url: string): Promise<{ html: string; url: string; costoMicro: number } | null> {
  const r = await fetch(`${TREG_BASE}/call/crawl4ai.web.scrape`, {
    method: "POST",
    headers: cabeceras({ "X-Treg-Route-Max-Cost": String(MAX_COSTO_WEB_USD) }),
    body: JSON.stringify({ url, format: "html", timeout: 30 }),
  });
  const costoMicro = Number(r.headers.get("X-Treg-Cost-Micro") || 0) || 0;
  if (!r.ok) {
    if (r.status === 401 || r.status === 402) throw new Error(await errorDeTreg(r));
    return null;
  }
  const res = (await r.json().catch(() => null)) as Record<string, any> | null;
  const d = res?.data;
  return d?.html ? { html: String(d.html), url: d.final_url || url, costoMicro } : null;
}

/** Lee la web del negocio, saca el correo de contacto publicado y detecta si es Shopify (≈ US$ 0,00025 por página). */
export const buscarCorreoWebFn = createServerFn({ method: "POST" })
  .validator((data: { url: string; clave?: string }) => data)
  .handler(async ({ data }) => {
    validarClave(data.clave);
    if (!config().token) throw new Error("treg no está conectado: falta el secreto TREG_TOKEN.");
    const url = String(data.url || "").trim();
    if (!/^https?:\/\//i.test(url) || REDES_SOCIALES.test(dominio(url))) {
      return { ok: false, correo: null, shopify: false, costoUsd: 0, motivo: "Sin web propia" };
    }
    let costoMicro = 0;
    const a = await leerPagina(url);
    if (!a) return { ok: false, correo: null, shopify: false, costoUsd: 0, motivo: "La web no cargó" };
    costoMicro += a.costoMicro;
    const host = dominio(a.url);
    let correos = sacarCorreos(a.html, host);
    const shopify = esShopify(a.html);
    if (!correos.length) {
      const c = linkContacto(a.html, a.url);
      if (c) {
        const b = await leerPagina(c);
        if (b) {
          costoMicro += b.costoMicro;
          correos = sacarCorreos(b.html, host);
        }
      }
    }
    return { ok: true, correo: correos[0] || null, shopify, costoUsd: costoMicro / 1e6, motivo: null };
  });
