import { useEffect, useMemo, useState } from "react";
import { Download, Factory, Loader2, Search, Settings2, Warehouse } from "lucide-react";
import { toast } from "sonner";

import type { InventoryRow } from "@/lib/inventory";
import { normalizeBodegaName } from "@/lib/inventory";
import {
  ESSENTIAL_REFERENCES,
  ZONE_META,
  ZONE_ORDER,
  bufferToCsv,
  computeProductionBuffer,
  loadBufferSettings,
  loadBuffers,
  loadOrderedUnitsByReference,
  saveBuffer,
  saveBufferSettings,
  type BufferItem,
  type BufferZone,
} from "@/lib/productionBuffer";

const fmt = (n: number) => n.toLocaleString("es-CO");

export function ProductionBufferView({ rows }: { rows: InventoryRow[] }) {
  const [settings, setSettings] = useState(() => loadBufferSettings());
  const [buffers, setBuffers] = useState<Record<string, number>>({});
  const [shared, setShared] = useState(true);
  const [pedidos, setPedidos] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [zoneFilter, setZoneFilter] = useState<BufferZone | null>(null);
  const [query, setQuery] = useState("");
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [b, p] = await Promise.all([loadBuffers(), loadOrderedUnitsByReference()]);
      if (!active) return;
      setBuffers(b.buffers);
      setShared(b.shared);
      setPedidos(p);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveBufferSettings(settings);
  }, [settings]);

  // Bodegas donde existen referencias esenciales (para el selector)
  const bodegasDisponibles = useMemo(() => {
    const ess = new Set(ESSENTIAL_REFERENCES.map((e) => e.referencia));
    const totals = new Map<string, number>();
    for (const r of rows) {
      if (!ess.has(r.referencia.trim().toUpperCase())) continue;
      const b = normalizeBodegaName(r.bodega || "PRINCIPAL 1004");
      totals.set(b, (totals.get(b) || 0) + r.saldo);
    }
    return Array.from(totals.entries())
      .filter(([, u]) => u > 0)
      .sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const items = useMemo(
    () =>
      computeProductionBuffer({
        rows,
        bodegas: settings.bodegas,
        buffers,
        defaultBuffer: settings.defaultBuffer,
        pedidosPorReferencia: pedidos,
      }).sort(
        (a, b) =>
          ZONE_ORDER.indexOf(a.zona) - ZONE_ORDER.indexOf(b.zona) ||
          b.penetracion - a.penetracion ||
          b.aReprogramar - a.aReprogramar
      ),
    [rows, settings, buffers, pedidos]
  );

  const counts = useMemo(() => {
    const c: Record<BufferZone, { refs: number; units: number }> = {
      black: { refs: 0, units: 0 },
      red: { refs: 0, units: 0 },
      yellow: { refs: 0, units: 0 },
      green: { refs: 0, units: 0 },
      blue: { refs: 0, units: 0 },
    };
    for (const i of items) {
      c[i.zona].refs++;
      c[i.zona].units += i.aReprogramar;
    }
    return c;
  }, [items]);

  const unidadesCriticas = counts.black.units + counts.red.units + counts.yellow.units;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!zoneFilter || i.zona === zoneFilter) &&
        (!q || i.referencia.toLowerCase().includes(q) || i.descripcion.toLowerCase().includes(q))
    );
  }, [items, zoneFilter, query]);

  const handleBufferChange = async (ref: string, value: number) => {
    setBuffers((prev) => {
      const next = { ...prev };
      if (value > 0) next[ref] = value;
      else delete next[ref];
      return next;
    });
    const ok = await saveBuffer(ref, value);
    if (!ok && shared) {
      setShared(false);
      toast.warning("Buffer guardado solo en este equipo. Aplica la migración production_buffers para compartirlo.");
    }
  };

  const toggleBodega = (b: string) => {
    setSettings((s) => {
      const has = s.bodegas.includes(b);
      const next = has ? s.bodegas.filter((x) => x !== b) : [...s.bodegas, b];
      return { ...s, bodegas: next.length > 0 ? next : s.bodegas };
    });
  };

  const exportCsv = () => {
    const blob = new Blob([bufferToCsv(items)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `buffer-produccion-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin mb-4 text-primary" />
        <p className="text-sm font-medium">Calculando buffer de producción...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center bg-gradient-to-r from-primary/10 to-transparent p-5 rounded-2xl border border-primary/20">
        <div className="flex items-center gap-4 flex-1">
          <div className="p-3 bg-background rounded-xl text-primary shadow-sm border border-primary/10">
            <Factory className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-black text-foreground tracking-tight">
              Buffer de Producción — Esenciales
            </h2>
            <p className="text-sm font-medium text-muted-foreground mt-0.5">
              {ESSENTIAL_REFERENCES.length} referencias esenciales ·{" "}
              <span className="font-bold text-foreground">{fmt(unidadesCriticas)}</span> unidades por
              reprogramar (agotado, rojo y amarillo)
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowSettings((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-bold hover:bg-accent/10 transition-colors"
          >
            <Settings2 className="h-4 w-4" />
            Configurar
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Download className="h-4 w-4" />
            Exportar
          </button>
        </div>
      </div>

      {/* Configuración */}
      {showSettings && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase text-muted-foreground">
                Buffer por defecto (unidades)
              </span>
              <input
                type="number"
                min={1}
                value={settings.defaultBuffer}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    defaultBuffer: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="w-40 rounded-lg border border-border bg-background px-3 py-2 text-sm font-bold"
              />
            </label>
            <p className="text-xs text-muted-foreground max-w-md">
              Se usa para las referencias sin buffer propio. Ajusta el buffer de cada referencia
              directamente en su tarjeta (inventario objetivo que debe existir en bodega).
            </p>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-muted-foreground mb-2">
              <Warehouse className="h-3.5 w-3.5" />
              Bodegas que cuentan como disponible
            </div>
            <div className="flex flex-wrap gap-2">
              {bodegasDisponibles.map(([b, u]) => {
                const on = settings.bodegas.includes(b);
                return (
                  <button
                    key={b}
                    onClick={() => toggleBodega(b)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                      on
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:border-primary/50"
                    }`}
                  >
                    {b} <span className="opacity-70">({fmt(u)})</span>
                  </button>
                );
              })}
            </div>
          </div>
          {!shared && (
            <p className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Los buffers se están guardando solo en este navegador. Aplica la migración{" "}
              <code>production_buffers</code> en Supabase para que todo el equipo vea los mismos
              valores.
            </p>
          )}
        </div>
      )}

      {/* Semáforo resumen */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {ZONE_ORDER.map((z) => {
          const meta = ZONE_META[z];
          const active = zoneFilter === z;
          return (
            <button
              key={z}
              onClick={() => setZoneFilter(active ? null : z)}
              className={`text-left rounded-2xl border bg-card p-4 shadow-sm transition-all hover:shadow-md ${
                active ? `ring-2 ${meta.ring} border-transparent` : "border-border"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`h-3.5 w-3.5 rounded-full ${meta.dot}`} />
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {meta.label}
                </span>
              </div>
              <div className="mt-2 text-3xl font-black text-foreground leading-none">
                {counts[z].refs}
              </div>
              <div className="mt-1 text-[11px] font-medium text-muted-foreground">
                {z === "green" || z === "blue"
                  ? meta.action
                  : `${fmt(counts[z].units)} uds · ${meta.action}`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Buscador */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar referencia o descripción..."
          className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm"
        />
      </div>

      {/* Tarjetas */}
      {visible.length === 0 ? (
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
          No hay referencias en este estado.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {visible.map((item) => (
            <BufferCard
              key={item.referencia}
              item={item}
              priority={items.indexOf(item) + 1}
              onBufferChange={handleBufferChange}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function BufferCard({
  item,
  priority,
  onBufferChange,
}: {
  item: BufferItem;
  priority: number;
  onBufferChange: (ref: string, value: number) => void;
}) {
  const meta = ZONE_META[item.zona];
  const [draft, setDraft] = useState(String(item.buffer));
  useEffect(() => setDraft(String(item.buffer)), [item.buffer]);

  const fill = Math.min(100, item.buffer > 0 ? (item.disponible / item.buffer) * 100 : 100);

  const commit = () => {
    const v = Math.max(0, Math.round(Number(draft) || 0));
    if (v !== item.buffer) onBufferChange(item.referencia, v);
  };

  return (
    <div
      className={`relative flex flex-col bg-card border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group ring-2 ${meta.ring}`}
    >
      {/* Prioridad */}
      <div className="absolute top-2.5 left-2.5 z-10 w-8 h-8 flex items-center justify-center rounded-full bg-background/90 backdrop-blur-md border border-border/50 font-black text-sm text-foreground shadow-sm">
        #{priority}
      </div>
      {/* Semáforo */}
      <div
        className={`absolute top-2.5 right-2.5 z-10 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider shadow-sm ${meta.chip}`}
      >
        {meta.label}
      </div>

      {/* Imagen */}
      <div className="aspect-[4/5] bg-muted/20 relative flex items-center justify-center overflow-hidden">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.referencia}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        ) : (
          <div className="text-muted-foreground/40 text-[10px] font-bold tracking-widest bg-accent/5 w-full h-full flex items-center justify-center text-center px-2">
            {item.enInventario ? "SIN FOTO" : "NO ESTÁ EN INVENTARIO"}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3 border-t border-border flex flex-col flex-1 gap-2.5 bg-gradient-to-b from-card to-accent/5">
        <div>
          <div
            className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5 font-bold truncate"
            title={item.descripcion}
          >
            {item.descripcion}
          </div>
          <div className="text-lg font-black text-foreground leading-none">{item.referencia}</div>
        </div>

        {/* Barra del buffer */}
        <div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div className={`h-full ${meta.bar}`} style={{ width: `${fill}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] font-bold text-muted-foreground">
            <span>Disp. {fmt(item.disponible)}</span>
            <span>Penetración {Math.round(item.penetracion * 100)}%</span>
          </div>
        </div>

        {/* Tallas */}
        {item.tallas.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {item.tallas.map((t) => (
              <span
                key={t.talla}
                title={`Talla ${t.talla}: ${t.disponible} uds`}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold border ${
                  t.disponible <= 0
                    ? "bg-red-50 text-red-700 border-red-200"
                    : "bg-background text-foreground border-border"
                }`}
              >
                {t.talla}
                <span className="ml-0.5 opacity-60">{t.disponible}</span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto space-y-1.5">
          <label className="flex items-center justify-between bg-background rounded-lg px-2 py-1 border border-border/50">
            <span className="text-[10px] font-bold text-muted-foreground uppercase">
              Buffer{item.bufferPersonalizado ? "" : " (def.)"}
            </span>
            <input
              type="number"
              min={0}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-16 bg-transparent text-right text-sm font-black text-foreground outline-none"
            />
          </label>
          <div className="flex items-center justify-between bg-background rounded-lg p-2 border border-border/50">
            <span className="text-[10px] font-bold text-muted-foreground uppercase">Reprogramar</span>
            <span
              className={`font-black text-sm ${
                item.zona === "green" || item.zona === "blue" ? "text-muted-foreground" : "text-primary"
              }`}
            >
              {item.zona === "green" || item.zona === "blue" ? "—" : fmt(item.aReprogramar)}
            </span>
          </div>
          {(item.stockOtrasBodegas > 0 || item.unidadesPedidas > 0) && (
            <div className="text-[10px] text-muted-foreground leading-tight">
              {[
                item.stockOtrasBodegas > 0 ? `Otras bodegas: ${fmt(item.stockOtrasBodegas)}` : "",
                item.unidadesPedidas > 0 ? `Pedidas: ${fmt(item.unidadesPedidas)}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
