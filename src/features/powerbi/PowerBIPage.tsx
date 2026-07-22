import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import { useAuth } from "../auth/useAuth";
import VisorPBI from "./VisorPBI";
import ReportesPBI from "./ReportesPBI";
import ConfiguracionPBI from "./ConfiguracionPBI";
import { listarReportes } from "./api";

type Tab = "galeria" | "administrar" | "configuracion";

export default function PowerBIPage() {
  const { t } = useTranslation();
  const { tienePermiso } = useAuth();
  const esAdmin = tienePermiso("pbi.administrar");
  const [tab, setTab] = useState<Tab>("galeria");
  const [reporteId, setReporteId] = useState<string | null>(null);

  const reportes = useQuery({
    queryKey: ["pbi-reportes"],
    queryFn: async () => {
      const r = await listarReportes();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const visibles = esAdmin ? reportes.data ?? [] : (reportes.data ?? []).filter((r) => r.publicado);
  const tabs: { id: Tab; visible: boolean }[] = [
    { id: "galeria", visible: true },
    { id: "administrar", visible: esAdmin },
    { id: "configuracion", visible: esAdmin },
  ];

  return (
    <>
      <PageMeta title={`Power BI · SOLTEC Analytics`} description={t("pbi.titulo")} />
      <h1 className="mb-6 text-2xl font-semibold text-gray-800 dark:text-white/90">{t("pbi.titulo")}</h1>

      {esAdmin && (
        <div className="flex gap-1 mb-6 border-b border-gray-200 dark:border-gray-800">
          {tabs.filter((x) => x.visible).map((x) => (
            <button
              key={x.id}
              onClick={() => { setTab(x.id); setReporteId(null); }}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition ${
                tab === x.id
                  ? "border-brand-500 text-brand-500"
                  : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400"
              }`}
            >
              {t(`pbi.${x.id}`)}
            </button>
          ))}
        </div>
      )}

      {tab === "administrar" && <ReportesPBI />}
      {tab === "configuracion" && <ConfiguracionPBI />}

      {tab === "galeria" && (
        <>
          {reportes.isLoading && <div className="h-40 rounded-2xl animate-pulse bg-gray-100 dark:bg-gray-800" />}

          {!reportes.isLoading && visibles.length === 0 && (
            <div className="p-10 text-center border border-dashed rounded-2xl border-gray-300 dark:border-gray-700">
              <p className="text-gray-500 dark:text-gray-400">
                {esAdmin ? t("pbi.vacio_admin") : t("pbi.vacio_usuario")}
              </p>
            </div>
          )}

          {reporteId ? (
            <div className="space-y-3">
              <button onClick={() => setReporteId(null)} className="text-sm text-brand-500 hover:text-brand-600">
                ← {t("pbi.volver_galeria")}
              </button>
              <div className="h-[75vh] border border-gray-200 rounded-2xl overflow-hidden dark:border-gray-800">
                <VisorPBI reporteId={reporteId} />
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibles.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setReporteId(r.id)}
                  className="p-5 text-left transition border border-gray-200 rounded-2xl hover:border-brand-300 dark:border-gray-800 dark:hover:border-brand-700"
                >
                  <h3 className="font-medium text-gray-800 dark:text-white/90">{r.nombre}</h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    {r.pbi_workspaces?.nombre ?? "Power BI"}
                  </p>
                  {esAdmin && !r.publicado && (
                    <span className="inline-block mt-2 px-2 py-0.5 text-xs rounded-full bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400">
                      {t("pbi.no_publicado")}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
