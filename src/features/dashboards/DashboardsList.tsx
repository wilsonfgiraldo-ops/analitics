import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import { useAuth } from "../auth/useAuth";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import { listarDashboards, crearDashboard } from "./api";

export default function DashboardsList() {
  const { t } = useTranslation();
  const { orgId, tienePermiso } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [nombre, setNombre] = useState("");
  const puedeCrear = tienePermiso("dashboards.crear");

  const dashboards = useQuery({
    queryKey: ["dashboards"],
    queryFn: async () => {
      const r = await listarDashboards();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mutCrear = useMutation({
    mutationFn: async () => {
      if (!orgId) throw new Error("Sin organización activa");
      const r = await crearDashboard(orgId, nombre.trim());
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    onSuccess: (id) => {
      setNombre("");
      qc.invalidateQueries({ queryKey: ["dashboards"] });
      navigate(`/dashboards/${id}/editar`);
    },
  });

  return (
    <>
      <PageMeta title={`${t("dash.titulo")} · SOLTEC Analytics`} description={t("dash.titulo")} />
      <h1 className="mb-6 text-2xl font-semibold text-gray-800 dark:text-white/90">{t("dash.titulo")}</h1>

      {mutCrear.error && (
        <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(mutCrear.error as Error).message}
        </div>
      )}

      {puedeCrear && (
        <form onSubmit={(e) => { e.preventDefault(); if (nombre.trim()) mutCrear.mutate(); }} className="flex items-end gap-3 mb-6">
          <div className="flex-1 max-w-sm">
            <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={t("dash.nuevo_placeholder")} />
          </div>
          <Button size="sm" disabled={mutCrear.isPending || nombre.trim().length === 0}>{t("dash.crear")}</Button>
        </form>
      )}

      {dashboards.data?.length === 0 && (
        <p className="text-gray-500 dark:text-gray-400">{t("dash.lista_vacia")}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {dashboards.data?.map((d) => (
          <div key={d.id} className="p-5 border border-gray-200 rounded-2xl dark:border-gray-800">
            <div className="flex items-start justify-between">
              <Link to={`/dashboards/${d.id}`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">{d.nombre}</Link>
              {d.es_predeterminado && <span className="px-2 py-0.5 text-xs rounded-full bg-brand-50 text-brand-500 dark:bg-brand-500/10">{t("dash.predeterminado")}</span>}
            </div>
            {puedeCrear && (
              <Link to={`/dashboards/${d.id}/editar`} className="inline-block mt-3 text-sm text-brand-500 hover:text-brand-600">{t("dash.editar")}</Link>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
