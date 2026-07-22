import { useParams, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import { useAuth } from "../auth/useAuth";
import Button from "../../components/ui/button/Button";
import DashboardView from "./DashboardView";
import { listarDashboards } from "./api";

export default function DashboardPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { tienePermiso } = useAuth();

  const dashboard = useQuery({
    queryKey: ["dashboards"],
    queryFn: async () => {
      const r = await listarDashboards();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    select: (todos) => todos.find((d) => d.id === id),
  });

  return (
    <>
      <PageMeta title={`${dashboard.data?.nombre ?? t("dash.titulo")} · SOLTEC Analytics`} description={t("dash.titulo")} />
      <div className="flex items-center justify-between mb-6">
        <div>
          <button onClick={() => navigate("/dashboards")} className="mb-1 text-sm text-brand-500 hover:text-brand-600">← {t("dash.titulo")}</button>
          <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">{dashboard.data?.nombre ?? "—"}</h1>
        </div>
        {tienePermiso("dashboards.editar") && (
          <Button size="sm" variant="outline" onClick={() => navigate(`/dashboards/${id}/editar`)}>{t("dash.editar")}</Button>
        )}
      </div>
      <DashboardView dashboardId={id} />
    </>
  );
}
