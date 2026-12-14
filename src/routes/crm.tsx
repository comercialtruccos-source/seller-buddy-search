import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  Download,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast, Toaster } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PAISES, analizarTelefono } from "@/lib/crm/paises";
import {
  AJUSTES_BASE,
  DIA,
  ETAPAS,
  actualizarLead,
  agregarLeads,
  borrarLeads,
  cargarAjustes,
  cargarBusquedas,
  cargarLeads,
  etapaPorId,
  guardarAjustes,
  inicioHoy,
  leadsACsv,
  linkCorreo,
  linkWhatsApp,
  paraSeguirHoy,
  type Ajustes,
  type Busqueda,
  type CambiosLead,
  type EtapaId,
  type Lead,
} from "@/lib/crm/leads";
import { esClienteObjetivo } from "@/lib/crm/perfil";
import {
  REDES_SOCIALES,
  buscarCorreoWebFn,
  buscarEnMapsFn,
  estadoTregFn,
  type EstadoTreg,
} from "@/lib/crm/treg";

export const Route = createFileRoute("/crm")({
  head: () => ({
    meta: [
      { title: "CRM de Prospección — Buscador de Referencias" },
      { name: "description", content: "Busca negocios en Google Maps con treg y gestiónalos por etapas hasta cerrar la venta." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CrmPage,
});

const CLAVE_LS = "crm_clave_acceso";
type Filtro = "all" | "hoy" | EtapaId;
type OrdenK = "nombre" | "resenas" | "prioridad" | "etapa" | "seguimiento";

const usd = (n: number) =>
  "US$ " +
  Number(n).toLocaleString("es-CO", {
    minimumFractionDigits: n > 0 && n < 1 ? 4 : 0,
    maximumFractionDigits: n > 0 && n < 1 ? 4 : 2,
  });
const cop = (n: number) => "$ " + Math.round(n).toLocaleString("es-CO");
const host = (u: string) => u.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
const fmtFecha = (t: number) => new Date(t).toLocaleDateString("es-CO", { day: "2-digit", month: "short" });
const fmtTel = (p: string) => p.replace(/^\+(\d{1,3})(\d{2,4})(\d{3})(\d{3,4})$/, "+$1 $2 $3 $4");
const hue = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};
const iniciales = (s: string) =>
  s
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "·";
const colorPrio = (p: number) => (p >= 70 ? "#0f9d6e" : p >= 45 ? "#c27c0e" : "#a6abb8");

function CrmPage() {
  const [todosLeads, setLeads] = useState<Lead[]>([]);
  // Solo se muestran los leads que tienen sitio web registrado.
  // Solo se muestran emprendimientos que pueden ser clientes mayoristas (sin grandes marcas,
  // cadenas, centros comerciales ni fábricas) y que tienen sitio web registrado.
  const leads = useMemo(
    () => todosLeads.filter((l) => !!l.web?.trim() && esClienteObjetivo(l)),
    [todosLeads],
  );
  const [busquedas, setBusquedas] = useState<Busqueda[]>([]);
  const [aj, setAj] = useState<Ajustes>(AJUSTES_BASE);
  const [treg, setTreg] = useState<EstadoTreg | null>(null);
  const [clave, setClave] = useState("");
  const [cargando, setCargando] = useState(true);
  const [errorDb, setErrorDb] = useState<string | null>(null);

  const [filtro, setFiltro] = useState<Filtro>("all");
  const [desde, setDesde] = useState("all");
  const [query, setQuery] = useState("");
  const [ordenK, setOrdenK] = useState<OrdenK>("prioridad");
  const [ordenDir, setOrdenDir] = useState(-1);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());

  const [abiertoId, setAbiertoId] = useState<string | null>(null);
  const [modal, setModal] = useState<null | "buscar" | "agregar" | "ajustes" | "conectar">(null);
  const [ventaLead, setVentaLead] = useState<Lead | null>(null);
  const [correosEnCurso, setCorreosEnCurso] = useState<string | null>(null);

  // ─── Carga ──────────────────────────────────────────────────────────
  const recargar = useCallback(async () => {
    try {
      const [l, b, a] = await Promise.all([cargarLeads(), cargarBusquedas(), cargarAjustes()]);
      setLeads(l);
      setBusquedas(b);
      setAj(a);
      setErrorDb(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
      setErrorDb(msg);
    } finally {
      setCargando(false);
    }
  }, []);

  const verificarTreg = useCallback(async (c?: string) => {
    try {
      const t = await estadoTregFn({ data: { clave: c ?? clave } });
      setTreg(t);
      return t;
    } catch (e) {
      const t: EstadoTreg = {
        configurado: false,
        conectado: false,
        requiereClave: false,
        claveOk: false,
        email: null,
        equipo: null,
        saldo: null,
        detalle: e instanceof Error ? e.message : String(e),
      };
      setTreg(t);
      return t;
    }
  }, [clave]);

  useEffect(() => {
    const c = typeof window !== "undefined" ? localStorage.getItem(CLAVE_LS) || "" : "";
    setClave(c);
    recargar();
    verificarTreg(c);
    const onFocus = () => recargar();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tregListo = !!treg?.conectado && (!treg.requiereClave || treg.claveOk);

  // ─── Derivados ──────────────────────────────────────────────────────
  const porEtapa = useMemo(() => {
    const by = Object.fromEntries(ETAPAS.map((e) => [e.id, 0])) as Record<EtapaId, number>;
    for (const l of leads) by[l.etapa] = (by[l.etapa] || 0) + 1;
    return by;
  }, [leads]);
  const hoyCount = useMemo(() => leads.filter(paraSeguirHoy).length, [leads]);

  const visibles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = leads.filter(
      (l) =>
        (filtro === "all" || (filtro === "hoy" ? paraSeguirHoy(l) : l.etapa === filtro)) &&
        (desde === "all" || l.busqueda === desde) &&
        (!q ||
          [l.nombre, l.direccion, l.categoria, l.telefono, l.web, l.email, l.notas]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
    const idx = (id: string) => ETAPAS.findIndex((e) => e.id === id);
    const val: Record<OrdenK, (l: Lead) => string | number> = {
      nombre: (l) => l.nombre.toLowerCase(),
      etapa: (l) => idx(l.etapa),
      prioridad: (l) => l.prioridad || 0,
      resenas: (l) => l.resenas || 0,
      seguimiento: (l) => l.seguimiento || 9e15,
    };
    return rows.sort((a, b) => {
      const x = val[ordenK](a);
      const y = val[ordenK](b);
      return (x > y ? 1 : x < y ? -1 : 0) * ordenDir;
    });
  }, [leads, filtro, desde, query, ordenK, ordenDir]);

  const busquedasOrigen = useMemo(
    () => [...new Set(leads.map((l) => l.busqueda).filter(Boolean) as string[])],
    [leads],
  );
  const abierto = leads.find((l) => l.id === abiertoId) || null;

  // ─── Acciones ───────────────────────────────────────────────────────
  const reemplazar = (l: Lead) => setLeads((prev) => prev.map((x) => (x.id === l.id ? l : x)));

  const patch = async (l: Lead, cambios: CambiosLead) => {
    try {
      const n = await actualizarLead(l, cambios, aj.diasSeguimiento);
      reemplazar(n);
      return n;
    } catch (e) {
      toast.error("No se pudo guardar: " + (e instanceof Error ? e.message : String(e)));
      return null;
    }
  };

  const cambiarEtapa = async (ids: string[], etapa: EtapaId) => {
    const objetivo = leads.filter((l) => ids.includes(l.id));
    for (const l of objetivo) await patch(l, { etapa });
    const nombre = etapaPorId(etapa).nombre;
    if (objetivo.length === 1) {
      const l = objetivo[0];
      toast.success(
        `${l.nombre} → ${nombre}` +
          (etapa === "contactado"
            ? ` · te recuerdo en ${aj.diasSeguimiento} día${aj.diasSeguimiento === 1 ? "" : "s"}`
            : ""),
      );
      if (etapa === "cliente") setVentaLead({ ...l, etapa });
    } else toast.success(`${objetivo.length} leads → ${nombre}`);
  };

  const alContactar = (l: Lead) => {
    if (l.etapa === "nuevo") setTimeout(() => cambiarEtapa([l.id], "contactado"), 300);
  };

  const borrarSeleccion = async () => {
    const n = seleccion.size;
    if (!confirm(`¿Borrar ${n} lead${n === 1 ? "" : "s"}? No se puede deshacer.`)) return;
    try {
      const borrados = await borrarLeads([...seleccion]);
      setSeleccion(new Set());
      await recargar();
      toast.success(`Se borraron ${borrados} leads`);
    } catch (e) {
      toast.error("No se pudo borrar: " + (e instanceof Error ? e.message : String(e)));
    }
  };

  const buscarCorreos = async (objetivo: Lead[]) => {
    const conWeb = objetivo.filter((l) => l.web && !l.email && !REDES_SOCIALES.test(host(l.web)));
    if (!conWeb.length) return toast.info("Ninguno de los seleccionados tiene web propia sin correo.");
    if (!tregListo) return setModal("conectar");
    const maxUsd = conWeb.length * 0.0005;
    if (conWeb.length > 1 && !confirm(`Revisar la web de ${conWeb.length} negocios para sacar su correo. Costo máximo aprox. ${usd(maxUsd)} del saldo de treg. ¿Seguir?`)) return;
    let conCorreo = 0;
    let gasto = 0;
    for (let i = 0; i < conWeb.length; i++) {
      const l = conWeb[i];
      setCorreosEnCurso(`${i + 1}/${conWeb.length} · ${l.nombre}`);
      try {
        const r = await buscarCorreoWebFn({ data: { url: l.web!, clave } });
        gasto += r.costoUsd;
        const cambios: CambiosLead = {};
        if (r.correo) {
          cambios.email = r.correo;
          conCorreo++;
        }
        if (r.ok && !(l.notas || "").includes("Tienda:")) {
          cambios.notas = [l.notas, r.shopify ? "Tienda: Shopify" : "Tienda: no parece Shopify"].filter(Boolean).join("\n");
        }
        if (Object.keys(cambios).length) await patch(l, cambios);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : String(e));
        break;
      }
    }
    setCorreosEnCurso(null);
    verificarTreg();
    toast.success(`Correos: ${conCorreo} de ${conWeb.length} encontrados · costó ${usd(gasto)}`);
  };

  const exportar = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([leadsACsv(visibles)], { type: "text/csv;charset=utf-8" }));
    a.download = "leads-" + new Date().toISOString().slice(0, 10) + ".csv";
    a.click();
  };

  const abrirBuscar = () => setModal(tregListo ? "buscar" : "conectar");

  const ordenarPor = (k: OrdenK) => {
    if (ordenK === k) setOrdenDir((d) => -d);
    else {
      setOrdenK(k);
      setOrdenDir(k === "nombre" || k === "etapa" || k === "seguimiento" ? 1 : -1);
    }
  };

  const toggleSel = (id: string) =>
    setSeleccion((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const todosSel = visibles.length > 0 && visibles.every((l) => seleccion.has(l.id));
  const toggleTodos = () =>
    setSeleccion((s) => {
      const n = new Set(s);
      visibles.forEach((l) => (todosSel ? n.delete(l.id) : n.add(l.id)));
      return n;
    });

  // ─── KPIs ───────────────────────────────────────────────────────────
  const semana = Date.now() - 7 * DIA;
  const nuevosSemana = leads.filter((l) => l.creado > semana).length;
  const contactados = leads.filter((l) => l.contactado).length;
  const conWa = leads.filter((l) => l.wa).length;
  const facturado = leads.filter((l) => l.etapa === "cliente").reduce((a, l) => a + (l.venta || 0), 0);
  const gastoTotal = busquedas.reduce((a, b) => a + b.costoUsd, 0);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Toaster position="top-center" richColors />

      <header className="bg-primary text-primary-foreground shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-5">
          <Link
            to="/cargar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-accent/20 hover:bg-accent/30 transition-colors"
            title="Volver a administración"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold leading-tight flex items-center gap-2">
              <Users className="h-5 w-5" />
              CRM de Prospección {aj.negocio ? `· ${aj.negocio}` : ""}
            </h1>
            <p className="text-sm text-primary-foreground/70">
              Busca negocios en Google Maps y llévalos por etapas hasta la venta
            </p>
          </div>
          <div className="flex-1" />
          <button
            onClick={() => (tregListo ? verificarTreg() : setModal("conectar"))}
            className="inline-flex items-center gap-2 rounded-xl bg-accent/20 px-3 py-2 text-xs font-semibold hover:bg-accent/30"
            title={treg?.detalle || ""}
          >
            <span
              className={`h-2 w-2 rounded-full ${tregListo ? "bg-emerald-400" : "bg-rose-400"}`}
            />
            {treg == null
              ? "Verificando treg…"
              : tregListo
                ? `treg · ${treg.email || treg.equipo || "conectado"}${treg.saldo != null ? ` · ${usd(treg.saldo)}` : ""}`
                : treg.conectado && treg.requiereClave
                  ? "treg · falta la clave"
                  : "treg sin conectar"}
          </button>
          <button
            onClick={() => setModal("ajustes")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent/20 px-3.5 py-2 text-sm font-bold hover:bg-accent/30"
          >
            <Settings className="h-4 w-4" /> Ajustes
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-4 pb-32">
        {errorDb && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <b>No se pudieron leer las tablas del CRM.</b> Aplica la migración{" "}
            <code>20261214100000_create_crm.sql</code> en Lovable Cloud. Detalle: {errorDb}
          </div>
        )}

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black tracking-tight">
              Leads <span className="text-base font-semibold text-muted-foreground">{leads.length}</span>
            </h2>
            <p className="text-sm text-muted-foreground">
              Busca negocios en Google Maps y entran solos al CRM, sin repetidos. Solo se muestran emprendimientos con sitio web que pueden
              comprarte al por mayor; las grandes marcas, cadenas y centros comerciales quedan fuera
              {todosLeads.length > leads.length ? ` (${todosLeads.length - leads.length} ocultos)` : ""}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={recargar}><RefreshCw className="h-4 w-4" />Actualizar</Btn>
            <Btn onClick={exportar}><Download className="h-4 w-4" />Exportar CSV</Btn>
            <Btn onClick={() => setModal("agregar")}><Plus className="h-4 w-4" />Lead a mano</Btn>
            <Btn primary onClick={abrirBuscar}><Search className="h-4 w-4" />Buscar leads</Btn>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Leads" value={leads.length} sub={`${nuevosSemana} nuevos esta semana · ${conWa} con WhatsApp`} />
          <Kpi
            label="Contactados"
            value={contactados}
            extra={`${leads.length ? Math.round((contactados / leads.length) * 100) : 0}%`}
            sub={`${porEtapa.nuevo || 0} esperando el primer mensaje`}
          />
          <Kpi
            label="Para seguir hoy"
            value={hoyCount}
            alert={hoyCount > 0}
            sub={hoyCount ? "Toca para verlos" : "Estás al día"}
            onClick={() => setFiltro("hoy")}
          />
          <Kpi
            label="Clientes"
            value={porEtapa.cliente || 0}
            extra={cop(facturado)}
            sub={`${porEtapa.reunion || 0} con reunión agendada`}
          />
        </div>

        {/* Embudo */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="text-sm font-bold">Embudo</div>
          <div className="text-xs text-muted-foreground">Toca una etapa para filtrar la lista.</div>
          <div className="my-3 flex h-2.5 gap-[3px] overflow-hidden rounded-full bg-muted">
            {ETAPAS.map((e) => (
              <span
                key={e.id}
                title={`${e.nombre}: ${porEtapa[e.id]}`}
                style={{ flexGrow: porEtapa[e.id] || 0.0001, background: e.hex }}
                className="h-full rounded-sm transition-all"
              />
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {ETAPAS.map((e) => (
              <button
                key={e.id}
                onClick={() => setFiltro(filtro === e.id ? "all" : e.id)}
                className={`rounded-xl px-3 py-2 text-left transition-colors ${
                  filtro === e.id ? "bg-background ring-1 ring-border shadow-sm" : "hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <span className="h-2 w-2 rounded-full" style={{ background: e.hex }} />
                  {e.nombre}
                </div>
                <div className="mt-0.5 text-xl font-black">{porEtapa[e.id]}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Tabla */}
        <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
            <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/60 p-1">
              {(
                [
                  { id: "all", n: "Todos", c: leads.length },
                  { id: "hoy", n: "Para seguir hoy", c: hoyCount, hot: hoyCount > 0 },
                  ...ETAPAS.map((e) => ({ id: e.id, n: e.nombre, c: porEtapa[e.id] })),
                ] as { id: Filtro; n: string; c: number; hot?: boolean }[]
              ).map((i) => (
                <button
                  key={i.id}
                  onClick={() => setFiltro(i.id)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    filtro === i.id ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {i.n}{" "}
                  <span className={`font-mono text-[10px] ${i.hot ? "text-amber-600" : "opacity-60"}`}>{i.c}</span>
                </button>
              ))}
            </div>
            {busquedasOrigen.length > 1 && (
              <select
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="h-8 max-w-[240px] rounded-lg border border-border bg-background px-2 text-xs"
              >
                <option value="all">Todas las búsquedas</option>
                {busquedasOrigen.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
            )}
            <div className="flex-1" />
            <label className="flex h-8 w-full sm:w-64 items-center gap-2 rounded-lg border border-border bg-background px-2 text-muted-foreground">
              <Search className="h-3.5 w-3.5" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar nombre, dirección o número"
                className="flex-1 bg-transparent text-sm text-foreground outline-none"
              />
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5 text-left">
                    <input type="checkbox" checked={todosSel} onChange={toggleTodos} aria-label="Seleccionar todo" />
                  </th>
                  <Th k="nombre" label="Negocio" ordenK={ordenK} dir={ordenDir} onClick={ordenarPor} />
                  <th className="px-3 py-2.5 text-left font-medium">Teléfono</th>
                  <th className="px-3 py-2.5 text-left font-medium">Web</th>
                  <Th k="resenas" label="Reseñas" ordenK={ordenK} dir={ordenDir} onClick={ordenarPor} />
                  <Th k="prioridad" label="Prioridad" ordenK={ordenK} dir={ordenDir} onClick={ordenarPor} />
                  <Th k="etapa" label="Etapa" ordenK={ordenK} dir={ordenDir} onClick={ordenarPor} />
                  <Th k="seguimiento" label="Seguimiento" ordenK={ordenK} dir={ordenDir} onClick={ordenarPor} />
                  <th className="w-28 px-3 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {cargando ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-muted-foreground">
                      <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" />
                      Cargando leads…
                    </td>
                  </tr>
                ) : visibles.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-muted-foreground">
                      {leads.length ? (
                        <>
                          <b className="block text-foreground">Nada por acá</b>Prueba con otro filtro o búsqueda.
                        </>
                      ) : (
                        <>
                          <b className="block text-base text-foreground">Todavía no hay leads</b>
                          Haz tu primera búsqueda: elige un tipo de negocio y una zona, y en 20 segundos tienes la lista.
                          <div className="mt-4">
                            <Btn primary onClick={abrirBuscar}><Search className="h-4 w-4" />Buscar mis primeros leads</Btn>
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                ) : (
                  visibles.map((l) => (
                    <FilaLead
                      key={l.id}
                      l={l}
                      aj={aj}
                      sel={seleccion.has(l.id)}
                      onSel={() => toggleSel(l.id)}
                      onAbrir={() => setAbiertoId(l.id)}
                      onEtapa={(e) => cambiarEtapa([l.id], e)}
                      onContactar={() => alContactar(l)}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span>{visibles.length} de {leads.length} leads</span>
            <span>Se guarda en la base de datos de la app</span>
          </div>
        </div>

        {/* Historial de búsquedas */}
        {busquedas.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="mb-2 text-sm font-bold">Búsquedas hechas</div>
            <table className="w-full text-xs">
              <tbody>
                {busquedas.slice(0, 8).map((b) => (
                  <tr key={b.id} className="border-b border-border/60">
                    <td className="py-1.5 pr-2 text-muted-foreground">{fmtFecha(b.fecha)}</td>
                    <td className="py-1.5 pr-2 font-medium">{b.busqueda}</td>
                    <td className="py-1.5 pr-2">{b.encontrados} encontrados</td>
                    <td className="py-1.5 pr-2">{b.agregados} nuevos</td>
                    <td className="py-1.5 text-right font-mono">{usd(b.costoUsd)}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={4} className="pt-2 text-muted-foreground">
                    Total gastado en {busquedas.length} búsqueda{busquedas.length === 1 ? "" : "s"}
                  </td>
                  <td className="pt-2 text-right font-mono font-bold">{usd(gastoTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* Barra de selección */}
      {seleccion.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-1 rounded-2xl bg-neutral-900/90 p-1.5 text-white shadow-2xl backdrop-blur">
          <span className="border-r border-white/15 px-3 text-xs">
            <b className="rounded bg-white/15 px-1.5 font-mono">{seleccion.size}</b> seleccionados
          </span>
          {ETAPAS.map((e) => (
            <button
              key={e.id}
              onClick={() => {
                const ids = [...seleccion];
                setSeleccion(new Set());
                cambiarEtapa(ids, e.id);
              }}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-white/85 hover:bg-white/10"
            >
              <span className="h-2 w-2 rounded-full" style={{ background: e.hex }} />
              {e.nombre}
            </button>
          ))}
          <button
            onClick={() => buscarCorreos(leads.filter((l) => seleccion.has(l.id)))}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-white/85 hover:bg-white/10"
          >
            <Mail className="h-3.5 w-3.5" /> Buscar correos
          </button>
          <button onClick={borrarSeleccion} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-rose-300 hover:bg-white/10">
            <Trash2 className="h-3.5 w-3.5" /> Borrar
          </button>
          <button onClick={() => setSeleccion(new Set())} className="rounded-lg px-2 py-1.5 hover:bg-white/10" aria-label="Limpiar selección">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {correosEnCurso && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-lg">
          <Loader2 className="h-4 w-4 animate-spin" /> Buscando correos {correosEnCurso}
        </div>
      )}

      {/* Detalle del lead */}
      <Sheet open={!!abierto} onOpenChange={(o) => !o && setAbiertoId(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          {abierto && (
            <DetalleLead
              l={abierto}
              aj={aj}
              onEtapa={(e) => cambiarEtapa([abierto.id], e)}
              onPatch={(c) => patch(abierto, c)}
              onContactar={() => alContactar(abierto)}
              onVenta={() => setVentaLead(abierto)}
              onBuscarCorreo={() => buscarCorreos([abierto])}
            />
          )}
        </SheetContent>
      </Sheet>

      <BuscarDialog
        open={modal === "buscar"}
        onClose={() => setModal(null)}
        paisDefecto={aj.pais}
        onBuscar={async ({ rubro, zona, pais }) => {
          const r = await buscarEnMapsFn({ data: { rubro, zona, pais, clave } });
          const suma = await agregarLeads(todosLeads, r.leads, r);
          if (!aj.pais) setAj(await guardarAjustes({ ...aj, pais }));
          await recargar();
          verificarTreg();
          setFiltro("all");
          setDesde(r.busqueda);
          setOrdenK("prioridad");
          setOrdenDir(-1);
          const fuera = r.excluidos?.length ? ` · ${r.excluidos.length} descartados por ser grandes marcas, cadenas o centros comerciales` : "";
          if (suma.agregados)
            toast.success(
              `Entraron ${suma.agregados} leads nuevos de «${r.busqueda}»${suma.repetidos ? ` · ${suma.repetidos} ya estaban` : ""}${fuera} · costó ${usd(r.costoUsd)}`,
            );
          else toast.info(`No hubo leads nuevos en «${r.busqueda}»${suma.repetidos ? ` (los ${suma.repetidos} ya estaban)` : ""}${fuera}. Prueba otra zona.`);
        }}
      />

      <AgregarDialog
        open={modal === "agregar"}
        onClose={() => setModal(null)}
        onAgregar={async (d) => {
          const pais = aj.pais || "co";
          const tel = analizarTelefono(d.telefono, pais);
          const r = await agregarLeads(todosLeads, [
            {
              placeId: null,
              nombre: d.nombre.trim(),
              categoria: null,
              direccion: d.direccion || null,
              ciudad: null,
              pais,
              telefono: tel.telefono,
              tipoTel: tel.tipo,
              wa: tel.wa,
              web: d.web || null,
              email: d.email || null,
              rating: null,
              resenas: null,
              maps: null,
              busqueda: "Cargado a mano",
            },
          ]);
          if (!r.agregados) throw new Error("Ese lead ya está en el CRM.");
          let nuevo = r.insertados[0];
          if (d.etapa !== "nuevo") nuevo = await actualizarLead(nuevo, { etapa: d.etapa }, aj.diasSeguimiento);
          await recargar();
          toast.success(`${nuevo.nombre} agregado`);
        }}
      />

      <AjustesDialog
        open={modal === "ajustes"}
        onClose={() => setModal(null)}
        aj={aj}
        clave={clave}
        requiereClave={!!treg?.requiereClave}
        onGuardar={async (a, c) => {
          setAj(await guardarAjustes(a));
          setClave(c);
          localStorage.setItem(CLAVE_LS, c);
          await verificarTreg(c);
          toast.success("Ajustes guardados");
        }}
      />

      <ConectarDialog
        open={modal === "conectar"}
        onClose={() => setModal(null)}
        treg={treg}
        onVerificar={async (c) => {
          if (c !== undefined) {
            setClave(c);
            localStorage.setItem(CLAVE_LS, c);
          }
          const t = await verificarTreg(c);
          if (t.conectado && (!t.requiereClave || t.claveOk)) {
            toast.success(`treg conectado${t.email ? ` como ${t.email}` : ""}`);
            setModal(leads.length ? null : "buscar");
          }
          return t;
        }}
      />

      <VentaDialog
        lead={ventaLead}
        onClose={() => setVentaLead(null)}
        onGuardar={async (monto) => {
          const l = leads.find((x) => x.id === ventaLead?.id);
          if (l) await patch(l, { venta: monto });
          setVentaLead(null);
        }}
      />
    </div>
  );
}

// ─── Piezas ───────────────────────────────────────────────────────────
function Btn({ primary, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      {...p}
      className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
        primary
          ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
          : "border border-border bg-card hover:bg-muted"
      } ${p.className || ""}`}
    >
      {children}
    </button>
  );
}

function Kpi({
  label,
  value,
  extra,
  sub,
  alert,
  onClick,
}: {
  label: string;
  value: number;
  extra?: string;
  sub: string;
  alert?: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`flex min-h-[110px] flex-col rounded-2xl border border-border bg-card p-4 shadow-sm ${
        onClick ? "cursor-pointer hover:bg-muted/40" : ""
      }`}
    >
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div className={`mt-auto text-3xl font-black leading-none ${alert ? "text-amber-600" : ""}`}>
        {value}
        {extra && <small className="ml-1.5 text-sm font-semibold text-muted-foreground">{extra}</small>}
      </div>
      <div className="mt-2 text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function Th({
  k,
  label,
  ordenK,
  dir,
  onClick,
}: {
  k: OrdenK;
  label: string;
  ordenK: OrdenK;
  dir: number;
  onClick: (k: OrdenK) => void;
}) {
  return (
    <th
      onClick={() => onClick(k)}
      className={`cursor-pointer select-none whitespace-nowrap px-3 py-2.5 text-left font-medium hover:text-foreground ${
        ordenK === k ? "text-foreground" : ""
      }`}
    >
      {label} {ordenK === k && <span className="text-[10px]">{dir > 0 ? "↑" : "↓"}</span>}
    </th>
  );
}

function EtapaPill({ etapa, onCambiar }: { etapa: EtapaId; onCambiar: (e: EtapaId) => void }) {
  const s = etapaPorId(etapa);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold hover:ring-1 hover:ring-current"
          style={{ color: s.hex, background: s.bg }}
        >
          <span className="h-2 w-2 rounded-full" style={{ background: s.hex }} />
          {s.nombre}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {ETAPAS.map((e) => (
          <DropdownMenuItem key={e.id} onClick={() => e.id !== etapa && onCambiar(e.id)}>
            <span className="mr-2 h-2 w-2 rounded-full" style={{ background: e.hex }} />
            {e.nombre}
            {e.id === etapa && <span className="ml-auto pl-3 text-xs">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TipoTel({ l }: { l: Lead }) {
  if (!l.telefono) return null;
  const cls = "ml-1.5 rounded px-1.5 py-px text-[10px] font-bold uppercase";
  if (l.tipoTel === "movil") return <span className={`${cls} bg-emerald-50 text-emerald-700`}>Celular</span>;
  if (l.tipoTel === "fijo") return <span className={`${cls} bg-muted text-muted-foreground`}>Fijo</span>;
  return <span className={`${cls} bg-muted text-muted-foreground`} title="No se puede saber solo con el número">¿Cel?</span>;
}

function Avatar({ nombre, size = 32 }: { nombre: string; size?: number }) {
  const h = hue(nombre);
  return (
    <span
      className="grid flex-none place-items-center rounded-[10px] text-[11px] font-bold"
      style={{ width: size, height: size, background: `hsl(${h} 70% 94%)`, color: `hsl(${h} 45% 35%)` }}
    >
      {iniciales(nombre)}
    </span>
  );
}

function FilaLead({
  l,
  aj,
  sel,
  onSel,
  onAbrir,
  onEtapa,
  onContactar,
}: {
  l: Lead;
  aj: Ajustes;
  sel: boolean;
  onSel: () => void;
  onAbrir: () => void;
  onEtapa: (e: EtapaId) => void;
  onContactar: () => void;
}) {
  const wa = linkWhatsApp(l, aj);
  const mail = linkCorreo(l, aj);
  const cerrado = l.etapa === "cliente" || l.etapa === "descartado";
  const hoy = paraSeguirHoy(l);
  return (
    <tr className={`border-b border-border/60 hover:bg-muted/30 ${sel ? "bg-primary/5" : ""}`}>
      <td className="px-3 py-2.5">
        <input type="checkbox" checked={sel} onChange={onSel} aria-label={`Seleccionar ${l.nombre}`} />
      </td>
      <td className="px-3 py-2.5">
        <button onClick={onAbrir} className="group flex min-w-0 items-center gap-2.5 text-left">
          <Avatar nombre={l.nombre} />
          <span className="min-w-0">
            <b className="block max-w-[260px] truncate font-semibold group-hover:text-primary">{l.nombre}</b>
            <small className="block max-w-[260px] truncate text-xs text-muted-foreground">
              {[l.categoria, l.direccion].filter(Boolean).join(" · ") || "—"}
            </small>
          </span>
        </button>
      </td>
      <td className="whitespace-nowrap px-3 py-2.5">
        {l.telefono ? (
          <>
            <span className="font-mono text-xs">{fmtTel(l.telefono)}</span>
            <TipoTel l={l} />
          </>
        ) : (
          <span className="text-muted-foreground/60">Sin teléfono</span>
        )}
      </td>
      <td className="px-3 py-2.5">
        {l.web ? (
          <a href={l.web} target="_blank" rel="noopener noreferrer" className="inline-block max-w-[160px] truncate align-middle text-xs hover:text-primary">
            {host(l.web)}
          </a>
        ) : (
          <span className="text-muted-foreground/60">Sin web</span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2.5 text-xs">
        {l.resenas ? (
          <>
            <b className="text-amber-600">★ {(l.rating || 0).toFixed(1)}</b>{" "}
            <span className="text-muted-foreground">· {l.resenas}</span>
          </>
        ) : (
          <span className="text-muted-foreground/60">—</span>
        )}
      </td>
      <td className="px-3 py-2.5">
        <span className="flex items-center gap-2" title="Prioridad automática: WhatsApp, reseñas, web, correo">
          <span className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
            <i className="block h-full rounded-full" style={{ width: `${l.prioridad}%`, background: colorPrio(l.prioridad) }} />
          </span>
          <small className="font-mono text-[11px] text-muted-foreground">{l.prioridad}</small>
        </span>
      </td>
      <td className="px-3 py-2.5">
        <EtapaPill etapa={l.etapa} onCambiar={onEtapa} />
      </td>
      <td className="whitespace-nowrap px-3 py-2.5 text-xs">
        {l.seguimiento && !cerrado ? (
          hoy ? (
            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-bold text-amber-700">
              {l.seguimiento < inicioHoy() ? "Atrasado" : "Hoy"}
            </span>
          ) : (
            <span className="text-muted-foreground">{fmtFecha(l.seguimiento)}</span>
          )
        ) : (
          <span className="text-muted-foreground/60">—</span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2.5 text-right">
        <div className="inline-flex gap-1">
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onContactar}
              title={l.tipoTel === "?" ? "Abrir WhatsApp (puede ser fijo)" : "Abrir WhatsApp con tu mensaje"}
              className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white"
            >
              <MessageCircle className="h-4 w-4" />
            </a>
          ) : (
            <span title="Fijo: llámalo" className="grid h-8 w-8 place-items-center rounded-lg bg-muted text-muted-foreground/40">
              <MessageCircle className="h-4 w-4" />
            </span>
          )}
          {mail ? (
            <a
              href={mail}
              target={aj.emailApp === "mailto" ? undefined : "_blank"}
              rel="noopener noreferrer"
              onClick={onContactar}
              title="Escribir por correo con tu plantilla"
              className="grid h-8 w-8 place-items-center rounded-lg bg-muted hover:bg-muted-foreground/20"
            >
              <Mail className="h-4 w-4" />
            </a>
          ) : (
            <button
              onClick={onAbrir}
              title="Sin correo: ábrelo para cargarlo"
              className="grid h-8 w-8 place-items-center rounded-lg bg-muted opacity-40 hover:opacity-80"
            >
              <Mail className="h-4 w-4" />
            </button>
          )}
          {l.maps && (
            <a
              href={l.maps}
              target="_blank"
              rel="noopener noreferrer"
              title="Ver en Google Maps"
              className="grid h-8 w-8 place-items-center rounded-lg bg-muted hover:bg-muted-foreground/20"
            >
              <MapPin className="h-4 w-4" />
            </a>
          )}
        </div>
      </td>
    </tr>
  );
}

function DetalleLead({
  l,
  aj,
  onEtapa,
  onPatch,
  onContactar,
  onVenta,
  onBuscarCorreo,
}: {
  l: Lead;
  aj: Ajustes;
  onEtapa: (e: EtapaId) => void;
  onPatch: (c: CambiosLead) => Promise<Lead | null>;
  onContactar: () => void;
  onVenta: () => void;
  onBuscarCorreo: () => void;
}) {
  const [notas, setNotas] = useState(l.notas);
  const [email, setEmail] = useState(l.email || "");
  useEffect(() => {
    setNotas(l.notas);
    setEmail(l.email || "");
  }, [l.id, l.notas, l.email]);
  const wa = linkWhatsApp(l, aj);
  const mail = linkCorreo(l, aj);
  const segVal = l.seguimiento
    ? new Date(l.seguimiento - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
    : "";
  const puedeBuscarCorreo = !!l.web && !l.email && !REDES_SOCIALES.test(host(l.web));

  return (
    <div className="space-y-4">
      <SheetHeader className="flex-row items-start gap-3 space-y-0 text-left">
        <Avatar nombre={l.nombre} size={42} />
        <div className="min-w-0">
          <SheetTitle className="leading-tight">{l.nombre}</SheetTitle>
          <SheetDescription>{l.categoria || "Sin categoría"}</SheetDescription>
        </div>
      </SheetHeader>

      <div className="flex flex-wrap gap-2">
        <EtapaPill etapa={l.etapa} onCambiar={onEtapa} />
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" onClick={onContactar} className="inline-flex h-7 items-center gap-1 rounded-lg border border-border px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </a>
        )}
        {mail && (
          <a href={mail} target={aj.emailApp === "mailto" ? undefined : "_blank"} rel="noopener noreferrer" onClick={onContactar} className="inline-flex h-7 items-center gap-1 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-muted">
            <Mail className="h-3.5 w-3.5" /> Correo
          </a>
        )}
        {l.telefono && (
          <a href={`tel:${l.telefono}`} className="inline-flex h-7 items-center rounded-lg border border-border px-2 text-xs font-semibold hover:bg-muted">
            Llamar
          </a>
        )}
        {l.maps && (
          <a href={l.maps} target="_blank" rel="noopener noreferrer" className="inline-flex h-7 items-center gap-1 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-muted">
            <MapPin className="h-3.5 w-3.5" /> Maps
          </a>
        )}
      </div>

      <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Teléfono</dt>
        <dd className="font-mono text-xs">
          {l.telefono
            ? fmtTel(l.telefono) + (l.tipoTel === "movil" ? " · celular" : l.tipoTel === "fijo" ? " · fijo" : "")
            : "—"}
        </dd>
        <dt className="text-muted-foreground">Web</dt>
        <dd className="break-words">
          {l.web ? (
            <a href={l.web} target="_blank" rel="noopener noreferrer" className="hover:text-primary">
              {host(l.web)}
            </a>
          ) : (
            "No tiene"
          )}
        </dd>
        <dt className="text-muted-foreground">Dirección</dt>
        <dd>{l.direccion || "—"}</dd>
        <dt className="text-muted-foreground">Reseñas</dt>
        <dd>{l.resenas ? `★ ${(l.rating || 0).toFixed(1)} · ${l.resenas} reseñas` : "—"}</dd>
        <dt className="text-muted-foreground">Prioridad</dt>
        <dd>{l.prioridad} / 100</dd>
        <dt className="text-muted-foreground">Vino de</dt>
        <dd>{l.busqueda || "—"}</dd>
        <dt className="text-muted-foreground">Entró</dt>
        <dd>
          {fmtFecha(l.creado)}
          {l.contactado ? ` · contactado ${fmtFecha(l.contactado)}` : ""}
        </dd>
        {l.etapa === "cliente" && (
          <>
            <dt className="text-muted-foreground">Venta</dt>
            <dd>
              <button onClick={onVenta} className="font-bold text-emerald-700 hover:underline">
                {l.venta ? cop(l.venta) : "+ Cargar monto"}
              </button>
            </dd>
          </>
        )}
      </dl>

      <Campo label="Correo" hint="Con el correo cargado aparece el botón «Correo» con tu plantilla.">
        <div className="flex gap-2">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => email.trim() !== (l.email || "") && onPatch({ email: email.trim() || null })}
            placeholder="Si lo conseguiste"
            className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-sm"
          />
          {puedeBuscarCorreo && (
            <button
              onClick={onBuscarCorreo}
              title="Leer la web del negocio con treg y sacar su correo (≈ US$ 0,0005)"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-muted"
            >
              <Sparkles className="h-3.5 w-3.5" /> Buscar
            </button>
          )}
        </div>
      </Campo>
      <Campo label="Próximo seguimiento">
        <input
          type="date"
          value={segVal}
          onChange={(e) =>
            onPatch({ seguimiento: e.target.value ? new Date(e.target.value + "T09:00").getTime() : null })
          }
          className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm"
        />
      </Campo>
      <Campo label="Notas" hint="Se guarda solo al salir del campo.">
        <textarea
          rows={6}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          onBlur={() => notas !== l.notas && onPatch({ notas })}
          placeholder="Qué hablaron, con quién, qué quedó pendiente…"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
      </Campo>
    </div>
  );
}

function Campo({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-foreground/80">{label}</span>
      {children}
      {hint && <small className="block text-[11px] text-muted-foreground">{hint}</small>}
    </label>
  );
}

const inputCls = "h-9 w-full rounded-lg border border-border bg-background px-3 text-sm";

function BuscarDialog({
  open,
  onClose,
  paisDefecto,
  onBuscar,
}: {
  open: boolean;
  onClose: () => void;
  paisDefecto: string;
  onBuscar: (d: { rubro: string; zona: string; pais: string }) => Promise<void>;
}) {
  const [rubro, setRubro] = useState("");
  const [zona, setZona] = useState("");
  const [pais, setPais] = useState(paisDefecto || "co");
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    if (open) setPais(paisDefecto || "co");
  }, [open, paisDefecto]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !buscando && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buscar leads en Google Maps</DialogTitle>
          <DialogDescription>
            treg trae hasta 100 negocios por búsqueda, con teléfono, web, dirección y reseñas. Entran solos al CRM y sin repetidos.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBuscando(true);
            try {
              await onBuscar({ rubro, zona, pais });
              setRubro("");
              setZona("");
              onClose();
            } catch (err) {
              toast.error(err instanceof Error ? err.message : String(err));
            } finally {
              setBuscando(false);
            }
          }}
        >
          {buscando && (
            <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2.5 text-sm font-semibold text-primary">
              <Loader2 className="h-4 w-4 animate-spin" /> Buscando en Google Maps… tarda unos 20 segundos.
            </div>
          )}
          <Campo label="¿Qué tipo de negocio?">
            <input required value={rubro} onChange={(e) => setRubro(e.target.value)} placeholder="Ej. boutiques multimarca, tiendas de ropa multimarca, almacenes de jeans" className={inputCls} />
          </Campo>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo label="¿Dónde?">
              <input required value={zona} onChange={(e) => setZona(e.target.value)} placeholder="Ej. San Victorino, Bogotá" className={inputCls} />
            </Campo>
            <Campo label="País">
              <select value={pais} onChange={(e) => setPais(e.target.value)} className={inputCls}>
                {PAISES.map((p) => (
                  <option key={p.iso} value={p.iso}>{p.nombre}</option>
                ))}
              </select>
            </Campo>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Para más resultados, busca por barrio o ciudad: cada búsqueda trae hasta 100.
          </p>
          <div className="flex items-center justify-end gap-2 pt-1">
            <span className="mr-auto text-[11px] text-muted-foreground">≈ US$ 0,0014 por búsqueda · saldo de la cuenta treg vinculada</span>
            <Btn type="button" onClick={onClose} disabled={buscando}>Cancelar</Btn>
            <Btn primary type="submit" disabled={buscando}>Buscar</Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AgregarDialog({
  open,
  onClose,
  onAgregar,
}: {
  open: boolean;
  onClose: () => void;
  onAgregar: (d: { nombre: string; telefono: string; email: string; web: string; direccion: string; etapa: EtapaId }) => Promise<void>;
}) {
  const vacio = { nombre: "", telefono: "", email: "", web: "", direccion: "", etapa: "nuevo" as EtapaId };
  const [d, setD] = useState(vacio);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    if (open) setD(vacio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = (k: keyof typeof vacio) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setD((x) => ({ ...x, [k]: e.target.value }));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agregar un lead a mano</DialogTitle>
          <DialogDescription>Para el que te llegó por otro lado: un referido, un mensaje, una tarjeta.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setGuardando(true);
            try {
              await onAgregar(d);
              onClose();
            } catch (err) {
              toast.error(err instanceof Error ? err.message : String(err));
            } finally {
              setGuardando(false);
            }
          }}
        >
          <Campo label="Negocio o persona"><input required value={d.nombre} onChange={set("nombre")} className={inputCls} /></Campo>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo label="Teléfono"><input value={d.telefono} onChange={set("telefono")} placeholder="Ej. 300 123 4567" className={inputCls} /></Campo>
            <Campo label="Correo"><input type="email" value={d.email} onChange={set("email")} className={inputCls} /></Campo>
            <Campo label="Web"><input value={d.web} onChange={set("web")} className={inputCls} /></Campo>
            <Campo label="Dirección"><input value={d.direccion} onChange={set("direccion")} className={inputCls} /></Campo>
          </div>
          <Campo label="Etapa">
            <select value={d.etapa} onChange={set("etapa")} className={inputCls}>
              {ETAPAS.map((e) => (
                <option key={e.id} value={e.id}>{e.nombre}</option>
              ))}
            </select>
          </Campo>
          <div className="flex justify-end gap-2">
            <Btn type="button" onClick={onClose}>Cancelar</Btn>
            <Btn primary type="submit" disabled={guardando}>Agregar</Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AjustesDialog({
  open,
  onClose,
  aj,
  clave,
  requiereClave,
  onGuardar,
}: {
  open: boolean;
  onClose: () => void;
  aj: Ajustes;
  clave: string;
  requiereClave: boolean;
  onGuardar: (a: Ajustes, clave: string) => Promise<void>;
}) {
  const [a, setA] = useState(aj);
  const [c, setC] = useState(clave);
  useEffect(() => {
    if (open) {
      setA(aj);
      setC(clave);
    }
  }, [open, aj, clave]);
  const set = (k: keyof Ajustes) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setA((x) => ({ ...x, [k]: k === "diasSeguimiento" ? Number(e.target.value) : e.target.value }));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Ajustes del CRM</DialogTitle>
          <DialogDescription>Se guardan en la base de datos y los ve todo el equipo.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await onGuardar(a, c.trim());
              onClose();
            } catch (err) {
              toast.error(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo label="Nombre de tu negocio"><input value={a.negocio} onChange={set("negocio")} className={inputCls} /></Campo>
            <Campo label="País donde buscas">
              <select value={a.pais} onChange={set("pais")} className={inputCls}>
                {PAISES.map((p) => (
                  <option key={p.iso} value={p.iso}>{p.nombre}</option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo
            label="Primer mensaje de WhatsApp"
            hint="Usa {nombre} (negocio del lead), {negocio} (el tuyo), {rubro} y {ciudad}. Al tocar WhatsApp se abre con este texto y el lead pasa solo a «Contactado»."
          >
            <textarea rows={4} value={a.mensaje} onChange={set("mensaje")} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </Campo>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo label="Abrir el correo en">
              <select value={a.emailApp} onChange={set("emailApp")} className={inputCls}>
                <option value="gmail">Gmail / Google Workspace (navegador)</option>
                <option value="mailto">Mi app de correo (Outlook, Mail…)</option>
              </select>
            </Campo>
            <Campo label="Tu correo corporativo"><input type="email" value={a.emailRemitente} onChange={set("emailRemitente")} placeholder="ventas@tuempresa.com" className={inputCls} /></Campo>
          </div>
          <Campo label="Asunto del correo"><input value={a.emailAsunto} onChange={set("emailAsunto")} className={inputCls} /></Campo>
          <Campo label="Plantilla de correo" hint="Puedes usar {nombre}, {negocio}, {rubro} y {ciudad}. Se abre con este texto y tú lo envías.">
            <textarea rows={6} value={a.emailMensaje} onChange={set("emailMensaje")} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </Campo>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo label="Recordarme el seguimiento a los">
              <select value={a.diasSeguimiento} onChange={set("diasSeguimiento")} className={inputCls}>
                {[1, 2, 3, 5, 7, 14].map((n) => (
                  <option key={n} value={n}>{n} día{n === 1 ? "" : "s"}</option>
                ))}
              </select>
            </Campo>
            <Campo
              label="Clave de acceso para buscar"
              hint={requiereClave ? "El servidor exige esta clave antes de gastar saldo de treg. Se guarda solo en este navegador." : "Opcional: solo si se configuró CRM_ACCESS_KEY en el servidor."}
            >
              <input type="password" value={c} onChange={(e) => setC(e.target.value)} autoComplete="off" className={inputCls} />
            </Campo>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Btn type="button" onClick={onClose}>Cancelar</Btn>
            <Btn primary type="submit">Guardar</Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConectarDialog({
  open,
  onClose,
  treg,
  onVerificar,
}: {
  open: boolean;
  onClose: () => void;
  treg: EstadoTreg | null;
  onVerificar: (clave?: string) => Promise<EstadoTreg>;
}) {
  const [c, setC] = useState("");
  const [verificando, setVerificando] = useState(false);
  const faltaClave = !!treg?.conectado && treg.requiereClave && !treg.claveOk;
  const paso = (n: number, titulo: string, cuerpo: React.ReactNode, hecho = false) => (
    <li className="grid grid-cols-[28px_1fr] gap-2">
      <span className={`grid h-6 w-6 place-items-center rounded-lg text-xs font-bold ${hecho ? "bg-emerald-100 text-emerald-700" : "bg-primary/10 text-primary"}`}>
        {hecho ? "✓" : n}
      </span>
      <div>
        <b className="block text-sm">{titulo}</b>
        <div className="text-xs text-muted-foreground">{cuerpo}</div>
      </div>
    </li>
  );
  const cmd = (t: string) => (
    <code className="mt-1 block overflow-x-auto whitespace-nowrap rounded-md bg-neutral-900 px-2.5 py-1.5 font-mono text-[11px] text-neutral-100">{t}</code>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{faltaClave ? "Ingresa la clave del CRM" : "Conecta la cuenta de treg"}</DialogTitle>
          <DialogDescription>
            {faltaClave
              ? "treg ya está conectado, pero el servidor pide la clave de acceso del CRM antes de gastar saldo."
              : "treg es el que busca los negocios en Google Maps. Este CRM usa una cuenta de treg aparte (no la tuya personal): las búsquedas se pagan del saldo de esa cuenta."}
          </DialogDescription>
        </DialogHeader>

        {faltaClave ? (
          <Campo label="Clave de acceso">
            <input type="password" value={c} onChange={(e) => setC(e.target.value)} className={inputCls} autoComplete="off" />
          </Campo>
        ) : (
          <ol className="space-y-3">
            {paso(
              1,
              "En la cuenta de treg que va a pagar las búsquedas",
              <>
                La persona dueña de esa cuenta instala treg e inicia sesión con <b>su</b> correo (las cuentas nuevas traen US$ 1 de regalo):
                {cmd("curl -fsSL https://treg.to/install.sh | sh && treg login")}
              </>,
            )}
            {paso(
              2,
              "Crear un token de agente para este CRM",
              <>
                En esa misma terminal. Imprime el token una sola vez; puede limitarse el gasto con <code>--cap</code> (ver <code>treg org agent-new --help</code>):
                {cmd("treg org agent-new crm-truccos")}
              </>,
            )}
            {paso(
              3,
              "Guardarlo como secreto en Lovable Cloud",
              <>
                En Lovable: <b>Cloud → Secrets</b>, crea <code>TREG_TOKEN</code> y pega el token ahí (nunca en el chat ni en el código). Opcional: <code>CRM_ACCESS_KEY</code> con una clave para que solo tu equipo pueda gastar saldo.
              </>,
              !!treg?.configurado,
            )}
            {paso(4, "Volver aquí y verificar", "Cuando el secreto esté guardado.", !!treg?.conectado)}
          </ol>
        )}

        {treg?.detalle && !treg.conectado && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{treg.detalle}</p>
        )}

        <div className="flex justify-end gap-2">
          <Btn type="button" onClick={onClose}>Cerrar</Btn>
          <Btn
            primary
            disabled={verificando}
            onClick={async () => {
              setVerificando(true);
              try {
                const t = await onVerificar(faltaClave ? c.trim() : undefined);
                if (faltaClave && !t.claveOk) toast.error("La clave no coincide.");
                else if (!t.conectado) toast.error(t.detalle || "treg todavía no está conectado.");
              } finally {
                setVerificando(false);
              }
            }}
          >
            {verificando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {faltaClave ? "Entrar" : "Ya lo conecté, verificar"}
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VentaDialog({
  lead,
  onClose,
  onGuardar,
}: {
  lead: Lead | null;
  onClose: () => void;
  onGuardar: (monto: number | null) => Promise<void>;
}) {
  const [monto, setMonto] = useState("");
  useEffect(() => {
    setMonto(lead?.venta ? String(lead.venta) : "");
  }, [lead]);
  return (
    <Dialog open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>¡Cliente nuevo!</DialogTitle>
          <DialogDescription>¿Por cuánto cerraste con {lead?.nombre}?</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const v = parseFloat(monto);
            await onGuardar(isFinite(v) && v > 0 ? v : null);
          }}
        >
          <Campo label="Monto vendido (COP)">
            <input type="number" min={0} step={1} value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="Ej. 2500000" className={inputCls} autoFocus />
          </Campo>
          <div className="flex justify-end gap-2">
            <Btn type="button" onClick={onClose}>Después</Btn>
            <Btn primary type="submit">Guardar</Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
