// Perfil del cliente ideal: emprendimientos que revenden marcas (boutiques, tiendas
// multimarca, almacenes de barrio) y que pueden comprarle a Truccos al por mayor.
// Se excluyen las grandes marcas de moda, las cadenas, los grandes almacenes y los
// centros comerciales: venden lo suyo y no compran a mayoristas.

type Perfilable = {
  nombre: string;
  categoria: string | null;
  web: string | null;
  resenas: number | null;
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Marcas y cadenas grandes (Colombia e internacionales). Se comparan como palabra
// completa contra el nombre y contra el dominio de la web.
const GRANDES_MARCAS = [
  "zara", "h&m", "hm", "mango", "bershka", "pull&bear", "pull and bear", "pull & bear", "stradivarius",
  "massimo dutti", "oysho", "forever 21", "uniqlo", "shein", "gap", "old navy", "aeropostale",
  "american eagle", "aerie", "abercrombie", "hollister", "levi's", "levis", "diesel", "tommy hilfiger",
  "tommy", "calvin klein", "lacoste", "ralph lauren", "polo ralph lauren", "guess", "esprit", "benetton",
  "nike", "adidas", "puma", "reebok", "new balance", "under armour", "skechers", "converse", "vans",
  "falabella", "exito", "almacenes exito", "alkosto", "la 14", "flamingo", "jumbo", "ripley", "renner",
  "arturo calle", "studio f", "studiof", "ela", "koaj", "gef", "punto blanco", "pat primo",
  "patprimo", "americanino", "chevignon", "naf naf", "offcorss", "baby fresh", "mattelsa", "totto",
  "velez", "bosi", "leonisa", "lili pink", "carmel", "seven seven", "ostu", "rifle", "facol",
  "spring step", "fuera de serie", "mercedes campuzano", "onof", "kosiuko", "fds",
  "dim", "tiendadim", "fruta fresca", "frutafresca", "bybla", "girbaud", "pilatos",
  "nautica", "superdry", "desigual", "victoria's secret", "victorias secret", "estudio f",
];

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RE_MARCAS = new RegExp(
  `(^|[^a-z0-9])(${GRANDES_MARCAS.map((m) => escapar(sinTildes(m))).join("|")})($|[^a-z0-9])`,
  "i",
);

// Categorías y nombres que no son tiendas que revendan marcas.
const RE_CATEGORIA_EXCLUIDA =
  /centro comercial|grandes almacenes|hipermercado|supermercado|tienda por departamentos|shopping/i;
const RE_NOMBRE_EXCLUIDO = /centro comercial|^c\.?\s?c\.?\s|\bmall\b|\bplaza\b|\boutlet de fabrica\b/i;

// Más de este número de reseñas en Google Maps casi siempre es una cadena o un lugar masivo.
export const MAX_RESENAS_EMPRENDIMIENTO = 1000;

const dominioDe = (u: string | null) => {
  if (!u) return "";
  try {
    return new URL(/^https?:/i.test(u) ? u : "https://" + u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const REDES = /instagram|facebook|linktr\.ee|wa\.(me|link)|whatsapp|tiktok|beacons|wixsite|business\.site/i;

/** Devuelve por qué el lead NO es un cliente mayorista potencial, o null si sí lo es. */
export function motivoExclusion(l: Perfilable): string | null {
  const nombre = sinTildes(l.nombre || "");
  const categoria = sinTildes(l.categoria || "");
  if (RE_CATEGORIA_EXCLUIDA.test(categoria) || RE_NOMBRE_EXCLUIDO.test(nombre)) return "Centro comercial o almacén grande";
  const dom = dominioDe(l.web);
  const domBase = REDES.test(dom) ? "" : dom.split(".")[0].replace(/-/g, " ");
  const m = nombre.match(RE_MARCAS) || (domBase ? domBase.match(RE_MARCAS) : null);
  if (m) return `Gran marca o cadena (${m[2]})`;
  if ((l.resenas || 0) > MAX_RESENAS_EMPRENDIMIENTO) return `Negocio masivo (${l.resenas} reseñas)`;
  if (/fabrica|fabricante|confeccion|textil/.test(categoria + " " + nombre) && !esRevendedor(l))
    return "Fábrica o confección (competencia, no revende)";
  return null;
}

export const esClienteObjetivo = (l: Perfilable) => motivoExclusion(l) === null;

/** Señales de que el negocio revende marcas de otros o compra al por mayor. */
export function esRevendedor(l: Perfilable): boolean {
  const t = sinTildes(`${l.nombre} ${l.categoria || ""}`);
  return /multimarca|multi marca|multimoda|marcas|boutique|bodega|almacen|por mayor|mayorista|distribui|surtido|variedad|outlet/.test(t);
}
