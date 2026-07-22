import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { PowerBIEmbed } from "powerbi-client-react";
import { models, type Embed, type Report } from "powerbi-client";
import { obtenerToken } from "./api";
import type { TokenEmbed } from "./types";

/**
 * Visor de un reporte de Power BI. El token embebido dura ~60 min y se renueva
 * proactivamente al 80% de su vida, sin recargar el iframe ni perder filtros.
 */
export default function VisorPBI({ reporteId }: { reporteId: string }) {
  const { t } = useTranslation();
  const [datos, setDatos] = useState<TokenEmbed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reportRef = useRef<Report | null>(null);
  const timerRef = useRef<number | null>(null);

  // Carga inicial del token.
  useEffect(() => {
    let vivo = true;
    setError(null);
    setDatos(null);
    obtenerToken(reporteId).then((r) => {
      if (!vivo) return;
      if (r.ok) setDatos(r.value);
      else setError(r.error);
    });
    return () => {
      vivo = false;
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [reporteId]);

  // Renovación proactiva al 80% de la vida del token.
  useEffect(() => {
    if (!datos) return;
    const restante = new Date(datos.expira_en).getTime() - Date.now();
    const enMs = Math.max(restante * 0.8, 30_000);
    timerRef.current = window.setTimeout(async () => {
      const r = await obtenerToken(reporteId);
      if (r.ok) {
        await reportRef.current?.setAccessToken(r.value.embed_token);
        setDatos(r.value); // reprograma la siguiente renovación
      }
    }, enMs);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [datos, reporteId]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-full p-6 text-sm text-center rounded-2xl text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
        {error}
      </div>
    );
  }
  if (!datos) {
    return <div className="w-full h-full rounded-2xl animate-pulse bg-gray-100 dark:bg-gray-800" />;
  }

  return (
    <div className="relative w-full h-full">
      <button
        onClick={() => reportRef.current?.fullscreen()}
        className="absolute z-10 px-3 py-1 text-xs bg-white border border-gray-200 rounded-lg top-2 right-2 text-gray-600 hover:bg-gray-50 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300"
      >
        {t("pbi.pantalla_completa")}
      </button>
      <PowerBIEmbed
        embedConfig={{
          type: "report",
          id: datos.report_id,
          embedUrl: datos.embed_url,
          accessToken: datos.embed_token,
          tokenType: models.TokenType.Embed,
          settings: {
            panes: { filters: { visible: false }, pageNavigation: { visible: true } },
            background: models.BackgroundType.Transparent,
          },
        }}
        cssClassName="w-full h-full"
        getEmbeddedComponent={(embed: Embed) => {
          reportRef.current = embed as Report;
        }}
      />
    </div>
  );
}
