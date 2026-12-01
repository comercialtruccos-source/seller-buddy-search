import { useEffect, useRef, useState } from "react";
import { ClipboardList, ExternalLink, Loader2, RefreshCw } from "lucide-react";

const SOLICITUD_SCRIPT_SRC = "https://truccosboard.lovable.app/embed/solicitud.js";
const SOLICITUD_FORM_ID = "369162512abf438c92ae7915cb55bff8";
const SOLICITUD_DIRECT_URL = `https://truccosboard.lovable.app/solicitud/${SOLICITUD_FORM_ID}`;

export function TruccoSolicitudEmbed() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setStatus("loading");
    container.innerHTML = "";

    // Remove stale script elements for this form so solicitud.js runs cleanly on mount/reload
    document
      .querySelectorAll(`script[data-form="${SOLICITUD_FORM_ID}"][src*="/embed/solicitud.js"]`)
      .forEach((el) => el.remove());

    let frameCleanup: (() => void) | undefined;

    const attachFrameListeners = (iframe: HTMLIFrameElement) => {
      const handleLoad = () => setStatus("ready");
      const handleError = () => setStatus("error");
      iframe.addEventListener("load", handleLoad);
      iframe.addEventListener("error", handleError);
      frameCleanup = () => {
        iframe.removeEventListener("load", handleLoad);
        iframe.removeEventListener("error", handleError);
      };
    };

    const observer = new MutationObserver(() => {
      const iframe = container.querySelector("iframe");
      if (iframe) {
        attachFrameListeners(iframe);
        observer.disconnect();
      }
    });

    observer.observe(container, { childList: true });

    const script = document.createElement("script");
    script.src = SOLICITUD_SCRIPT_SRC;
    script.setAttribute("data-form", SOLICITUD_FORM_ID);
    script.setAttribute("data-target", "#trucco-solicitud");
    script.async = true;
    script.onerror = () => {
      setStatus("error");
    };

    const fallbackTimer = window.setTimeout(() => {
      const hasIframe = Boolean(container.querySelector("iframe"));
      if (!hasIframe) {
        setStatus((prev) => (prev === "loading" ? "error" : prev));
      } else {
        setStatus("ready");
      }
    }, 8000);

    document.body.appendChild(script);

    return () => {
      window.clearTimeout(fallbackTimer);
      observer.disconnect();
      frameCleanup?.();
      script.remove();
      container.innerHTML = "";
    };
  }, [reloadNonce]);

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              Solicitudes a Marketing
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Envía requerimientos y solicitudes directamente al tablero de Marketing desde la plataforma.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            title="Recargar formulario"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Recargar</span>
          </button>
          <a
            href={SOLICITUD_DIRECT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <span>Abrir aparte</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="relative rounded-2xl border border-border bg-card p-4 sm:p-6 shadow-sm min-h-[560px]">
        {status === "loading" && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-2xl bg-card/85 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-accent" />
            <span className="text-sm font-medium">Cargando formulario de solicitudes…</span>
          </div>
        )}

        {status === "error" && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <p className="text-sm font-semibold text-foreground">
              No se pudo cargar el formulario embebido.
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              Verifica tu conexión a internet o ábrelo directamente en una pestaña nueva.
            </p>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reintentar
              </button>
              <a
                href={SOLICITUD_DIRECT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-accent-foreground hover:bg-accent/90 transition-colors"
              >
                <span>Ir al formulario</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}

        <div
          ref={containerRef}
          id="trucco-solicitud"
          className={`w-full flex justify-center ${status === "error" ? "hidden" : ""}`}
        />
      </div>
    </div>
  );
}
