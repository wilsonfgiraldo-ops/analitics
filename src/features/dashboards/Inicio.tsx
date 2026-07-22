import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import { useAuth } from "../auth/useAuth";
import Button from "../../components/ui/button/Button";
import DashboardView from "./DashboardView";
import { listarDashboards } from "./api";

/** Home ejecutivo: muestra el dashboard predeterminado (o el primero), o un CTA. */
export default function Inicio() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tienePermiso } = useAuth();

  const dashboards = useQuery({
    queryKey: ["dashboards"],
    queryFn: async () => {
      const r = await listarDashboards();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const principal = dashboards.data?.find((d) => d.es_predeterminado) ?? dashboards.data?.[0];

  return (
    <>
      <PageMeta title="SOLTEC Analytics" description={t("dash.inicio")} />
      <h1 className="mb-6 text-2xl font-semibold text-gray-800 dark:text-white/90">{t("dash.inicio")}</h1>

      {dashboards.isLoading && <div className="h-56 rounded-2xl animate-pulse bg-gray-100 dark:bg-gray-800" />}

      {!dashboards.isLoading && !principal && (
        <div className="p-10 text-center border border-dashed rounded-2xl border-gray-300 dark:border-gray-700">
          <p className="mb-1 text-lg font-medium text-gray-700 dark:text-gray-200">{t("dash.bienvenida_titulo")}</p>
          <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">{t("dash.bienvenida_sub")}</p>
          <div className="flex justify-center gap-3">
            <Button size="sm" onClick={() => navigate("/datos/importar")}>{t("datos.importar")}</Button>
            {tienePermiso("dashboards.crear") && (
              <Button size="sm" variant="outline" onClick={() => navigate("/dashboards")}>{t("dash.titulo")}</Button>
            )}
          </div>
        </div>
      )}

      {principal && <DashboardView dashboardId={principal.id} />}
    </>
  );
}
