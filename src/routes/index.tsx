import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Search,
  Clock,
  PackageSearch,
  Tag,
  Boxes,
  FileWarning,
  ChevronDown,
  Shirt,
  Copy,
  Plus,
  Minus,
  ShoppingCart,
  Trash2,
  Download,
  X,
  History,
  Save,
  Eye,
  ExternalLink,
  Bot,
  Sparkles,
  Calculator,
  FileSpreadsheet,
  FileText,
  MapPin,
  ClipboardList,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { VoiceSearchButton } from "@/components/VoiceSearchButton";
import { VoiceOrderAssistantModal } from "@/components/VoiceOrderAssistantModal";
import { CotizadorModal } from "@/components/CotizadorModal";
import { QuotationsView } from "@/components/QuotationsView";
import { TruccoSolicitudEmbed } from "@/components/TruccoSolicitudEmbed";
import { useQuotations, useHydrateQuotations } from "@/lib/quotationsStore";


import {
  extractBaseSku,
  formatCurrency,
  formatDateTime,
  formatUsd,
  groupByReferencia,
  loadInventory,
  searchReferences,
  exportUbicacionesBodega1001,
  exportUbicacionesBodega1001Csv,
  exportQuotationUbicacionesBodega1001,
  exportQuotationUbicacionesBodega1001Csv,
  getWarehouseLocation,
  isMainWarehouseBodega,
  isDefaultViewBodega,
  isStoreBodega,
  normalizeBodegaName,
  type InventoryRow,
  type VariantGroup,
  type ReferenceGroup,
} from "@/lib/inventory";
import { getShopifyProductImage } from "@/lib/shopify";
import {
  addOrderItem,
  clearOrder,
  downloadOrderXls,
  removeOrderItem,
  setOrderQty,
  useHydrateOrder,
  useOrder,
  saveOrderToDb,
  downloadSavedOrder,
  deleteOrderFromDb,
} from "@/lib/order";
import {
  calculateItemUnitPrice,
  calculateQuotationSummary,
  useTipoDescuento,
  setTipoDescuento,
  useDescuentoFinanciero,
  setDescuentoFinanciero,
} from "@/lib/quotation";

const colorToHex = (colorStr: string) => {
  const c = colorStr.toLowerCase();
  if (c.includes('azul')) return '#1E40AF';
  if (c.includes('negro')) return '#171717';
  if (c.includes('blanco')) return '#FFFFFF';
  if (c.includes('rojo')) return '#DC2626';
  if (c.includes('verde')) return '#166534';
  if (c.includes('amarillo')) return '#FACC15';
  if (c.includes('rosa') || c.includes('fucsia')) return '#DB2777';
  if (c.includes('naranja')) return '#EA580C';
  if (c.includes('cafe') || c.includes('marrón')) return '#78350F';
  if (c.includes('gris')) return '#525252';
  if (c.includes('crudo') || c.includes('beige') || c.includes('arena')) return '#F5F5DC';
  return '#9CA3AF';
};

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [cotizadorOpen, setCotizadorOpen] = useState(false);
  const [cotizadorCustomerName, setCotizadorCustomerName] = useState("");
  const [voiceAssistantOpen, setVoiceAssistantOpen] = useState(false);
  const [voiceCustomerName, setVoiceCustomerName] = useState("");
  const readFlag = (key: string) => {
    if (typeof window === "undefined") return true;
    const saved = localStorage.getItem(key);
    if (saved !== null) return saved === "true";
    const legacy = localStorage.getItem("voice_assistant_enabled");
    return legacy !== null ? legacy === "true" : true;
  };

  const [voiceSearchEnabled, setVoiceSearchEnabled] = useState<boolean>(true);
  const [voiceOrderEnabled, setVoiceOrderEnabled] = useState<boolean>(true);

  useEffect(() => {
    // Initial hydration from localStorage
    setVoiceSearchEnabled(readFlag("voice_search_enabled"));
    setVoiceOrderEnabled(readFlag("voice_order_assistant_enabled"));

    const syncVoiceEnabled = () => {
      setVoiceSearchEnabled(readFlag("voice_search_enabled"));
      setVoiceOrderEnabled(readFlag("voice_order_assistant_enabled"));
    };

    window.addEventListener("storage", syncVoiceEnabled);
    window.addEventListener("focus", syncVoiceEnabled);
    return () => {
      window.removeEventListener("storage", syncVoiceEnabled);
      window.removeEventListener("focus", syncVoiceEnabled);
    };
  }, []);


  const [activeTab, setActiveTab] = useState<"catalogo" | "cotizaciones" | "historial" | "solicitudes">("catalogo");
  const [hasOpenedSolicitudes, setHasOpenedSolicitudes] = useState(false);
  useHydrateOrder();
  useHydrateQuotations();
  const order = useOrder();
  const orderCount = order.reduce((s, i) => s + i.cantidad, 0);
  const quotations = useQuotations();
  const pendingQuotationsCount = quotations.filter((q) => q.status === "pendiente").length;

  const reloadInventory = useCallback(async () => {
    try {
      const { rows, updatedAt } = await loadInventory();
      setRows(rows);
      setUpdatedAt(updatedAt);
    } catch {
      toast.error("No se pudo cargar el inventario.");
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    reloadInventory();
  }, [reloadInventory]);

  const [disabledBodegas, setDisabledBodegas] = useState<Set<string>>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("disabled_bodegas");
      if (saved) {
        try {
          return new Set(JSON.parse(saved));
        } catch (e) {
          console.error("Error parsing disabled_bodegas", e);
        }
      }
    }
    return new Set();
  });

  useEffect(() => {
    const handleStorageChange = () => {
      if (typeof window !== "undefined") {
        const saved = localStorage.getItem("disabled_bodegas");
        if (saved) {
          try {
            setDisabledBodegas(new Set(JSON.parse(saved)));
          } catch {
            setDisabledBodegas(new Set());
          }
        } else {
          setDisabledBodegas(new Set());
        }
      }
    };

    handleStorageChange();

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("disabled_bodegas_changed", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("disabled_bodegas_changed", handleStorageChange);
    };
  }, []);

  const disabledBodegasUpper = useMemo(() => {
    const set = new Set<string>();
    for (const b of Array.from(disabledBodegas)) {
      const norm = normalizeBodegaName(b);
      if (norm) set.add(norm);
    }
    return set;
  }, [disabledBodegas]);

  const activeRows = useMemo(() => {
    if (disabledBodegasUpper.size === 0) return rows;
    return rows.filter((r) => {
      const bNorm = normalizeBodegaName(r.bodega || "PRINCIPAL 1004");
      return !disabledBodegasUpper.has(bNorm);
    });
  }, [rows, disabledBodegasUpper]);

  const groups = useMemo(() => groupByReferencia(activeRows), [activeRows]);
  const results = useMemo(
    () => searchReferences(groups, query),
    [groups, query],
  );

  const [selectedTallas, setSelectedTallas] = useState<Set<string>>(new Set());
  const [selectedColores, setSelectedColores] = useState<Set<string>>(new Set());
  const [selectedLineas, setSelectedLineas] = useState<Set<string>>(new Set());
  const [selectedBodegas, setSelectedBodegas] = useState<Set<string>>(new Set());
  const [previewImage, setPreviewImage] = useState<{
    src: string;
    alt: string;
    description: string;
    refCode: string;
    shopifyUrl?: string;
    descriptionHtml?: string;
  } | null>(null);
  const [previewProduct, setPreviewProduct] = useState<ReferenceGroup | null>(null);
  
  // PWA Install State
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallClick = () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then((choiceResult: any) => {
        if (choiceResult.outcome === 'accepted') {
          console.log('User accepted PWA installation');
        } else {
          console.log('User declined PWA installation');
        }
        setDeferredPrompt(null);
      });
    }
  };

  const lineasOptions = useMemo(() => ["T", "B", "P", "R"], []);
  const lineasLabels: Record<string, string> = {
    T: "Línea T - Trj",
    B: "Línea B - Casual",
    P: "Línea P - Plus Size",
    R: "Línea R - Rappaz",
  };

  // Filter options based on ALL inventory (independent of query), so filters work without searching first
  const { tallasOptions, coloresOptions, bodegasOptions } = useMemo(() => {
    const tSet = new Set<string>();
    const cSet = new Set<string>();
    const bSet = new Set<string>();
    for (const g of groups) {
      for (const v of g.variantes) {
        if (v.saldo <= 0) continue;
        if (v.talla) tSet.add(v.talla);
        if (v.color) cSet.add(v.color);
        if (v.saldosPorBodega) {
          for (const [b, s] of Object.entries(v.saldosPorBodega)) {
            const bNorm = normalizeBodegaName(b);
            if (s > 0 && !disabledBodegasUpper.has(bNorm)) {
              bSet.add(b);
            }
          }
        }
      }
    }
    const tallas = Array.from(tSet).sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b, "es");
    });
    const colores = Array.from(cSet).sort((a, b) => a.localeCompare(b, "es"));
    const bodegas = Array.from(bSet)
      .filter((b) => !disabledBodegasUpper.has(normalizeBodegaName(b)))
      .sort((a, b) => a.localeCompare(b, "es"));
    return { tallasOptions: tallas, coloresOptions: colores, bodegasOptions: bodegas };
  }, [groups, disabledBodegasUpper]);

  // Clear filters that are no longer available
  useEffect(() => {
    setSelectedTallas((prev) => {
      const next = new Set(Array.from(prev).filter((t) => tallasOptions.includes(t)));
      return next.size === prev.size ? prev : next;
    });
    setSelectedColores((prev) => {
      const next = new Set(Array.from(prev).filter((c) => coloresOptions.includes(c)));
      return next.size === prev.size ? prev : next;
    });
    setSelectedBodegas((prev) => {
      const next = new Set(Array.from(prev).filter((b) => bodegasOptions.includes(b)));
      return next.size === prev.size ? prev : next;
    });
  }, [tallasOptions, coloresOptions, bodegasOptions]);

  const hasActiveFilters = selectedTallas.size > 0 || selectedColores.size > 0 || selectedLineas.size > 0 || selectedBodegas.size > 0;

  // Base list: search results if there's a query, otherwise all groups
  const baseList = useMemo(() => {
    if (query.trim() !== "") return results;
    return groups;
  }, [query, results, groups]);

  const filteredResults = useMemo(() => {
    const isCustomBodegaSelected = selectedBodegas.size > 0;
    const out: ReferenceGroup[] = [];

    for (const g of baseList) {
      const firstChar = g.referencia.trim().charAt(0).toUpperCase();
      const okL = selectedLineas.size === 0 || selectedLineas.has(firstChar);
      if (!okL) continue;

      const newSaldosPorBodega: Record<string, number> = {};
      const variantes = g.variantes
        .map((v) => {
          // Calcular saldo activo de la variante basado en bodegas seleccionadas
          let activeSaldo = 0;
          if (isCustomBodegaSelected) {
            // Usuario activó filtro de bodegas: solo sumar las seleccionadas
            for (const b of Array.from(selectedBodegas)) {
              const bNorm = normalizeBodegaName(b);
              if (disabledBodegasUpper.has(bNorm)) continue;
              activeSaldo += (v.saldosPorBodega?.[b] || 0);
            }
          } else {
            // Vista principal del inicio por defecto: SOLO bodegas 901 y 1004
            for (const [b, s] of Object.entries(v.saldosPorBodega || {})) {
              const bNorm = normalizeBodegaName(b);
              if (disabledBodegasUpper.has(bNorm)) continue;
              if (isDefaultViewBodega(b)) {
                activeSaldo += s;
              }
            }
          }
          return { ...v, saldo: activeSaldo };
        })
        .filter((v) => {
          if (v.saldo <= 0) return false;
          const okT = selectedTallas.size === 0 || selectedTallas.has(v.talla);
          const okC = selectedColores.size === 0 || selectedColores.has(v.color);
          return okT && okC;
        });

      if (variantes.length === 0) continue;

      const newTotalSaldo = variantes.reduce((s, v) => s + v.saldo, 0);

      // Reconstruir saldos por bodega según el alcance activo
      for (const v of variantes) {
        if (isCustomBodegaSelected) {
          for (const b of Array.from(selectedBodegas)) {
            const bNorm = normalizeBodegaName(b);
            if (disabledBodegasUpper.has(bNorm)) continue;
            newSaldosPorBodega[b] = (newSaldosPorBodega[b] || 0) + (v.saldosPorBodega?.[b] || 0);
          }
        } else {
          // Vista principal por defecto: SOLO bodegas 901 y 1004
          for (const [b, s] of Object.entries(v.saldosPorBodega || {})) {
            const bNorm = normalizeBodegaName(b);
            if (disabledBodegasUpper.has(bNorm)) continue;
            if (isDefaultViewBodega(b)) {
              newSaldosPorBodega[b] = (newSaldosPorBodega[b] || 0) + s;
            }
          }
        }
      }

      const newUbicacionesPorBodega: Record<string, string> = {};
      for (const b of Object.keys(newSaldosPorBodega)) {
        if (g.ubicacionesPorBodega?.[b]) {
          newUbicacionesPorBodega[b] = g.ubicacionesPorBodega[b];
        } else {
          const varUbi = variantes.find((v) => v.ubicacionesPorBodega?.[b]?.trim())?.ubicacionesPorBodega?.[b];
          if (varUbi) newUbicacionesPorBodega[b] = varUbi;
        }
      }
      const warehouseLoc = getWarehouseLocation(g);
      if (warehouseLoc && Object.keys(newUbicacionesPorBodega).length === 0) {
        for (const b of Object.keys(newSaldosPorBodega)) {
          if (isMainWarehouseBodega(b)) {
            newUbicacionesPorBodega[b] = warehouseLoc;
          }
        }
      }

      out.push({
        ...g,
        variantes,
        totalSaldo: newTotalSaldo,
        saldosPorBodega: newSaldosPorBodega,
        ubicacionesPorBodega: newUbicacionesPorBodega,
      });
    }
    return out;
  }, [baseList, selectedTallas, selectedColores, selectedLineas, selectedBodegas, disabledBodegasUpper]);

  const [visibleCount, setVisibleCount] = useState<number>(30);

  useEffect(() => {
    setVisibleCount(30);
  }, [query, selectedTallas, selectedColores, selectedLineas, selectedBodegas]);

  const visibleResults = useMemo(() => {
    return filteredResults.slice(0, visibleCount);
  }, [filteredResults, visibleCount]);

  const handleExportUbicaciones1001 = useCallback((format: "xlsx" | "csv" = "xlsx") => {
    try {
      const listToExport = filteredResults.length > 0 ? filteredResults : groups;
      if (!listToExport || listToExport.length === 0) {
        toast.error("No hay referencias para exportar.");
        return;
      }
      if (format === "xlsx") {
        exportUbicacionesBodega1001(listToExport);
        toast.success(`Exportadas ${listToExport.length} referencias de Bodega 1001 en Excel (.xlsx)`);
      } else {
        exportUbicacionesBodega1001Csv(listToExport);
        toast.success(`Exportadas ${listToExport.length} referencias de Bodega 1001 en CSV`);
      }
    } catch (err: any) {
      console.error("Error al exportar ubicaciones:", err);
      toast.error(err?.message || "Ocurrió un error al exportar el archivo de ubicaciones.");
    }
  }, [filteredResults, groups]);

  const toggle = (set: Set<string>, value: string) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-center" richColors />

      {/* Header */}
      <header className="border-b border-border bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-4xl flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-4 sm:py-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground shrink-0">
              <PackageSearch className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold leading-tight">
                Buscador de Referencias
              </h1>
              <p className="text-xs sm:text-sm text-primary-foreground/70">
                Consulta de precios detal y mayorista
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {rows.length > 0 && (
              <div className="inline-flex rounded-xl shadow-xs overflow-hidden border border-accent/40 bg-accent text-accent-foreground w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleExportUbicaciones1001("xlsx")}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold hover:bg-accent/90 transition-colors cursor-pointer"
                  title="Exportar archivo Excel (.xlsx) con Referencias y Ubicaciones de Bodega 1001"
                >
                  <MapPin className="h-4 w-4 shrink-0" />
                  <span>Ubicaciones Bodega 1001</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportUbicaciones1001("csv")}
                  className="inline-flex items-center px-2.5 py-2 text-xs font-bold border-l border-accent-foreground/20 hover:bg-accent/90 transition-colors cursor-pointer"
                  title="Exportar en formato CSV plano"
                >
                  .CSV
                </button>
              </div>
            )}
            {deferredPrompt && (
              <button
                onClick={handleInstallClick}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs sm:text-sm font-bold text-accent-foreground shadow-sm hover:bg-accent/90 transition-all shrink-0"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Instalar App</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        {/* Navigation Tabs */}
        <div className="mb-6 flex gap-2 border-b border-border pb-px overflow-x-auto">
          <button
            onClick={() => setActiveTab("catalogo")}
            className={`pb-2.5 px-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "catalogo"
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Boxes className="h-4 w-4" />
            Catálogo e Inventario
          </button>
          <button
            onClick={() => setActiveTab("cotizaciones")}
            className={`pb-2.5 px-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "cotizaciones"
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Cotizaciones</span>
            {pendingQuotationsCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500/20 px-1.5 text-[10px] font-black text-amber-600 dark:text-amber-400 border border-amber-500/30">
                {pendingQuotationsCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("historial")}
            className={`pb-2.5 px-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "historial"
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="h-4 w-4" />
            Historial de Pedidos
          </button>
          <button
            onClick={() => {
              setHasOpenedSolicitudes(true);
              setActiveTab("solicitudes");
            }}
            className={`pb-2.5 px-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "solicitudes"
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Solicitudes Marketing
          </button>
        </div>



        {activeTab === "catalogo" && (
          <div className="space-y-6">
            {/* Last updated indicator and action bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0" />
                {!hydrated ? (
                  <span>Cargando…</span>
                ) : updatedAt ? (
                  <span>
                    Inventario actualizado:{" "}
                    <span className="font-semibold text-foreground">
                      {formatDateTime(updatedAt)}
                    </span>
                  </span>
                ) : (
                  <span>Aún no has cargado inventario.</span>
                )}
              </div>
              {hydrated && rows.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportUbicaciones1001("xlsx")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/10 px-3 py-1.5 text-xs font-bold text-accent hover:bg-accent/20 transition-all cursor-pointer shadow-2xs"
                    title="Descargar archivo Excel (.xlsx) con Referencias y Ubicaciones de Bodega 1001"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Descargar Ubicaciones Bodega 1001 (.xlsx)</span>
                  </button>
                </div>
              )}
            </div>

            {/* Search bar */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por referencia, descripción, color o SKU (ej: B0102, cargo, azul)"
                className="w-full rounded-2xl border border-border bg-card py-4 pl-12 pr-20 text-base shadow-sm outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/30"
                autoFocus
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg transition-colors"
                    title="Limpiar búsqueda"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                {voiceSearchEnabled && <VoiceSearchButton onSearchResult={(val) => setQuery(val)} />}
              </div>
            </div>

            {/* Filters */}
            {hydrated && rows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <FilterDropdown
                  label="Línea"
                  options={lineasOptions}
                  selected={selectedLineas}
                  onToggle={(l) => setSelectedLineas((prev) => toggle(prev, l))}
                  onClear={() => setSelectedLineas(new Set())}
                  renderOption={(l) => lineasLabels[l] || `Línea ${l}`}
                />
                <FilterDropdown
                  label="Bodega"
                  options={bodegasOptions}
                  selected={selectedBodegas}
                  defaultBadge="901 y 1004"
                  hint="Por defecto se muestran las bodegas 901 y 1004. Marca casillas para ver solo las que selecciones."
                  onToggle={(b) => setSelectedBodegas((prev) => toggle(prev, b))}
                  onClear={() => setSelectedBodegas(new Set())}
                  renderOption={(b) => b.toUpperCase()}
                />
                <FilterDropdown
                  label="Talla"
                  options={tallasOptions}
                  selected={selectedTallas}
                  onToggle={(t) => setSelectedTallas((prev) => toggle(prev, t))}
                  onClear={() => setSelectedTallas(new Set())}
                />
                <FilterDropdown
                  label="Color"
                  options={coloresOptions}
                  selected={selectedColores}
                  onToggle={(c) => setSelectedColores((prev) => toggle(prev, c))}
                  onClear={() => setSelectedColores(new Set())}
                  renderOption={(c) => c.toLowerCase()}
                />
                {hasActiveFilters && (
                  <button
                    onClick={() => {
                      setSelectedTallas(new Set());
                      setSelectedColores(new Set());
                      setSelectedLineas(new Set());
                      setSelectedBodegas(new Set());
                    }}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            )}

            {/* Content states */}
            <div className="mt-6 space-y-4">
              {hydrated && rows.length === 0 && (
                <EmptyState
                  icon={<FileWarning className="h-8 w-8" />}
                  title="No hay inventario cargado"
                  description="Usa el botón «Cargar inventario» en la página de carga para subir tu archivo CSV."
                />
              )}

              {hydrated &&
                rows.length > 0 &&
                filteredResults.length === 0 && (
                  <EmptyState
                    icon={<PackageSearch className="h-8 w-8" />}
                    title="No se encontraron referencias"
                    description={
                      query.trim()
                        ? `No hay ninguna referencia con «${query}» en las bodegas ${selectedBodegas.size > 0 ? "seleccionadas" : "901 y 1004"}. Si la prenda está en otra bodega, selecciónala en el filtro de Bodega.`
                        : `No hay referencias en las bodegas ${selectedBodegas.size > 0 ? "seleccionadas" : "901 y 1004"} que coincidan con los filtros seleccionados.`
                    }
                  />
                )}

              {visibleResults.map((group) => (
                <ReferenceCard
                  key={group.referencia}
                  group={group}
                  allGroups={filteredResults}
                  disabledBodegasUpper={disabledBodegasUpper}
                  onPreviewImage={setPreviewImage}
                  onPreviewProduct={setPreviewProduct}
                  onOpenCotizador={() => setCotizadorOpen(true)}
                />
              ))}

              {filteredResults.length > visibleCount && (
                <div className="pt-4 pb-2 text-center">
                  <button
                    onClick={() => setVisibleCount((prev) => prev + 30)}
                    className="rounded-xl bg-muted px-6 py-3 text-xs font-bold text-foreground hover:bg-muted/80 transition-colors shadow-xs"
                  >
                    Cargar 30 referencias más (mostrando {visibleResults.length} de {filteredResults.length})
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "cotizaciones" && (
          <QuotationsView
            onGoToCatalog={() => setActiveTab("catalogo")}
            inventory={rows}
            onOpenCotizador={() => setCotizadorOpen(true)}
          />
        )}

        {activeTab === "historial" && (
          <OrderHistory onOrderDeleted={reloadInventory} voiceEnabled={voiceSearchEnabled} />
        )}

        {hasOpenedSolicitudes && (
          <div className={activeTab === "solicitudes" ? "block" : "hidden"}>
            <TruccoSolicitudEmbed />
          </div>
        )}
      </main>

      {/* Floating Action Buttons for Current Order & Voice Assistant */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col sm:flex-row items-end sm:items-center gap-3">
        {voiceOrderEnabled && (
          <button
            onClick={() => setVoiceAssistantOpen(true)}
            className="flex items-center gap-2.5 rounded-full bg-primary px-5 py-3.5 text-sm font-bold text-primary-foreground shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 hover:shadow-primary/30"
            aria-label="Abrir asistente de pedidos por voz"
          >
            <Bot className="h-5 w-5 text-accent animate-pulse" />
            <span>Asistente de Pedidos por Voz</span>
          </button>
        )}

        <button
          onClick={() => setOrderOpen(true)}
          className="flex items-center gap-2.5 rounded-full bg-accent px-5 py-3.5 text-sm font-bold text-accent-foreground shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 hover:shadow-accent/25"
          aria-label="Ver pedido actual"
        >
          <div className="relative">
            <ShoppingCart className="h-5 w-5" />
            {orderCount > 0 && (
              <span className="absolute -top-3.5 -right-3.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-[10px] font-extrabold text-destructive-foreground animate-pulse">
                {orderCount}
              </span>
            )}
          </div>
          <span>Ver Pedido ({orderCount})</span>
        </button>
      </div>

      {orderOpen && (
        <OrderModal
          order={order}
          inventory={rows}
          onClose={() => setOrderOpen(false)}
          onOrderSaved={reloadInventory}
          onOpenCotizador={(custName) => {
            if (custName) setCotizadorCustomerName(custName);
            setCotizadorOpen(true);
          }}
        />
      )}

      {cotizadorOpen && (
        <CotizadorModal
          open={cotizadorOpen}
          onClose={() => setCotizadorOpen(false)}
          inventory={rows}
          initialCustomerName={cotizadorCustomerName}
        />
      )}

      {voiceAssistantOpen && (
        <VoiceOrderAssistantModal
          open={voiceAssistantOpen}
          onClose={() => setVoiceAssistantOpen(false)}
          inventory={rows}
          customerName={voiceCustomerName}
          setCustomerName={setVoiceCustomerName}
          onSaveOrder={async () => {
            if (!voiceCustomerName.trim()) {
              toast.error("Ingresa el nombre del cliente para guardar.");
              return;
            }
            try {
              toast.loading("Guardando pedido...", { id: "voice-save" });
              await saveOrderToDb(voiceCustomerName.trim(), order);
              toast.success("¡Pedido guardado exitosamente!", { id: "voice-save" });
              clearOrder();
              reloadInventory();
              setVoiceAssistantOpen(false);
            } catch (err: any) {
              toast.error(`Error: ${err.message || "Error al guardar"}`, { id: "voice-save" });
            }
          }}
          onDownloadExcel={() => {
            downloadOrderXls(order, voiceCustomerName.trim() || undefined);
            toast.success("Excel descargado correctamente.");
          }}
        />
      )}

      {previewImage && (
        <ImageModal
          image={previewImage}
          onClose={() => setPreviewImage(null)}
        />
      )}

      {previewProduct && (
        <ProductModal
          product={previewProduct}
          allGroups={groups}
          disabledBodegasUpper={disabledBodegasUpper}
          onPreviewImage={setPreviewImage}
          onPreviewProduct={setPreviewProduct}
          onOpenCotizador={() => setCotizadorOpen(true)}
          onClose={() => setPreviewProduct(null)}
        />
      )}

    </div>
  );
}

function OrderModal({
  order,
  inventory = [],
  onClose,
  onOrderSaved,
  onOpenCotizador,
}: {
  order: ReturnType<typeof useOrder>;
  inventory?: InventoryRow[];
  onClose: () => void;
  onOrderSaved?: () => void;
  onOpenCotizador?: (customerName?: string) => void;
}) {
  const [customerName, setCustomerName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const tipoDescuento = useTipoDescuento();
  const descuentoFinanciero = useDescuentoFinanciero();
  const summary = useMemo(
    () => calculateQuotationSummary(order, tipoDescuento, descuentoFinanciero),
    [order, tipoDescuento, descuentoFinanciero]
  );
  const { totalUnits: unidades, tierInfo, subtotalDetal, totalAmount, totalSavings, totalUsd } = summary;

  const handleExportUbicacionesOrder = (format: "xlsx" | "csv" = "xlsx") => {
    if (order.length === 0) {
      toast.error("El pedido está vacío.");
      return;
    }
    try {
      const options = {
        customerName: customerName.trim() || undefined,
        inventory,
      };
      if (format === "xlsx") {
        exportQuotationUbicacionesBodega1001(order, options);
        toast.success("Ubicaciones de Bodega 1001 exportadas en Excel (.xlsx)");
      } else {
        exportQuotationUbicacionesBodega1001Csv(order, options);
        toast.success("Ubicaciones de Bodega 1001 exportadas en CSV");
      }
    } catch (err: any) {
      console.error("Error exporting order locations:", err);
      toast.error(err?.message || "Error al exportar ubicaciones.");
    }
  };

  const handleDownloadOnly = () => {
    if (order.length === 0) {
      toast.error("El pedido está vacío.");
      return;
    }
    const name = customerName.trim();
    downloadOrderXls(order, name || undefined);
    toast.success("Archivo Excel generado y descargado con éxito.");
  };

  const handleSaveToDb = async () => {
    if (order.length === 0) {
      toast.error("El pedido está vacío.");
      return;
    }
    const name = customerName.trim();
    if (!name) {
      toast.error("Por favor, ingresa el nombre del cliente para guardar el pedido.");
      return;
    }

    try {
      setIsSaving(true);
      toast.loading("Validando inventario y guardando pedido…", { id: "save-order" });
      
      // Save order to DB (validates availability)
      await saveOrderToDb(name, order);
      
      toast.success("¡Pedido guardado exitosamente en la base de datos!", { id: "save-order" });
      
      // Clear order and refresh inventory stock in parent
      clearOrder();
      onOrderSaved?.();
      onClose();
    } catch (err: any) {
      console.error(err);
      toast.error(`No se pudo guardar: ${err.message || "error desconocido"}`, {
        id: "save-order",
        duration: 6000,
      });
      // Refresh inventory so they see the actual current stock
      onOrderSaved?.();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="flex h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-card shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-border bg-primary px-5 py-4 text-primary-foreground">
          <div className="flex items-center gap-3">
            <ShoppingCart className="h-5 w-5" />
            <div>
              <h2 className="text-base font-bold leading-tight">Pedido actual</h2>
              <p className="text-xs text-primary-foreground/70">
                {unidades} unidades · {order.length} referencias
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-primary-foreground/80 transition-colors hover:bg-primary-foreground/10"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tier incentive & Progress Banner */}
        {order.length > 0 && (
          <div className="border-b border-border bg-muted/20 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-black uppercase tracking-wide ${
                    tierInfo.tier === "mayorista"
                      ? "bg-primary text-primary-foreground"
                      : tierInfo.tier === "descuento_30"
                      ? "bg-emerald-600 text-white"
                      : "bg-muted-foreground/20 text-foreground"
                  }`}
                >
                  {tierInfo.badge}
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {tierInfo.label}
                </span>
              </div>
              <span className="text-xs font-bold text-muted-foreground">
                {unidades} {unidades === 1 ? "unidad" : "unidades"}
              </span>
            </div>

            {/* El descuento lo elige el asesor (ya no depende de la cantidad de unidades) */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <label className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                tipoDescuento === "descuento_30" ? "border-emerald-500 bg-emerald-500/10 text-foreground" : "border-border bg-card text-muted-foreground"
              }`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-emerald-600"
                  checked={tipoDescuento === "descuento_30"}
                  onChange={(e) => setTipoDescuento(e.target.checked ? "descuento_30" : "ninguno")}
                />
                Descuento del 30%
              </label>
              <label className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                tipoDescuento === "mayorista" ? "border-primary bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground"
              }`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-slate-800"
                  checked={tipoDescuento === "mayorista"}
                  onChange={(e) => setTipoDescuento(e.target.checked ? "mayorista" : "ninguno")}
                />
                Descuento mayorista
              </label>
            </div>

            {/* Descuento financiero del 10% extra */}
            <div className="mt-2">
              <label className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                descuentoFinanciero ? "border-sky-500 bg-sky-500/10 text-foreground" : "border-border bg-card text-muted-foreground"
              }`}>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-sky-600"
                    checked={descuentoFinanciero}
                    onChange={(e) => setDescuentoFinanciero(e.target.checked)}
                  />
                  <span>Descuento financiero del 10%</span>
                  <span className="rounded bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30 px-1.5 py-0.2 text-[9px] font-extrabold uppercase">
                    Extra
                  </span>
                </div>
                {descuentoFinanciero && summary.valorDescuentoFinanciero > 0 && (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    -{formatCurrency(summary.valorDescuentoFinanciero)}
                  </span>
                )}
              </label>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          {order.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
              <ShoppingCart className="mb-3 h-10 w-10 opacity-30" />
              <p className="text-sm">
                No hay artículos en el pedido. Agrega variantes desde los resultados.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {order.map((it) => {
                const itemPrice = calculateItemUnitPrice(it, unidades);
                const itemTotal = itemPrice * it.cantidad;
                const pvp = Number(it.pvp) || Number(it.pvm) || 0;

                return (
                  <div
                    key={it.sku}
                    className="flex items-center gap-3 rounded-xl border border-border bg-background/50 p-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary-foreground">
                          {it.referencia}
                        </span>
                        <span className="text-xs font-semibold text-foreground capitalize">
                          {it.color}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          · Talla {it.talla}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {it.descripcion}
                      </p>
                      {it.ubicacion && it.ubicacion !== "SIN UBICACIÓN" && (
                        <p className="mt-0.5 text-[10.5px] font-mono text-primary font-bold">
                          📍 Ubic. 1001: {it.ubicacion}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                        <span className="text-xs font-bold text-primary">
                          {formatCurrency(itemPrice)}{" "}
                          <span className="font-normal text-muted-foreground">c/u</span>
                        </span>
                        {tierInfo.tier === "descuento_30" && pvp > itemPrice && (
                          <span className="text-[11px] text-muted-foreground line-through">
                            {formatCurrency(pvp)}
                          </span>
                        )}
                        {tierInfo.tier === "descuento_30" && (
                          <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                            -30% Detal
                          </span>
                        )}
                        {tierInfo.tier === "mayorista" && (
                          <span className="rounded bg-primary/10 px-1 py-0.2 text-[9px] font-bold text-primary">
                            Mayorista
                          </span>
                        )}
                        {tierInfo.tier === "detal" && (
                          <span className="rounded bg-muted px-1 py-0.2 text-[9px] font-medium text-muted-foreground">
                            Detal
                          </span>
                        )}
                        <span className="text-[11px] text-muted-foreground">
                          (Subtotal: {formatCurrency(itemTotal)})
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setOrderQty(it.sku, it.cantidad - 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background transition-colors hover:bg-muted"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={it.saldo}
                        value={it.cantidad}
                        onChange={(e) => {
                          const targetVal = Number(e.target.value) || 0;
                          const res = setOrderQty(it.sku, targetVal);
                          if (res.clamped && targetVal > it.saldo) {
                            toast.error(
                              `Solo hay ${it.saldo} unidades disponibles de esta variante.`,
                              { id: `limit-${it.sku}` }
                            );
                          }
                        }}
                        className="w-12 rounded-lg border border-border bg-background py-1 text-center text-sm font-bold outline-none focus:border-accent"
                      />
                      <button
                        onClick={() => {
                          const res = setOrderQty(it.sku, it.cantidad + 1);
                          if (res.clamped) {
                            toast.error(
                              `Solo hay ${it.saldo} unidades disponibles de esta variante.`,
                              { id: `limit-${it.sku}` }
                            );
                          }
                        }}
                        disabled={it.cantidad >= it.saldo}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background transition-colors hover:bg-muted disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => removeOrderItem(it.sku)}
                        className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Eliminar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-border bg-muted/30 px-5 py-4">
          {order.length > 0 && (
            <div className="mb-4">
              <label htmlFor="customerName" className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                Nombre del Cliente
              </label>
              <input
                id="customerName"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ingresa el nombre del cliente para guardar el pedido"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-semibold outline-none focus:border-accent"
                disabled={isSaving}
              />
            </div>
          )}
          <div className="mb-3 space-y-1.5 rounded-xl border border-border/60 bg-background/60 p-3 text-xs">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Subtotal Detal (PVP):</span>
              <span className={totalSavings > 0 ? "line-through" : "font-semibold text-foreground"}>
                {formatCurrency(subtotalDetal)}
              </span>
            </div>

            {totalSavings > 0 && (
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                <span>Ahorro aplicado ({tierInfo.label}):</span>
                <span>-{formatCurrency(totalSavings)}</span>
              </div>
            )}

            {summary.descuentoFinanciero && summary.valorDescuentoFinanciero > 0 && (
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                <span>Dto. Financiero (10% s/subtotal sin IVA):</span>
                <span>-{formatCurrency(summary.valorDescuentoFinanciero)}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t border-border/60 text-sm font-extrabold text-foreground">
              <span>Total Cotización:</span>
              <span className="text-lg text-primary">{formatCurrency(totalAmount)}</span>
            </div>

            {totalUsd > 0 && (
              <div className="flex items-center justify-between pt-1 border-t border-dashed border-border/40 text-[11px] text-muted-foreground">
                <span>Ref. Total USD (sin descuentos):</span>
                <span className="font-bold text-foreground">{formatUsd(totalUsd)}</span>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2.5">
            {/* Fila 1: Vaciar y Descargar Excel */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (order.length === 0) return;
                  if (confirm("¿Vaciar el pedido?")) clearOrder();
                }}
                disabled={order.length === 0 || isSaving}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" />
                Vaciar
              </button>
              <button
                type="button"
                onClick={handleDownloadOnly}
                disabled={order.length === 0 || isSaving}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/15 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-primary transition-all hover:bg-accent/25 disabled:opacity-40"
                title="Descargar archivo en formato Excel (.xls) para subir pedidos"
              >
                <Download className="h-4 w-4" />
                <span>Descargar Excel (.xls)</span>
              </button>
            </div>

            {/* Fila 2: Botón ROJO arriba del botón verde para Exportar Ubicaciones del Pedido */}
            <div className="w-full flex rounded-xl shadow-md overflow-hidden bg-red-600 text-white hover:bg-red-700 transition-all">
              <button
                type="button"
                onClick={() => handleExportUbicacionesOrder("xlsx")}
                disabled={order.length === 0 || isSaving}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-extrabold text-white hover:bg-red-700 active:scale-98 transition-all disabled:opacity-40"
                title="Exportar archivo Excel (.xlsx) con las referencias del pedido y su ubicación en Bodega 1001"
              >
                <MapPin className="h-4 w-4 shrink-0 text-white" />
                <span>Exportar Ubicaciones del Pedido (Bodega 1001)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportUbicacionesOrder("csv")}
                disabled={order.length === 0 || isSaving}
                className="inline-flex items-center justify-center px-3.5 py-3 text-xs font-black text-white border-l border-red-500 hover:bg-red-800 transition-all disabled:opacity-40"
                title="Descargar archivo plano CSV con las referencias y su ubicación"
              >
                .CSV
              </button>
            </div>

            {/* Fila 3: Cotizador Completo en color verde */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCotizador?.(customerName.trim());
              }}
              disabled={order.length === 0 || isSaving}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-700 active:scale-98 transition-all disabled:opacity-40"
              title="Abrir cotizador para exportar en PDF o Excel en COP o USD"
            >
              <Calculator className="h-4 w-4" />
              <span>Cotizador (Generar PDF o Excel en COP / USD)</span>
            </button>

            {/* Fila 4: Guardar en Base de Datos */}
            <button
              type="button"
              onClick={handleSaveToDb}
              disabled={order.length === 0 || isSaving}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-accent-foreground shadow-sm transition-transform hover:scale-[1.01] active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
            >
              <Save className="h-4 w-4" />
              {isSaving ? "Guardando..." : "Guardar Pedido en Base de Datos"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FilterDropdown({
  label,
  options,
  selected,
  onToggle,
  onClear,
  renderOption,
  defaultBadge,
  hint,
}: {
  label: string;
  options: string[];
  selected: Set<string>;
  onToggle: (value: string) => void;
  onClear: () => void;
  renderOption?: (value: string) => string;
  defaultBadge?: string;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [filterSearch, setFilterSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const count = selected.size;
  const filteredOptions = filterSearch.trim()
    ? options.filter((o) => {
        const text = renderOption ? renderOption(o) : o;
        return text.toLowerCase().includes(filterSearch.toLowerCase().trim());
      })
    : options;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground shadow-xs transition-colors hover:border-accent"
      >
        <span>
          {label}
          {count > 0 ? (
            <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
              {count}
            </span>
          ) : defaultBadge ? (
            <span className="ml-1.5 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground border border-border/60">
              {defaultBadge}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 w-64 rounded-xl border border-border bg-card p-2 shadow-md">
          <div className="mb-1 flex items-center justify-between px-2 py-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
            {count > 0 && (
              <button
                onClick={() => {
                  onClear();
                }}
                className="text-[10px] font-semibold text-accent hover:underline"
              >
                Limpiar
              </button>
            )}
          </div>
          {hint && (
            <p className="px-2 pb-1.5 text-[10.5px] leading-tight text-muted-foreground">
              {hint}
            </p>
          )}
          {options.length > 5 && (
            <div className="px-2 pb-1.5 pt-0.5">
              <input
                type="text"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                placeholder={`Buscar ${label.toLowerCase()}...`}
                className="w-full px-2 py-1 text-xs rounded-md border border-border bg-background text-foreground outline-none focus:border-accent"
              />
            </div>
          )}
          <div className="max-h-60 overflow-y-auto pr-1">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => {
                const active = selected.has(option);
                return (
                  <label
                    key={option}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-foreground transition-colors hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => onToggle(option)}
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    <span className="capitalize">
                      {renderOption ? renderOption(option) : option}
                    </span>
                  </label>
                );
              })
            ) : (
              <div className="py-2 text-center text-xs text-muted-foreground">
                No hay resultados
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

function ReferenceCard({
  group,
  allGroups,
  disabledBodegasUpper,
  onPreviewImage,
  onPreviewProduct,
  onOpenCotizador,
}: {
  group: ReferenceGroup;
  allGroups?: ReferenceGroup[];
  disabledBodegasUpper?: Set<string>;
  onPreviewImage?: (img: {
    src: string;
    alt: string;
    description: string;
    refCode: string;
    shopifyUrl?: string;
    descriptionHtml?: string;
  }) => void;
  onPreviewProduct?: (product: ReferenceGroup) => void;
  onOpenCotizador?: () => void;
}) {
  // Query Shopify search suggestion API to fetch product image and official description in live mode
  const { data: shopifyProduct, isLoading } = useQuery({
    queryKey: ["shopifyProduct", group.referencia],
    queryFn: () => getShopifyProductImage({ data: group.referencia }),
    staleTime: 1000 * 60 * 60, // Cache for 1 hour
    enabled: !!group.referencia, // Query Shopify for official product copy and details
  });

  const [localBodega, setLocalBodega] = useState<string | null>(null);

  const addAllSizesToQuotation = (e: React.MouseEvent) => {
    e.stopPropagation();
    let addedCount = 0;
    for (const v of group.variantes) {
      if (v.saldo > 0) {
        addOrderItem(
          {
            sku: v.sku,
            referencia: group.referencia,
            descripcion: group.descripcion,
            talla: v.talla,
            color: v.color || "Sin color",
            codColor: v.codColor,
            pvm: group.pvm || v.pvm || 0,
            pvp: group.pvp || v.pvp || 0,
            pvpUsd: group.pvpUsd || v.pvpUsd || 0,
            precioUsd: group.precioUsd || v.precioUsd || 0,
            saldo: v.saldo,
            ubicacion: getWarehouseLocation(group) || v.ubicaciones || "",
          },
          1
        );
        addedCount++;
      }
    }
    if (addedCount > 0) {
      toast.success(`Añadida(s) ${addedCount} variante(s) de ${group.referencia} a la cotización`);
      onOpenCotizador?.();
    } else {
      toast.error(`No hay unidades disponibles para cotizar en ${group.referencia}`);
    }
  };

  const imageUrl = group.imageUrl || shopifyProduct?.imageUrl;
  const shopifyUrl = shopifyProduct?.shopifyUrl;

  // Group variants by color
  const variantsByColor = useMemo(() => {
    const grouped: Record<string, VariantGroup[]> = {};
    for (const v of group.variantes) {
      let activeSaldo = v.saldo;
      if (localBodega && v.saldosPorBodega) {
        activeSaldo = v.saldosPorBodega[localBodega] || 0;
      }
      
      if (activeSaldo <= 0) continue;
      
      const vCopy = { ...v, saldo: activeSaldo };
      const color = vCopy.color || "Sin color";
      
      if (!grouped[color]) grouped[color] = [];
      grouped[color].push(vCopy);
    }
    // Sort colors alphabetically
    return Object.entries(grouped).sort((a, b) => a[0].localeCompare(b[0]));
  }, [group.variantes, localBodega]);

  // Completa el Look logic
  const crossSellSuggestions = useMemo(() => {
    if (!allGroups) return [];
    
    // Check if this is a pant (lines T, B, P, R)
    const pantInitial = group.referencia.charAt(0).toUpperCase();
    const isPant = ["T", "B", "P", "R"].includes(pantInitial);
    if (!isPant) return [];

    // Get all colors of this pant that are currently in stock
    const availableColors = new Set(variantsByColor.map(([color]) => color.toUpperCase()));
    if (availableColors.size === 0) return [];

    // Find tops (not pants, matching color)
    const topsWithScore: { group: ReferenceGroup; matchingStock: number }[] = [];
    
    allGroups.forEach((g) => {
      if (g.referencia === group.referencia) return;
      
      // M is for Muestras/fake items.
      const topInitial = g.referencia.charAt(0).toUpperCase();
      if (topInitial === "M") return;

      // Ensure men's pants (R) only get men's tops (R) recommendations,
      // and women's pants (T, B, P) do not get men's tops (R).
      if (pantInitial === "R" && topInitial !== "R") return;
      if (pantInitial !== "R" && topInitial === "R") return;

      // Ensure Plus Size pants (P) only get Plus Size tops (P) recommendations,
      // and regular pants do not get Plus Size tops (P).
      if (pantInitial === "P" && topInitial !== "P") return;
      if (pantInitial !== "P" && topInitial === "P") return;

      // Only recommend products that have an image
      if (!g.imageUrl) return;

      const desc = (g.descripcion || "").toUpperCase();
      const isRealTopGarment = 
        desc.includes("BLUSA") || desc.includes("CHAQUETA") || desc.includes("CAMISETA") ||
        desc.includes("BODY") || desc.includes("CROP") || desc.includes("TOP") ||
        desc.includes("CHALECO") || desc.includes("BUSO") || desc.includes("CAMISERO") ||
        desc.includes("SUETER");

      if (!isRealTopGarment) return;

      // Calculate score based on color match and stock
      let score = 0;
      let hasExactMatch = false;
      let hasNeutralMatch = false;
      let relevantStock = 0;

      g.variantes.forEach((v) => {
        const topColor = (v.color || "Sin color").toUpperCase();
        
        // Exact/flexible match with pant color
        const isMatch = Array.from(availableColors).some(ac => 
          ac.includes(topColor) || topColor.includes(ac)
        );
        
        // Neutral colors go well with anything
        const isNeutral = ["BLANCO", "NEGRO", "CRUDO", "BEIGE", "ARENA", "BLANCA"].some(nc => topColor.includes(nc));

        if (isMatch) {
          hasExactMatch = true;
          relevantStock += v.saldo;
        } else if (isNeutral) {
          hasNeutralMatch = true;
          relevantStock += v.saldo;
        }
      });

      if (hasExactMatch) {
        score = 100000 + relevantStock;
      } else if (hasNeutralMatch) {
        score = 50000 + relevantStock;
      } else {
        // Fallback: Just any top with stock
        score = g.totalSaldo;
      }

      if (score > 0) {
        topsWithScore.push({ group: g, matchingStock: score }); // using matchingStock prop as score
      }
    });

    // Sort by the stock of the MATCHING color specifically, descending
    topsWithScore.sort((a, b) => b.matchingStock - a.matchingStock);
    
    // Take the top 15 highest-stock candidates to add variety
    const topCandidates = topsWithScore.slice(0, 15).map(t => t.group);

    // Deterministic shuffle based on the current product's reference so it doesn't flicker
    let hash = 0;
    for (let i = 0; i < group.referencia.length; i++) {
      hash = Math.imul(31, hash) + group.referencia.charCodeAt(i) | 0;
    }
    const rand = () => {
      hash = Math.imul(1664525, hash) + 1013904223 | 0;
      return (hash >>> 0) / 4294967296;
    };

    topCandidates.sort(() => rand() - 0.5);

    // Return exactly up to 3
    return topCandidates.slice(0, 3);
  }, [allGroups, group.referencia, variantsByColor]);

  // Click-to-copy SKU handler
  const copySku = (sku: string, talla: string, color: string) => {
    if (!sku) return;
    navigator.clipboard.writeText(sku);
    toast.success(`SKU Copiado: ${sku} (${color} - Talla ${talla})`, {
      duration: 2000,
    });
  };

  return (
    <article className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-sm hover:shadow-lg hover:border-border transition-all duration-500 flex flex-col md:flex-row mb-6">
      {/* Product Image Section */}
      <div className={`relative w-full shrink-0 overflow-hidden border-b md:border-b-0 md:border-r border-border/50 bg-muted/10 transition-all duration-300 ${
        imageUrl ? "md:w-64 lg:w-72 aspect-[3/4] md:aspect-auto md:min-h-[300px]" : "md:w-48 flex flex-col items-center justify-center p-3"
      }`}>
        {isLoading ? (
          <div className="absolute inset-0 bg-muted/60 animate-pulse flex items-center justify-center min-h-[160px] w-full">
            <Boxes className="h-8 w-8 text-accent animate-spin" />
          </div>
        ) : imageUrl ? (
          <button
            onClick={() => {
              if (onPreviewImage) {
                onPreviewImage({
                  src: imageUrl,
                  alt: group.descripcion,
                  description: group.descripcion,
                  refCode: group.referencia,
                  shopifyUrl: shopifyUrl || undefined,
                  descriptionHtml: shopifyProduct?.bodyHtml || undefined,
                });
              }
            }}
            className="block h-full w-full group relative cursor-zoom-in overflow-hidden"
            title="Click para ampliar imagen"
          >
            <img
              src={imageUrl}
              alt={group.descripcion}
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-background/95 text-foreground shadow-xl transition-transform duration-500 scale-75 group-hover:scale-100">
                <Eye className="h-6 w-6" />
              </div>
            </div>
          </button>
        ) : (
          <div className="flex flex-col items-center justify-center text-muted-foreground/30 p-4 border border-dashed border-muted-foreground/20 rounded-2xl w-full h-full min-h-[120px] m-4">
            <Shirt className="h-8 w-8 mb-1.5 text-muted-foreground/35 stroke-1" />
            <span className="text-[11px] font-semibold text-center select-none text-muted-foreground/50">Sin foto</span>
          </div>
        )}
      </div>

      {/* Product Info Section */}
      <div className="flex-1 flex flex-col justify-between p-1">
        {/* Card Header */}
        <div className="px-5 py-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="rounded-md bg-foreground px-2.5 py-1 font-mono text-xs font-bold text-background tracking-wider shadow-sm">
                {group.referencia}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">
                <Boxes className="h-3.5 w-3.5" />
                {localBodega ? (group.saldosPorBodega[localBodega] || 0) : group.totalSaldo} uds.
              </span>
              {Object.entries(group.saldosPorBodega)
                .filter(([bodega]) => !disabledBodegasUpper?.has(normalizeBodegaName(bodega)))
                .map(([bodega, saldo]) => {
                const isSelected = localBodega === bodega;
                const ubicacion =
                  group.ubicacionesPorBodega?.[bodega] ||
                  (isMainWarehouseBodega(bodega) ? getWarehouseLocation(group) : undefined);
                return (
                  <button 
                    key={bodega}
                    onClick={() => setLocalBodega(isSelected ? null : bodega)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                      isSelected 
                        ? "bg-accent text-accent-foreground border-accent hover:bg-accent/90" 
                        : "bg-accent/10 text-accent border-accent/20 hover:bg-accent/20"
                    }`}
                    title={
                      ubicacion
                        ? `${bodega}: ${saldo} uds · Ubicación: ${ubicacion}`
                        : `Ver stock solo en ${bodega}`
                    }
                  >
                    <span>{bodega}: {saldo}</span>
                  </button>
                );
              })}
            </div>
            {group.ubicacionesPorBodega && Object.keys(group.ubicacionesPorBodega).length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 mb-2 text-xs">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  <span>Ubicaciones:</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {Object.entries(group.ubicacionesPorBodega).map(([bName, uLoc]) => {
                    const isSelected = localBodega === bName;
                    return (
                      <span
                        key={bName}
                        onClick={() => setLocalBodega(isSelected ? null : bName)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-mono border transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-accent text-accent-foreground border-accent font-bold shadow-xs"
                            : "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20"
                        }`}
                        title={`Filtrar inventario por ${bName}`}
                      >
                        <strong className="text-foreground/80 font-semibold">{bName}:</strong>
                        <span className="font-bold">{uLoc}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : (() => {
              const warehouseUbi = getWarehouseLocation(group);
              if (!warehouseUbi) return null;
              return (
                <div className="flex flex-wrap items-center gap-1.5 mb-2 text-xs">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <MapPin className="h-3.5 w-3.5 text-primary" />
                    <span>Ubicación:</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-mono font-bold border bg-primary/10 text-primary border-primary/20 shadow-xs">
                    <span>{warehouseUbi}</span>
                  </span>
                </div>
              );
            })()}
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mt-2">
              <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight uppercase">
                {group.descripcion}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={addAllSizesToQuotation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card hover:bg-muted px-2.5 py-1 text-xs font-bold text-foreground transition-colors shadow-sm"
                  title="Agregar variantes disponibles y abrir Cotizador"
                >
                  <Calculator className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Cotizar Prenda</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Pricing Cards */}
        {(() => {
          const precioDetalUsd =
            group.pvpUsd && group.pvpUsd > 0
              ? group.pvpUsd
              : calcularPrecioDetalUsd(group.pvp, group.pvm, group.precioUsd);
          const tieneMayoristaUsd = !!group.precioUsd && group.precioUsd > 0;
          const tieneDetalUsd = precioDetalUsd > 0;
          const visibleCards =
            2 + (tieneDetalUsd ? 1 : 0) + (tieneMayoristaUsd ? 1 : 0);
          const gridColsClass =
            visibleCards >= 4
              ? "sm:grid-cols-2 lg:grid-cols-4"
              : visibleCards === 3
                ? "sm:grid-cols-3"
                : "sm:grid-cols-2";
          return (
            <div className={`px-5 pb-4 grid grid-cols-1 ${gridColsClass} gap-3`}>
              {/* Izquierda: precios detal */}
              <PriceBlock
                label="Precio Detal (PVP)"
                value={formatCurrency(group.pvp)}
              />
              {tieneDetalUsd && (
                <PriceBlock
                  label="Precio Detal Dólares (USD)"
                  value={formatUsd(precioDetalUsd)}
                  badge="Minorista USD"
                />
              )}
              {/* Derecha: precios mayoristas */}
              <PriceBlock
                label="Precio Mayorista (PVM) - IVA incluido"
                value={formatCurrency(group.pvm)}
                badge="Mayorista"
                highlight
              />
              {tieneMayoristaUsd && (
                <PriceBlock
                  label="Precio Mayorista Dólares (USD)"
                  value={formatUsd(group.precioUsd!)}
                  badge="Mayorista USD"
                />
              )}
            </div>
          );
        })()}

        {/* Quotation Tiers Helper Banner */}
        <div className="mx-5 mb-4 rounded-xl border border-border/70 bg-muted/25 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-foreground mb-1.5 text-[11px] uppercase tracking-wider">
            <Tag className="h-3.5 w-3.5 text-primary" />
            <span>Condiciones de cotización por volumen</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px]">
            <div className="flex items-center justify-between rounded-lg bg-background/80 px-2.5 py-1.5 border border-border/60">
              <span className="text-muted-foreground">&lt; 12 unidades:</span>
              <span className="font-semibold text-foreground">Precio Detal</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1.5 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400">
              <span className="font-semibold">12 a 23 unidades:</span>
              <span className="font-extrabold">30% Dto Detal</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-primary/10 px-2.5 py-1.5 border border-primary/20 text-primary">
              <span className="font-semibold">≥ 24 unidades:</span>
              <span className="font-extrabold">Precio Mayorista</span>
            </div>
          </div>
          <p className="mt-1.5 text-[10px] text-muted-foreground">
            * El descuento aplica únicamente sobre el precio detal (COP). Los precios en dólares (USD) son fijos y no reciben descuento.
          </p>
        </div>

        {/* Inventory Header */}
        <div className="px-5 py-3 border-t border-border flex items-center bg-muted/10">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
            Disponibilidad de Inventario
          </span>
        </div>

        {/* Variants Content (Grid Matrix Only) */}
        <div className="p-5 space-y-4 border-t border-border">
          {variantsByColor.map(([color, variants]) => (
            <div
              key={color}
              className="flex flex-col sm:flex-row sm:items-start gap-4 border-b border-border/50 last:border-0 pb-5 last:pb-0"
            >
              <div className="flex items-center gap-3 w-40 shrink-0 pt-1">
                <div 
                  className="h-4 w-4 rounded-full shadow-inner border border-black/10 ring-2 ring-transparent group-hover:ring-accent/30 transition-all"
                  style={{ backgroundColor: colorToHex(color) }}
                />
                <span className="text-[13px] font-bold text-foreground capitalize tracking-tight">
                  {color}
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5 flex-1">
                {variants.map((v) => {
                  const hasStock = v.saldo > 0;

                  let badgeColor = "bg-muted/30 text-muted-foreground/40 border-transparent opacity-50 cursor-not-allowed";
                  if (hasStock) {
                    badgeColor = "bg-background text-foreground border-border hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-all";
                  }

                  return (
                    <div key={v.sku} className={`inline-flex items-stretch shadow-xs rounded-xl group/btn transition-all ${hasStock ? 'hover:shadow-sm' : ''}`}>
                      <button
                        disabled={!hasStock}
                        onClick={() => copySku(v.sku, v.talla, color)}
                        className={`inline-flex items-center gap-2 border px-3 py-1.5 ${hasStock ? "rounded-l-xl border-r-0" : "rounded-xl"} text-[11.5px] font-bold duration-200 relative ${badgeColor}`}
                        title={
                          hasStock
                            ? `Click para copiar SKU: ${v.sku}${
                                localBodega && v.ubicacionesPorBodega?.[localBodega]
                                  ? ` | Ubicación en ${localBodega}: ${v.ubicacionesPorBodega[localBodega]}`
                                  : v.ubicaciones
                                  ? ` | Ubicación: ${v.ubicaciones}`
                                  : getWarehouseLocation(group)
                                  ? ` | Ubicación Bodega 1001: ${getWarehouseLocation(group)}`
                                  : ""
                              }`
                            : "Sin stock disponible"
                        }
                      >
                        <span className="tracking-wide">Talla {v.talla}</span>
                        <span className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-md text-[10px] font-extrabold shadow-inner ${
                          !hasStock ? "bg-muted text-muted-foreground/40" : "bg-primary/10 text-primary border border-primary/10"
                        }`}>
                          {v.saldo}
                        </span>
                        {hasStock && (
                          <Copy className="h-3 w-3 opacity-0 group-hover/btn:opacity-50 transition-opacity ml-0.5" />
                        )}
                      </button>
                      {hasStock && (
                        <button
                          onClick={() => {
                            const result = addOrderItem({
                              sku: v.sku,
                              referencia: group.referencia,
                              descripcion: group.descripcion,
                              talla: v.talla,
                              color,
                              codColor: v.codColor,
                              pvm: group.pvm || v.pvm || 0,
                              pvp: group.pvp || v.pvp || 0,
                              pvpUsd: group.pvpUsd || v.pvpUsd || 0,
                              precioUsd: group.precioUsd || v.precioUsd || 0,
                              saldo: v.saldo,
                              ubicacion: getWarehouseLocation(group) || v.ubicaciones || "",
                            });
                            if (result.success) {
                              if (result.isLimit) {
                                toast.warning(
                                  `Añadido: ${group.referencia} ${color} T${v.talla} (${result.currentQty} uds. - Límite de stock alcanzado)`,
                                  { duration: 2500 }
                                );
                              } else {
                                toast.success(
                                  `Añadido: ${group.referencia} ${color} T${v.talla} (Total: ${result.currentQty} uds.)`,
                                  { duration: 1500 }
                                );
                              }
                            } else {
                              toast.error(
                                `No se pueden añadir más unidades de ${group.referencia} (Talla ${v.talla}). Stock máximo disponible en inventario: ${v.saldo}`,
                                { duration: 3000 }
                              );
                            }
                          }}
                          className="inline-flex items-center rounded-r-xl border border-accent bg-accent px-2 text-accent-foreground transition-colors hover:bg-accent/90"
                          title="Añadir al pedido"
                          aria-label="Añadir al pedido"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Completa el Look Section */}
        {crossSellSuggestions.length > 0 && (
          <div className="mt-2 pt-6 border-t border-border/50 bg-gradient-to-b from-transparent to-accent/5 rounded-b-2xl px-5 pb-5">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xl animate-bounce">✨</span>
              <h4 className="font-black text-foreground text-sm uppercase tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">
                ¡Sugiere complementar su pedido!
              </h4>
              <div className="flex-1" />
              <span className="text-[10px] font-bold text-muted-foreground bg-muted px-2 py-1 rounded-md uppercase tracking-wider">
                Completa el Look
              </span>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {crossSellSuggestions.map((suggestion) => (
                <div 
                  key={suggestion.referencia}
                  className="flex gap-3 p-3 rounded-xl border border-border bg-card/50 hover:bg-accent/5 hover:border-accent/30 transition-all cursor-pointer group"
                  onClick={() => {
                    if (onPreviewProduct) {
                      onPreviewProduct(suggestion);
                    } else if (onPreviewImage && suggestion.imageUrl) {
                      onPreviewImage({
                        src: suggestion.imageUrl,
                        alt: suggestion.descripcion,
                        description: `Combinación: ${suggestion.descripcion}`,
                        refCode: suggestion.referencia
                      });
                    } else {
                      toast.info(`Busca la referencia ${suggestion.referencia} para ver tallas disponibles.`);
                    }
                  }}
                >
                  <div className="w-16 h-20 shrink-0 bg-muted/30 rounded-lg overflow-hidden relative">
                    {suggestion.imageUrl ? (
                      <img 
                        src={suggestion.imageUrl} 
                        alt={suggestion.referencia}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground/40 bg-accent/5">
                        <Shirt className="h-6 w-6 mb-1" />
                        <span className="text-[9px] font-medium tracking-wider">SIN FOTO</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col flex-1 overflow-hidden">
                    <div className="text-xs font-bold text-foreground truncate">
                      {suggestion.referencia}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate mb-1" title={suggestion.descripcion}>
                      {suggestion.descripcion}
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs font-extrabold text-primary">
                        {formatCurrency(suggestion.pvm)}
                      </span>
                      <span className="text-[9px] bg-accent/10 text-accent-foreground px-1.5 py-0.5 rounded-md font-medium">
                        Stock: {suggestion.totalSaldo}
                      </span>
                    </div>
                    <div className="mt-auto pt-1">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-accent/10 text-accent group-hover:bg-accent group-hover:text-accent-foreground rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Info</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </article>
  );
}

/**
 * Precio detal en USD. La TRM no se guarda en la base: el precio USD mayorista se
 * calcula al cargar como (PVM / 1.19 + 1000) / TRM. Se usa esa misma TRM implícita
 * y la misma fórmula sobre el PVP para obtener el detal en dólares.
 */
function calcularPrecioDetalUsd(pvp: number, pvm: number, precioUsdMayorista?: number): number {
  if (!precioUsdMayorista || precioUsdMayorista <= 0 || !pvp || !pvm) return 0;
  const baseMayorista = pvm / 1.19 + 1000;
  if (baseMayorista <= 0) return 0;
  const trm = baseMayorista / precioUsdMayorista;
  return Math.ceil(((pvp / 1.19 + 1000) / trm) * 100) / 100;
}

function PriceBlock({
  label,
  value,
  highlight,
  badge,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  badge?: string;
}) {
  return (
    <div className={`relative rounded-2xl border p-4 transition-all duration-300 ${
      highlight 
        ? "bg-primary/5 border-primary/30 shadow-md transform hover:-translate-y-0.5" 
        : "bg-card border-border/60 shadow-xs opacity-80 hover:opacity-100"
    }`}>
      {highlight && (
        <div className="absolute -top-2.5 right-4 bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm animate-pulse-slow">
          DESTACADO
        </div>
      )}
      <div className={`flex items-start gap-1.5 text-[10px] font-bold uppercase tracking-wider ${highlight ? "text-primary/80" : "text-muted-foreground/70"}`}>
        <Tag className="h-3.5 w-3.5 shrink-0 mt-[2px]" />
        <span className="leading-tight">{label}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={`text-2xl font-extrabold tracking-tighter ${
          highlight ? "text-primary" : "text-foreground/80"
        }`}>
          {value}
        </span>
        {badge ? (
          <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md uppercase tracking-wider select-none shrink-0 ${
            highlight ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
          }`}>
            {badge}
          </span>
        ) : (
          !highlight && (
            <span className="text-[9px] font-extrabold bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md uppercase tracking-wider select-none shrink-0">
              Minorista
            </span>
          )
        )}
      </div>
    </div>
  );
}

function OrderHistory({
  onOrderDeleted,
  voiceEnabled = false,
}: {
  onOrderDeleted?: () => void;
  voiceEnabled?: boolean;
}) {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchName, setSearchName] = useState("");

  const fetchOrdersList = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("orders")
        .select(`
          id,
          customer_name,
          total_amount,
          created_at,
          order_items (
            cantidad
          )
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setOrders(data || []);
    } catch (err: any) {
      toast.error(`Error al cargar el historial: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrdersList();
  }, [fetchOrdersList]);

  const handleDelete = async (id: string, name: string) => {
    if (
      !confirm(
        `¿Estás seguro de eliminar el pedido de "${name}"? Esto liberará las unidades reservadas en el inventario.`
      )
    ) {
      return;
    }

    try {
      toast.loading("Eliminando pedido…", { id: "delete-order" });
      await deleteOrderFromDb(id);
      toast.success("Pedido eliminado y stock liberado.", { id: "delete-order" });
      fetchOrdersList();
      onOrderDeleted?.();
    } catch (err: any) {
      toast.error(`No se pudo eliminar: ${err.message}`, { id: "delete-order" });
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchName.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => o.customer_name.toLowerCase().includes(q));
  }, [orders, searchName]);

  if (loading && orders.length === 0) {
    return (
      <div className="flex h-64 flex-col items-center justify-center text-center text-muted-foreground">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent mb-3" />
        <p className="text-sm">Cargando historial de pedidos…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search client name */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={searchName}
          onChange={(e) => setSearchName(e.target.value)}
          placeholder="Buscar pedidos por nombre del cliente..."
          className="w-full rounded-2xl border border-border bg-card py-4 pl-12 pr-20 text-base shadow-sm outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {searchName && (
            <button
              type="button"
              onClick={() => setSearchName("")}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg transition-colors"
              title="Limpiar búsqueda"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {voiceEnabled && <VoiceSearchButton onSearchResult={(val) => setSearchName(val)} />}
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-6 text-center text-muted-foreground">
          <Clock className="mb-3 h-10 w-10 opacity-30" />
          <p className="text-sm font-semibold">No se encontraron pedidos</p>
          <p className="text-xs text-muted-foreground/75 mt-1">
            {searchName ? "Prueba con otro nombre o término." : "Los pedidos guardados aparecerán aquí."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredOrders.map((o) => {
            const unitsCount =
              o.order_items?.reduce((s: number, i: any) => s + (i.cantidad || 0), 0) || 0;
            return (
              <div
                key={o.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm hover:border-accent/30 transition-all duration-150"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-foreground truncate">
                      {o.customer_name}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-accent dark:bg-accent/20">
                      {unitsCount} {unitsCount === 1 ? "unidad" : "unidades"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Pedido: {o.id.substring(0, 8).toUpperCase()}</span>
                    <span>•</span>
                    <span>{formatDateTime(o.created_at)}</span>
                  </div>
                  <p className="text-sm font-extrabold text-primary">
                    Total: {formatCurrency(o.total_amount)}
                  </p>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    onClick={() => downloadSavedOrder(o.id, o.customer_name)}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-foreground shadow-sm transition-transform hover:scale-105"
                  >
                    <Download className="h-4 w-4" />
                    <span>Descargar (.xls)</span>
                  </button>
                  <button
                    onClick={() => handleDelete(o.id, o.customer_name)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                    title="Eliminar pedido y liberar stock"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ImageModal({
  image,
  onClose,
}: {
  image: { src: string; alt: string; description: string; refCode: string; shopifyUrl?: string; descriptionHtml?: string };
  onClose: () => void;
}) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 rounded-full bg-black/40 p-2.5 text-white/80 hover:bg-black/60 transition-colors hover:text-white"
        aria-label="Cerrar vista"
      >
        <X className="h-6 w-6" />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-card border border-border shadow-2xl"
      >
        {/* Image wrapper */}
        <div className="relative flex-1 overflow-hidden bg-muted/20 flex items-center justify-center">
          <img
            src={image.src}
            alt={image.alt}
            className="max-h-[65vh] w-full object-contain"
          />
        </div>

        {/* Info footer */}
        <div className="bg-card border-t border-border p-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="rounded-md bg-primary px-2 py-0.5 font-mono text-xs font-bold text-primary-foreground tracking-wide">
                  {image.refCode}
                </span>
              </div>
              <h3 className="text-sm font-bold text-foreground leading-tight" title={image.description}>
                {image.description}
              </h3>
            </div>
            {image.shopifyUrl && (
              <a
                href={image.shopifyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground shadow-sm transition-transform hover:scale-105 active:scale-95 shrink-0"
              >
                <span>Tienda</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductModal({
  product,
  allGroups,
  disabledBodegasUpper,
  onPreviewImage,
  onPreviewProduct,
  onOpenCotizador,
  onClose,
}: {
  product: ReferenceGroup;
  allGroups?: ReferenceGroup[];
  disabledBodegasUpper?: Set<string>;
  onPreviewImage?: (img: any) => void;
  onPreviewProduct?: (product: ReferenceGroup) => void;
  onOpenCotizador?: () => void;
  onClose: () => void;
}) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md"
    >
      <div className="flex min-h-full items-center justify-center p-4 py-12 sm:p-6">
        <button
          onClick={onClose}
          className="fixed top-4 right-4 z-[60] rounded-full bg-black/40 p-2.5 text-white/80 hover:bg-black/60 transition-colors hover:text-white"
          aria-label="Cerrar"
        >
          <X className="h-6 w-6" />
        </button>

        <div 
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-4xl flex flex-col items-center animate-in fade-in zoom-in duration-300"
        >
          <div className="w-full">
            <ReferenceCard 
              group={product} 
              allGroups={allGroups} 
              disabledBodegasUpper={disabledBodegasUpper}
              onPreviewImage={onPreviewImage} 
              onPreviewProduct={onPreviewProduct} 
              onOpenCotizador={onOpenCotizador}
            />
          </div>
          
          <button
            onClick={onClose}
            className="mt-6 mb-12 rounded-full bg-white/10 px-8 py-3 font-semibold text-white backdrop-blur-md border border-white/20 hover:bg-white/20 transition-colors shadow-lg flex items-center gap-2"
          >
            <X className="h-5 w-5" />
            <span>Cerrar Vista</span>
          </button>
        </div>
      </div>
    </div>
  );
}
