// Países soportados: código ISO, prefijo telefónico, idioma de búsqueda
// y una regla para saber si un número es celular (WhatsApp) o fijo.
// La regla mira los dígitos que vienen DESPUÉS del prefijo del país.
// 'movil' = celular · 'fijo' = línea fija · '?' = no se puede saber solo con el número.

export type TipoTel = "movil" | "fijo" | "?";

export interface Pais {
  iso: string;
  nombre: string;
  cc: string;
  idioma: string;
  tipo: (nacional: string) => TipoTel;
  waInsert9?: boolean;
}

export const PAISES: Pais[] = [
  { iso: "co", nombre: "Colombia", cc: "57", idioma: "es", tipo: (n) => (n[0] === "3" ? "movil" : "fijo") },
  { iso: "ec", nombre: "Ecuador", cc: "593", idioma: "es", tipo: (n) => (n[0] === "9" ? "movil" : "fijo") },
  { iso: "pe", nombre: "Perú", cc: "51", idioma: "es", tipo: (n) => (n[0] === "9" ? "movil" : "fijo") },
  { iso: "pa", nombre: "Panamá", cc: "507", idioma: "es", tipo: (n) => (n[0] === "6" ? "movil" : "fijo") },
  { iso: "cr", nombre: "Costa Rica", cc: "506", idioma: "es", tipo: (n) => (/^[5678]/.test(n) ? "movil" : "fijo") },
  { iso: "ve", nombre: "Venezuela", cc: "58", idioma: "es", tipo: (n) => (n[0] === "4" ? "movil" : "fijo") },
  { iso: "cl", nombre: "Chile", cc: "56", idioma: "es", tipo: (n) => (n[0] === "9" ? "movil" : "fijo") },
  { iso: "mx", nombre: "México", cc: "52", idioma: "es", tipo: () => "?" },
  { iso: "gt", nombre: "Guatemala", cc: "502", idioma: "es", tipo: (n) => (/^[345]/.test(n) ? "movil" : "fijo") },
  { iso: "sv", nombre: "El Salvador", cc: "503", idioma: "es", tipo: (n) => (/^[67]/.test(n) ? "movil" : "fijo") },
  { iso: "hn", nombre: "Honduras", cc: "504", idioma: "es", tipo: (n) => (/^[389]/.test(n) ? "movil" : "fijo") },
  { iso: "do", nombre: "República Dominicana", cc: "1", idioma: "es", tipo: () => "?" },
  { iso: "bo", nombre: "Bolivia", cc: "591", idioma: "es", tipo: (n) => (/^[67]/.test(n) ? "movil" : "fijo") },
  { iso: "py", nombre: "Paraguay", cc: "595", idioma: "es", tipo: (n) => (n[0] === "9" ? "movil" : "fijo") },
  { iso: "uy", nombre: "Uruguay", cc: "598", idioma: "es", tipo: (n) => (n[0] === "9" ? "movil" : "fijo") },
  { iso: "ar", nombre: "Argentina", cc: "54", idioma: "es", tipo: (n) => (n[0] === "9" ? "movil" : "?"), waInsert9: true },
  { iso: "es", nombre: "España", cc: "34", idioma: "es", tipo: (n) => (/^[67]/.test(n) ? "movil" : "fijo") },
  { iso: "br", nombre: "Brasil", cc: "55", idioma: "pt", tipo: (n) => (n.length === 11 && n[2] === "9" ? "movil" : "fijo") },
  { iso: "us", nombre: "Estados Unidos", cc: "1", idioma: "en", tipo: () => "?" },
];

export const paisPorIso = (iso?: string | null): Pais | null =>
  PAISES.find((p) => p.iso === String(iso || "").toLowerCase()) || null;

// Busca el país por el prefijo del número (el más largo que calce).
function paisPorNumero(digitos: string, isoPreferido?: string | null): Pais | null {
  const pref = paisPorIso(isoPreferido);
  if (pref && digitos.startsWith(pref.cc)) return pref;
  return [...PAISES].sort((a, b) => b.cc.length - a.cc.length).find((p) => digitos.startsWith(p.cc)) || null;
}

/**
 * Normaliza un teléfono de Google Maps.
 * Devuelve { telefono: '+573001234567', tipo: 'movil'|'fijo'|'?', wa: '573001234567' | null }
 */
export function analizarTelefono(
  crudo: unknown,
  isoPais?: string | null,
): { telefono: string | null; tipo: TipoTel | null; wa: string | null } {
  if (!crudo) return { telefono: null, tipo: null, wa: null };
  let d = String(crudo).replace(/[^\d+]/g, "");
  if (!d.replace(/\D/g, "")) return { telefono: null, tipo: null, wa: null };
  const pais = paisPorIso(isoPais);
  if (!d.startsWith("+")) {
    // Número local: le quitamos el 0 de adelante y le ponemos el prefijo del país.
    d = d.replace(/^0+/, "");
    if (pais) d = pais.cc + d;
  }
  d = d.replace(/\D/g, "");
  const p = paisPorNumero(d, isoPais);
  if (!p) return { telefono: "+" + d, tipo: "?", wa: d };
  const nacional = d.slice(p.cc.length);
  const tipo = p.tipo(nacional);
  let wa: string | null = tipo === "fijo" ? null : d;
  // En Argentina WhatsApp necesita el 9 después del 54.
  if (p.waInsert9 && wa && nacional[0] !== "9") wa = p.cc + "9" + nacional.replace(/^15/, "");
  return { telefono: "+" + d, tipo, wa };
}
