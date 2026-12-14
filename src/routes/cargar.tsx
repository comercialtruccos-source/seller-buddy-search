import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Upload,
  ArrowLeft,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  FileWarning,
  Link2,
  Download,
  DollarSign,
  Bot,
  Mic,
  Warehouse,
  Building2,
  Check,
  X,
  Trash2,
  Filter,
  Layers,
  Search,
  BarChart3,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { Switch } from "@/components/ui/switch";

import {
  parseInventoryCsv,
  readCsvFileText,
  readUploadedFileText,
  saveInventory,
  updateAllPricesWithTrm,
  fetchBodegasFromDb,
  deleteBodegasFromDb,
  extractBodegasFromCsvText,
  loadInventory,
  groupByReferencia,
  isMainWarehouseBodega,
  normalizeBodegaName,
  exportUbicacionesBodega1001,
  exportUbicacionesBodega1001Csv,
} from "@/lib/inventory";
import { downloadCsvFromUrl } from "@/lib/shopify";

export const Route = createFileRoute("/cargar")({
  component: Cargar,
});

function Cargar() {
  const [dragActive, setDragActive] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncUrl, setSyncUrl] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("sync_csv_url") || "";
    }
    return "";
  });
  const [uploadedInfo, setUploadedInfo] = useState<{
    count: number;
    filename: string;
    skippedCount?: number;
    bodegas?: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pasteRef = useRef<HTMLTextAreaElement>(null);

  const [trmValue, setTrmValue] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("trm_value") || "4000";
    }
    return "4000";
  });

  const readVoiceFlag = (key: string) => {
    if (typeof window === "undefined") return true;
    const saved = localStorage.getItem(key);
    if (saved !== null) return saved === "true";
    const legacy = localStorage.getItem("voice_assistant_enabled");
    return legacy !== null ? legacy === "true" : true;
  };

  const [voiceSearchEnabled, setVoiceSearchEnabled] = useState<boolean>(true);
  const [voiceOrderEnabled, setVoiceOrderEnabled] = useState<boolean>(true);

  // Bodegas state management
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

  const disabledBodegasUpper = useMemo(() => {
    const set = new Set<string>();
    for (const b of Array.from(disabledBodegas)) {
      const norm = normalizeBodegaName(b);
      if (norm) set.add(norm);
    }
    return set;
  }, [disabledBodegas]);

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

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("disabled_bodegas_changed", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("disabled_bodegas_changed", handleStorageChange);
    };
  }, []);

  const [knownBodegas, setKnownBodegas] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("detected_document_bodegas");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch (e) {
        console.error("Error parsing detected_document_bodegas", e);
      }
    }
    return [];
  });
  const [bodegaSearch, setBodegaSearch] = useState<string>("");
  const [isPurgingBodegas, setIsPurgingBodegas] = useState(false);

  const persistDocumentBodegas = (list: string[]) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("detected_document_bodegas", JSON.stringify(list));
    }
  };

  // Fetch all existing real bodegas from Supabase on mount
  useEffect(() => {
    setVoiceSearchEnabled(readVoiceFlag("voice_search_enabled"));
    setVoiceOrderEnabled(readVoiceFlag("voice_order_assistant_enabled"));

    fetchBodegasFromDb()
      .then((dbBodegas) => {
        if (dbBodegas && dbBodegas.length > 0) {
          setKnownBodegas((prev) => {
            const merged = Array.from(new Set([...prev, ...dbBodegas])).sort((a, b) => a.localeCompare(b, "es"));
            persistDocumentBodegas(merged);
            return merged;
          });
        }
      })
      .catch((err) => {
        console.error("Error fetching bodegas from DB:", err);
      });
  }, []);

  const persistVoiceFlag = (key: string, checked: boolean, label: string) => {
    if (typeof window !== "undefined") {
      localStorage.setItem(key, String(checked));
      window.dispatchEvent(new Event("storage"));
    }
    toast.success(`${label} ${checked ? "activado" : "desactivado"} correctamente.`);
  };

  const handleToggleVoiceSearch = (checked: boolean) => {
    setVoiceSearchEnabled(checked);
    persistVoiceFlag("voice_search_enabled", checked, "Buscador por voz");
  };

  const handleToggleVoiceOrder = (checked: boolean) => {
    setVoiceOrderEnabled(checked);
    persistVoiceFlag("voice_order_assistant_enabled", checked, "Asistente de Pedidos por Voz");
  };

  const [isUpdatingPrices, setIsUpdatingPrices] = useState(false);

  const handleTrmChange = (val: string) => {
    setTrmValue(val);
    localStorage.setItem("trm_value", val);
  };

  const persistDisabledBodegas = (set: Set<string>) => {
    if (typeof window !== "undefined") {
      const arr = Array.from(set);
      localStorage.setItem("disabled_bodegas", JSON.stringify(arr));
      window.dispatchEvent(new CustomEvent("disabled_bodegas_changed", { detail: arr }));
      window.dispatchEvent(new Event("storage"));
    }
  };

  const handleToggleBodega = (bodegaName: string, enabled: boolean) => {
    setDisabledBodegas((prev) => {
      const next = new Set<string>();
      const normTarget = normalizeBodegaName(bodegaName);
      for (const b of Array.from(prev)) {
        if (normalizeBodegaName(b) !== normTarget) {
          next.add(b);
        }
      }
      if (!enabled) {
        next.add(bodegaName.trim());
      }
      persistDisabledBodegas(next);
      return next;
    });

    toast.success(`Bodega "${bodegaName}" ${enabled ? "ACTIVADA" : "DESACTIVADA"}.`);
  };

  const handleEnableAllBodegas = () => {
    setDisabledBodegas(new Set());
    if (typeof window !== "undefined") {
      localStorage.removeItem("disabled_bodegas");
      window.dispatchEvent(new CustomEvent("disabled_bodegas_changed", { detail: [] }));
      window.dispatchEvent(new Event("storage"));
    }
    toast.success("Todas las bodegas han sido activadas exitosamente.");
  };

  const handleDisableAllBodegas = () => {
    const next = new Set(knownBodegas);
    setDisabledBodegas(next);
    persistDisabledBodegas(next);
    toast.success("Todas las bodegas han sido desactivadas para la vista/carga.");
  };

  const handleDisableAllExceptPrincipal = () => {
    const toDisable = knownBodegas.filter((b) => !isMainWarehouseBodega(b));
    const next = new Set(toDisable);
    setDisabledBodegas(next);
    persistDisabledBodegas(next);
    toast.success("Se activó únicamente la bodega Principal.");
  };

  const handlePurgeDisabledBodegasInDb = async () => {
    const toDelete = Array.from(disabledBodegas);
    if (toDelete.length === 0) {
      toast.info("No hay bodegas desactivadas seleccionadas.");
      return;
    }

    if (
      !confirm(
        `¿Estás seguro de eliminar permanentemente de Supabase todos los registros de las siguientes ${toDelete.length} bodegas desactivadas?\n\n` +
          toDelete.map((b) => `• ${b}`).join("\n")
      )
    ) {
      return;
    }

    try {
      setIsPurgingBodegas(true);
      toast.loading("Eliminando registros de bodegas desactivadas en Supabase…", {
        id: "purge-bodegas",
      });
      const count = await deleteBodegasFromDb(toDelete);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("storage"));
      }
      toast.success(
        `¡Éxito! Se eliminaron ${count} registros de bodegas desactivadas en la base de datos.`,
        { id: "purge-bodegas" }
      );
    } catch (error: any) {
      console.error(error);
      const errMsg = error.message || error.details || "error desconocido";
      toast.error(`Error al eliminar registros: ${errMsg}`, { id: "purge-bodegas" });
    } finally {
      setIsPurgingBodegas(false);
    }
  };

  const registerNewBodegasFromText = (text: string) => {
    const detected = extractBodegasFromCsvText(text);
    if (detected.length > 0) {
      setKnownBodegas(detected);
      persistDocumentBodegas(detected);
    }
  };

  const processAndSaveRows = async (parsed: ReturnType<typeof parseInventoryCsv>, sourceName: string) => {
    // 1. Auto-discover ONLY the bodegas present in the parsed document
    const fileBodegas = Array.from(new Set(parsed.map((r) => (r.bodega || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
    if (fileBodegas.length > 0) {
      setKnownBodegas((prev) => {
        const merged = Array.from(new Set([...prev, ...fileBodegas])).sort((a, b) => a.localeCompare(b, "es"));
        persistDocumentBodegas(merged);
        return merged;
      });
    }

    // 2. Filter rows according to active/disabled bodegas selection
    const activeRows = parsed.filter((r) => {
      const bNorm = normalizeBodegaName(r.bodega || "PRINCIPAL 1004");
      return !disabledBodegasUpper.has(bNorm);
    });

    if (activeRows.length === 0) {
      toast.error(
        "Todas las bodegas presentes en el archivo están desactivadas en tu configuración. Activa al menos una bodega en el panel de 'Bodegas Activas' para continuar."
      );
      return false;
    }

    const skippedCount = parsed.length - activeRows.length;

    toast.loading("Guardando inventario en Supabase…", { id: "save-inventory" });
    await saveInventory(activeRows, Array.from(disabledBodegas));

    setUploadedInfo({
      count: activeRows.length,
      filename: sourceName,
      skippedCount,
      bodegas: fileBodegas,
    });

    let successMsg = `¡Éxito! Se cargaron ${activeRows.length} registros de ${fileBodegas.length} bodega(s): ${fileBodegas.join(", ")}.`;
    if (skippedCount > 0) {
      successMsg += ` (Se omitieron ${skippedCount} registros de bodegas desactivadas).`;
    }

    toast.success(successMsg, { id: "save-inventory", duration: 7000 });
    return true;
  };

  const handleUpdateAllPrices = async () => {
    const trmNum = parseFloat(trmValue);
    if (!trmValue || isNaN(trmNum) || trmNum <= 0) {
      toast.error("Por favor ingresa un valor de TRM válido y mayor a 0.");
      return;
    }

    try {
      setIsUpdatingPrices(true);
      toast.loading("Actualizando todos los precios en la base de datos…", { id: "update-prices" });
      const count = await updateAllPricesWithTrm(trmNum);
      toast.success(
        `¡Éxito! Se actualizaron los precios en dólares de ${count} registros con la TRM de $${trmNum.toLocaleString("es-CO")} COP.`,
        { id: "update-prices" }
      );
    } catch (error: any) {
      console.error(error);
      const errMsg = error.message || error.details || error.hint || "error desconocido";
      toast.error(`Error al actualizar los precios: ${errMsg}`, { id: "update-prices" });
    } finally {
      setIsUpdatingPrices(false);
    }
  };

  const downloadTemplateCsv = () => {
    const headers = [
      "Referencia",
      "Bodega",
      "Descripción",
      "Talla - Lote",
      "Color",
      "Saldo",
      "Talla",
      "CodColor",
      "UBICACIONES",
      "SKU",
      "PVM UNIT",
      "PVP UNIT",
      "PVP USD",
      "IMG",
    ];

    const sampleRows = [
      [
        "REF001",
        "PRINCIPAL 1004",
        "Pantalón Jean Vaquero",
        "02-01",
        "AZUL",
        "10",
        "02",
        "01",
        "A1-E2",
        "SKU-REF001-AZ-02",
        "45000",
        "85000",
        "25.00",
        "https://images.unsplash.com/photo-1542272604-787c3835535d?q=80&w=1000",
      ],
      [
        "REF001",
        "PRINCIPAL 1004",
        "Pantalón Jean Vaquero",
        "04-01",
        "AZUL",
        "5",
        "04",
        "01",
        "A1-E2",
        "SKU-REF001-AZ-04",
        "45000",
        "85000",
        "25.00",
        "https://images.unsplash.com/photo-1542272604-787c3835535d?q=80&w=1000",
      ],
    ];

    const csvContent = [
      headers.join(","),
      ...sampleRows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")),
    ].join("\n");

    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "plantilla_inventario.csv");
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Plantilla CSV descargada correctamente.");
  };

  const handleExportUbicaciones1001 = async (format: "xlsx" | "csv" = "xlsx") => {
    try {
      const inv = await loadInventory();
      if (!inv.rows || inv.rows.length === 0) {
        toast.error("No hay inventario cargado para exportar.");
        return;
      }
      const groups = groupByReferencia(inv.rows);
      if (format === "xlsx") {
        exportUbicacionesBodega1001(groups);
        toast.success(`Exportadas ${groups.length} referencias de Bodega 1001 en Excel (.xlsx)`);
      } else {
        exportUbicacionesBodega1001Csv(groups);
        toast.success(`Exportadas ${groups.length} referencias de Bodega 1001 en CSV`);
      }
    } catch (err: any) {
      console.error("Error al exportar ubicaciones:", err);
      toast.error(err?.message || "Ocurrió un error al exportar las ubicaciones.");
    }
  };

  const handleSyncFromUrl = async () => {
    const trimmedUrl = syncUrl.trim();
    if (!trimmedUrl) {
      toast.error("Por favor ingresa una URL válida.");
      return;
    }

    const trmNum = parseFloat(trmValue);
    if (!trmValue || isNaN(trmNum) || trmNum <= 0) {
      toast.error("Por favor ingresa un valor de TRM válido y mayor a 0 antes de sincronizar.");
      return;
    }

    try {
      setIsSyncing(true);
      setUploadedInfo(null);

      localStorage.setItem("sync_csv_url", trimmedUrl);
      toast.loading("Descargando inventario desde la URL…", { id: "save-inventory" });

      const text = await downloadCsvFromUrl({ data: trimmedUrl });
      registerNewBodegasFromText(text);

      const parsed = parseInventoryCsv(text, trmNum);

      if (parsed.length === 0) {
        toast.error("No se encontraron registros válidos. Verifica que la URL sea un CSV correcto.", {
          id: "save-inventory",
        });
        return;
      }

      await processAndSaveRows(parsed, "Enlace en la nube");
    } catch (error: any) {
      console.error(error);
      toast.error(`Error al sincronizar: ${error.message || "error desconocido"}`, {
        id: "save-inventory",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePasteText = async () => {
    const text = pasteRef.current?.value?.trim() || "";
    if (!text) {
      toast.error("Por favor pega el texto del inventario antes de continuar.");
      return;
    }

    if (text.toLowerCase().includes("recuperando datos") || text.toLowerCase().includes("retrieving data")) {
      toast.error(
        "Excel Online aún está preparando los datos. Por favor espera unos segundos en Excel, vuelve a copiar (Ctrl+C) y pega de nuevo.",
        { duration: 5000 }
      );
      return;
    }

    const trmNum = parseFloat(trmValue);
    if (!trmValue || isNaN(trmNum) || trmNum <= 0) {
      toast.error("Por favor ingresa un valor de TRM válido y mayor a 0 antes de cargar.");
      return;
    }

    try {
      setIsUploading(true);
      setUploadedInfo(null);

      registerNewBodegasFromText(text);

      const parsed = parseInventoryCsv(text, trmNum);

      if (parsed.length === 0) {
        toast.error("No se encontraron registros válidos o el formato es incorrecto.");
        setIsUploading(false);
        return;
      }

      const success = await processAndSaveRows(parsed, "Texto pegado desde el portapapeles");
      if (success && pasteRef.current) {
        pasteRef.current.value = "";
      }
    } catch (error: any) {
      console.error(error);
      const errMsg = error.message || error.details || error.hint || "error desconocido";
      toast.error(`Error al procesar el texto: ${errMsg}`, {
        id: "save-inventory",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    const isCsv = lowerName.endsWith(".csv");
    const isExcel = lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls") || lowerName.endsWith(".xlsm");

    if (!isCsv && !isExcel) {
      toast.error("Por favor, sube un archivo en formato Excel (.xlsx, .xls) o CSV (.csv).");
      return;
    }

    const trmNum = parseFloat(trmValue);
    if (!trmValue || isNaN(trmNum) || trmNum <= 0) {
      toast.error("Por favor ingresa un valor de TRM válido y mayor a 0 antes de cargar.");
      return;
    }

    try {
      setIsUploading(true);
      setUploadedInfo(null);

      const text = await readUploadedFileText(file);
      registerNewBodegasFromText(text);

      const parsed = parseInventoryCsv(text, trmNum);

      if (parsed.length === 0) {
        toast.error("El archivo no contiene referencias válidas o el formato es incorrecto.");
        setIsUploading(false);
        return;
      }

      await processAndSaveRows(parsed, file.name);
    } catch (error: any) {
      console.error(error);
      const errMsg = error.message || error.details || error.hint || "error desconocido";
      toast.error(`Ocurrió un error al procesar el archivo: ${errMsg}`, {
        id: "save-inventory",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  };

  const activeBodegasCount = knownBodegas.filter((b) => !disabledBodegasUpper.has(normalizeBodegaName(b))).length;
  const filteredKnownBodegas = knownBodegas.filter((b) =>
    b.toLowerCase().includes(bodegaSearch.toLowerCase().trim())
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Toaster position="top-center" richColors />

      {/* Header */}
      <header className="border-b border-border bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-4xl items-center gap-4 px-4 py-6">
          <Link
            to="/"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-accent/20 text-primary-foreground hover:bg-accent/30 transition-colors"
            title="Volver al buscador"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold leading-tight">Cargar Inventario</h1>
            <p className="text-sm text-primary-foreground/70">
              Actualiza las referencias en Supabase y gestiona las bodegas activas
            </p>
          </div>
          <div className="flex-1" />
          <Link
            to="/crm"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent/20 px-3.5 py-2 text-sm font-bold text-primary-foreground hover:bg-accent/30 transition-all"
          >
            <Users className="h-4 w-4" />
            CRM
          </Link>
          <Link
            to="/metricas"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent/20 px-3.5 py-2 text-sm font-bold text-primary-foreground hover:bg-accent/30 transition-all"
          >
            <TrendingUp className="h-4 w-4" />
            Métricas
          </Link>
          <Link
            to="/analiticas"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent/20 px-3.5 py-2 text-sm font-bold text-primary-foreground hover:bg-accent/30 transition-all"
          >
            <BarChart3 className="h-4 w-4" />
            Analíticas
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-3xl px-4 py-10 flex-1 w-full flex flex-col justify-center">
        <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
          <div>
            <h2 className="text-xl font-bold text-foreground mb-1 flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-accent" />
              Importar archivo de inventario
            </h2>
            <p className="text-sm text-muted-foreground">
              Sube un archivo CSV o pega el contenido desde Excel. El sistema detectará las bodegas automáticamente y <strong>sólo reemplazará</strong> las bodegas activadas en tu configuración.
            </p>
          </div>

          {/* MÓDULO: Control de Bodegas Activas */}
          <div className="bg-muted/40 border border-border rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Warehouse className="h-4 w-4 text-accent" />
                  Bodegas del Documento ({activeBodegasCount} de {knownBodegas.length} activadas)
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  Las tiendas y bodegas se extraen directamente del archivo que subas. Puedes desactivar las que no desees procesar.
                </p>
              </div>

              {knownBodegas.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleEnableAllBodegas}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-all cursor-pointer shadow-xs active:scale-95"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Activar todas</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisableAllExceptPrincipal}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-background text-muted-foreground hover:text-foreground border border-border transition-all cursor-pointer"
                  >
                    Solo Principal
                  </button>
                  <button
                    type="button"
                    onClick={handleDisableAllBodegas}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-muted text-muted-foreground hover:bg-muted/80 border border-border transition-all cursor-pointer"
                  >
                    Desactivar todas
                  </button>
                </div>
              )}
            </div>

            {knownBodegas.length === 0 ? (
              <div className="py-8 px-4 bg-background/50 rounded-lg border border-dashed border-border flex flex-col items-center justify-center gap-2 text-center">
                <Warehouse className="h-7 w-7 text-muted-foreground/60" />
                <span className="text-xs font-semibold text-foreground">
                  No hay bodegas detectadas aún
                </span>
                <span className="text-[11px] text-muted-foreground max-w-sm">
                  Las tiendas y bodegas se extraerán y activarán automáticamente al cargar o pegar tu archivo de inventario.
                </span>
              </div>
            ) : (
              <>
                {/* Buscador de Bodegas dentro del documento */}
                {knownBodegas.length > 4 && (
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" />
                    <input
                      type="text"
                      value={bodegaSearch}
                      onChange={(e) => setBodegaSearch(e.target.value)}
                      placeholder={`Buscar entre las ${knownBodegas.length} bodegas del documento…`}
                      className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground focus:border-accent focus:ring-1 focus:ring-accent outline-none"
                    />
                    {bodegaSearch && (
                      <button
                        type="button"
                        onClick={() => setBodegaSearch("")}
                        className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* Grid de Bodegas del documento */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {filteredKnownBodegas.length > 0 ? (
                    filteredKnownBodegas.map((bodegaName) => {
                      const isActive = !disabledBodegasUpper.has(normalizeBodegaName(bodegaName));
                      return (
                        <div
                          key={bodegaName}
                          className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                            isActive
                              ? "bg-background border-accent/40 shadow-2xs"
                              : "bg-muted/60 border-border/60 opacity-65"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            <Building2
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? "text-accent" : "text-muted-foreground"
                              }`}
                            />
                            <span className={`text-xs font-semibold truncate ${isActive ? "text-foreground" : "text-muted-foreground"}`} title={bodegaName}>
                              {bodegaName}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                isActive
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                  : "bg-muted text-muted-foreground border border-border"
                              }`}
                            >
                              {isActive ? "Activa" : "Inactiva"}
                            </span>
                            <Switch
                              checked={isActive}
                              onCheckedChange={(checked) => handleToggleBodega(bodegaName, checked)}
                            />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="col-span-2 text-center py-4 text-xs text-muted-foreground">
                      No se encontraron bodegas que coincidan con "{bodegaSearch}".
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Opción de Limpieza en Supabase */}
            {disabledBodegas.size > 0 && (
              <div className="mt-3 pt-3 border-t border-border/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground text-[11px] flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  Tienes {disabledBodegas.size} bodega(s) desactivada(s). ¿Deseas borrar su inventario actual de la base de datos?
                </span>
                <button
                  type="button"
                  onClick={handlePurgeDisabledBodegasInDb}
                  disabled={isPurgingBodegas}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/20 font-semibold text-[11px] transition-all cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isPurgingBodegas ? "Limpiando..." : "Eliminar de la BD"}
                </button>
              </div>
            )}
          </div>

          {/* Configuración de TRM */}
          <div className="bg-muted/40 border border-border rounded-xl p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
              <DollarSign className="h-4 w-4 text-accent" />
              Configuración de TRM (Manual)
            </h3>
            <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
              Configura el valor de la TRM para calcular automáticamente el precio mayorista en dólares de cada artículo (el precio detal en dólares se toma de la columna <strong>PVP USD</strong> del archivo).
              <br />
              <strong className="text-accent font-semibold">Fórmula:</strong>{" "}
              <code className="bg-background/80 px-1 py-0.5 rounded text-foreground border border-border/50 text-[11px]">
                ((Precio Mayorista / 1.19) + $1.000) / TRM
              </code>
            </p>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="relative w-36">
                  <span className="absolute left-3 top-2 text-sm text-muted-foreground font-medium">$</span>
                  <input
                    type="number"
                    value={trmValue}
                    onChange={(e) => handleTrmChange(e.target.value)}
                    placeholder="Ej. 4000"
                    min="1"
                    step="any"
                    disabled={isUpdatingPrices || isUploading || isSyncing}
                    className="w-full rounded-lg border border-border bg-background pl-7 pr-3 py-1.5 text-sm text-foreground focus:border-accent focus:ring-1 focus:ring-accent outline-hidden disabled:opacity-50"
                  />
                </div>
                <span className="text-xs text-muted-foreground">COP por Dólar</span>
              </div>

              <button
                onClick={handleUpdateAllPrices}
                disabled={isUpdatingPrices || isUploading || isSyncing || !trmValue}
                className="sm:ml-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-bold text-accent-foreground hover:bg-accent/90 transition-all shadow-xs active:scale-[0.98] disabled:opacity-50 select-none cursor-pointer"
              >
                {isUpdatingPrices ? "Actualizando precios..." : "Actualizar precios de la Plataforma"}
              </button>
            </div>
          </div>

          {/* Configuración de Asistentes de Voz */}
          <div className="bg-muted/40 border border-border rounded-xl p-4 shadow-xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Bot className="h-4 w-4 text-accent" />
              Módulos de Voz
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center justify-between p-3 rounded-lg bg-background border border-border">
                <div className="flex items-center gap-2 min-w-0 pr-2">
                  <Mic className="h-4 w-4 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-foreground truncate">Buscador por voz</span>
                </div>
                <Switch checked={voiceSearchEnabled} onCheckedChange={handleToggleVoiceSearch} />
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-background border border-border">
                <div className="flex items-center gap-2 min-w-0 pr-2">
                  <Bot className="h-4 w-4 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-foreground truncate">Asistente Pedidos</span>
                </div>
                <Switch checked={voiceOrderEnabled} onCheckedChange={handleToggleVoiceOrder} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadTemplateCsv}
              className="inline-flex items-center gap-2 text-xs font-bold text-accent hover:text-accent/80 transition-all border border-accent/20 bg-accent/5 px-3 py-1.5 rounded-lg hover:scale-[1.02] active:scale-95 shadow-xs cursor-pointer"
              title="Descargar archivo CSV de ejemplo con las columnas requeridas"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar plantilla/formato CSV
            </button>

            <div className="inline-flex rounded-lg shadow-xs overflow-hidden border border-primary/20 bg-primary/5 text-primary">
              <button
                type="button"
                onClick={() => handleExportUbicaciones1001("xlsx")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold hover:bg-primary/10 transition-colors cursor-pointer"
                title="Exportar archivo Excel (.xlsx) con Referencias y Ubicaciones de Bodega 1001"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Exportar Ubicaciones Bodega 1001 (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => handleExportUbicaciones1001("csv")}
                className="inline-flex items-center px-2 py-1.5 text-xs font-bold border-l border-primary/20 hover:bg-primary/10 transition-colors cursor-pointer"
                title="Exportar en formato CSV plano"
              >
                .CSV
              </button>
            </div>
          </div>

          {/* Drag & Drop Area */}
          <div
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            onClick={() => !isUploading && !isUpdatingPrices && fileInputRef.current?.click()}
            className={`relative border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center ${
              dragActive
                ? "border-accent bg-accent/10 scale-[1.02]"
                : "border-border hover:border-accent hover:bg-muted/50"
            } ${isUploading || isUpdatingPrices ? "pointer-events-none opacity-60" : ""}`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xls,application/vnd.ms-excel"
              className="hidden"
              onChange={onInputChange}
              disabled={isUploading || isUpdatingPrices}
            />

            <div
              className={`mb-4 flex h-16 w-16 items-center justify-center rounded-full transition-colors ${
                dragActive ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              <Upload className={`h-8 w-8 ${isUploading || isUpdatingPrices ? "animate-bounce" : ""}`} />
            </div>

            {isUploading ? (
              <div>
                <p className="font-semibold text-foreground">Procesando archivo...</p>
                <p className="text-xs text-muted-foreground mt-1">Por favor espera un momento</p>
              </div>
            ) : (
              <div>
                <p className="font-semibold text-foreground">
                  Arrastra tu archivo Excel o CSV aquí, o <span className="text-accent underline">búscalo</span>
                </p>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Soporta archivos en formato Excel (.xlsx, .xls) y CSV (.csv)
                </p>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="my-4 flex items-center justify-between">
            <span className="h-px bg-border flex-1" />
            <span className="text-[10px] font-extrabold text-muted-foreground/60 px-3 uppercase tracking-wider">
              O pegar texto
            </span>
            <span className="h-px bg-border flex-1" />
          </div>

          {/* Paste Block */}
          <div className="bg-muted/30 border border-border/80 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-accent" />
              Pegar desde Excel (Portapapeles)
            </h3>
            <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
              Si tienes problemas con archivos, selecciona tus datos en Excel, cópialos y pégalos aquí.
            </p>
            <div className="flex flex-col gap-3">
              <textarea
                ref={pasteRef}
                placeholder="Pega aquí el contenido de tu inventario (incluyendo la fila de encabezados)..."
                onChange={(e) => registerNewBodegasFromText(e.target.value)}
                className="w-full min-h-32 rounded-xl border border-border bg-background px-3.5 py-3 text-sm text-foreground focus:border-accent focus:ring-1 focus:ring-accent outline-none resize-y"
              />
              <button
                onClick={handlePasteText}
                disabled={isUploading || isUpdatingPrices || isSyncing}
                className="self-end inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:bg-primary/95 transition-all shadow-xs active:scale-[0.98] disabled:opacity-50 select-none cursor-pointer"
              >
                {isUploading ? "Procesando..." : "Cargar desde texto"}
              </button>
            </div>
          </div>

          {/* Divider */}
          <div className="my-4 flex items-center justify-between">
            <span className="h-px bg-border flex-1" />
            <span className="text-[10px] font-extrabold text-muted-foreground/60 px-3 uppercase tracking-wider">
              O sincronizar URL
            </span>
            <span className="h-px bg-border flex-1" />
          </div>

          {/* URL Sync Block */}
          <div className="bg-muted/30 border border-border/80 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
              <Link2 className="h-4 w-4 text-accent" />
              Sincronizar desde URL pública (CSV)
            </h3>
            <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
              Ingresa el enlace de tu Google Sheets publicado como CSV para sincronizar las cantidades sin descargar archivos.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={syncUrl}
                onChange={(e) => setSyncUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
                className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:ring-1 focus:ring-accent outline-hidden"
              />
              <button
                onClick={handleSyncFromUrl}
                disabled={isSyncing || isUploading || isUpdatingPrices || !syncUrl.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:bg-primary/95 transition-all shadow-xs active:scale-[0.98] disabled:opacity-50 select-none cursor-pointer"
              >
                {isSyncing ? "Sincronizando..." : "Sincronizar"}
              </button>
            </div>
            <div className="mt-3 text-[10px] text-muted-foreground/75 leading-relaxed bg-accent/5 rounded-lg p-2.5 border border-accent/10">
              <span className="font-bold text-accent">¿Cómo obtener este enlace?</span> En tu hoja de cálculo de Google Sheets, ve a{" "}
              <strong>Archivo &gt; Compartir &gt; Publicar en la Web</strong>. Elige todo el documento o una pestaña específica, selecciona el formato{" "}
              <strong>Valores separados por comas (.csv)</strong> y copia la URL generada.
            </div>
          </div>

          {/* Upload Status Card */}
          {uploadedInfo && (
            <div className="mt-6 flex items-start gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 p-4 text-emerald-800 dark:text-emerald-300 animate-fade-in">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-semibold text-sm">Carga completada con éxito</h4>
                <p className="text-xs mt-1">
                  Se ha actualizado la base de datos con <strong>{uploadedInfo.count}</strong> registros cargados desde <strong>{uploadedInfo.filename}</strong>.
                  {uploadedInfo.bodegas && uploadedInfo.bodegas.length > 0 && (
                    <span className="block mt-1.5 font-bold text-emerald-900 dark:text-emerald-200">
                      Bodegas detectadas en este documento ({uploadedInfo.bodegas.length}): {uploadedInfo.bodegas.join(", ")}
                    </span>
                  )}
                  {uploadedInfo.skippedCount && uploadedInfo.skippedCount > 0 ? (
                    <span className="block mt-1 text-emerald-700/80 font-medium">
                      (Se omitieron {uploadedInfo.skippedCount} registros de bodegas desactivadas).
                    </span>
                  ) : null}
                </p>
                <div className="mt-3">
                  <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold underline hover:no-underline">
                    Ir al buscador a verificar
                    <ArrowLeft className="h-3 w-3 rotate-180" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Formats and guidelines */}
          <div className="border-t border-border pt-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4" />
              Columnas requeridas del archivo CSV / Excel
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              El archivo CSV o texto copiado de Excel debe contener las siguientes columnas (incluyendo la cabecera):
            </p>
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              {[
                "Referencia",
                "Bodega",
                "Descripción",
                "Talla - Lote",
                "Color",
                "Saldo",
                "Talla",
                "CodColor",
                "UBICACIONES",
                "SKU",
                "PVM UNIT",
                "PVP UNIT",
                "PVP USD",
                "IMG",
              ].map((h) => (
                <span
                  key={h}
                  className={`rounded px-2 py-1 border ${
                    h === "UBICACIONES" || h === "PVP USD"
                      ? "bg-primary/10 text-primary border-primary/30 font-bold"
                      : "bg-muted text-foreground border-border"
                  }`}
                >
                  {h}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground/80 mt-3">
              💡 La columna <strong>UBICACIONES</strong> permite registrar la ubicación física de cada prenda y la columna <strong>PVP USD</strong> carga directamente el precio detal en dólares desde el documento.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
