import { useTranslation } from "react-i18next";
import { useParams, useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import Button from "../../components/ui/button/Button";
import { useAuth } from "../auth/useAuth";
import { useState } from "react";
import { listarCampos, muestraDataset, actualizarCampo, eliminarDataset, listarDatasets } from "./api";
import { autogenerarDashboard } from "../dashboards/api";
import HistorialCargas from "./HistorialCargas";
import { TIPOS_CAMPO, type Campo } from "./types";

export default function DatasetDetail() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { orgId, tienePermiso } = useAuth();
  const puedeEditar = tienePermiso("datos.importar");
  const puedeEliminar = tienePermiso("datos.eliminar");
  const puedeCrearDash = tienePermiso("dashboards.crear");
  // Filtros por columna sobre la muestra de datos.
  const [filtros, setFiltros] = useState<Record<string, string>>({});

  const dataset = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => {
      const r = await listarDatasets();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    select: (todos) => todos.find((d) => d.id === id),
  });

  const campos = useQuery({
    queryKey: ["campos", id],
    queryFn: async () => {
      const r = await listarCampos(id);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const muestra = useQuery({
    queryKey: ["muestra", id, filtros],
    queryFn: async () => {
      const lista = Object.entries(filtros).map(([campo, valor]) => ({ campo, valor }));
      const r = await muestraDataset(id, lista);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mut = useMutation({
    mutationFn: async (v: { id: string; cambios: Partial<Campo> }) => {
      const r = await actualizarCampo(v.id, v.cambios);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["campos", id] }),
  });

  const mutDel = useMutation({
    mutationFn: async () => {
      const r = await eliminarDataset(id);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["datasets"] });
      navigate("/datos", { replace: true });
    },
  });

  const mutDash = useMutation({
    mutationFn: async () => {
      if (!orgId) throw new Error("Sin organización activa");
      const r = await autogenerarDashboard(orgId, id, dataset.data?.nombre ?? "Dashboard");
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    onSuccess: (dashboardId) => {
      qc.invalidateQueries({ queryKey: ["dashboards"] });
      navigate(`/dashboards/${dashboardId}`);
    },
  });

  function borrar() {
    if (confirm(t("datos.confirmar_eliminar"))) mutDel.mutate();
  }

  const claves = campos.data?.map((c) => c.clave) ?? [];

  return (
    <>
      <PageMeta title={`${dataset.data?.nombre ?? t("datos.titulo")} · SOLTEC Analytics`} description={t("datos.titulo")} />
      <div className="flex items-center justify-between mb-6">
        <div>
          <button onClick={() => navigate("/datos")} className="mb-1 text-sm text-brand-500 hover:text-brand-600">← {t("datos.titulo")}</button>
          <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">{dataset.data?.nombre ?? "—"}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {(dataset.data?.filas_count ?? 0).toLocaleString()} {t("datos.filas")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {puedeCrearDash && (
            <Button size="sm" onClick={() => mutDash.mutate()} disabled={mutDash.isPending}>
              {mutDash.isPending ? t("auth.procesando") : t("dash.generar")}
            </Button>
          )}
          {puedeEditar && <Button size="sm" variant="outline" onClick={() => navigate("/datos/importar")}>{t("datos.importar")}</Button>}
          {puedeEliminar && (
            <button onClick={borrar} className="px-3 text-sm text-error-500 hover:text-error-600">{t("datos.eliminar")}</button>
          )}
        </div>
      </div>

      {/* Esquema */}
      <h2 className="mb-2 text-lg font-semibold text-gray-800 dark:text-white/90">{t("datos.esquema")}</h2>
      <div className="mb-8 overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>
              <th className="px-4 py-2">{t("datos.etiqueta")}</th>
              <th className="px-4 py-2">{t("datos.clave")}</th>
              <th className="px-4 py-2">{t("datos.tipo")}</th>
              <th className="px-4 py-2">{t("datos.metrica")}</th>
              <th className="px-4 py-2">{t("datos.dimension")}</th>
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {campos.data?.map((c) => (
              <tr key={c.id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-4 py-2">{c.etiqueta}</td>
                <td className="px-4 py-2 font-mono text-xs text-gray-500">{c.clave}</td>
                <td className="px-4 py-2">
                  {puedeEditar ? (
                    <select value={c.tipo} disabled={mut.isPending}
                      onChange={(e) => mut.mutate({ id: c.id, cambios: { tipo: e.target.value as Campo["tipo"] } })}
                      className="h-8 px-2 border border-gray-300 rounded bg-transparent dark:border-gray-700 dark:text-white/90 dark:bg-gray-900">
                      {TIPOS_CAMPO.map((tp) => <option key={tp} value={tp}>{t(`datos.tipo_${tp}`)}</option>)}
                    </select>
                  ) : t(`datos.tipo_${c.tipo}`)}
                </td>
                <td className="px-4 py-2">
                  <input type="checkbox" checked={c.es_metrica} disabled={!puedeEditar || mut.isPending}
                    onChange={(e) => mut.mutate({ id: c.id, cambios: { es_metrica: e.target.checked } })} />
                </td>
                <td className="px-4 py-2">
                  <input type="checkbox" checked={c.es_dimension} disabled={!puedeEditar || mut.isPending}
                    onChange={(e) => mut.mutate({ id: c.id, cambios: { es_dimension: e.target.checked } })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Muestra */}
      <h2 className="mb-2 text-lg font-semibold text-gray-800 dark:text-white/90">{t("datos.muestra")}</h2>
      <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>{claves.map((k) => <th key={k} className="px-4 py-2 whitespace-nowrap">{k}</th>)}</tr>
            <tr>
              {claves.map((k) => (
                <th key={k} className="px-2 pb-2">
                  <input
                    value={filtros[k] ?? ""}
                    onChange={(e) => setFiltros((p) => ({ ...p, [k]: e.target.value }))}
                    placeholder={t("datos.filtrar")}
                    className="w-full h-8 px-2 text-xs font-normal border border-gray-300 rounded bg-transparent dark:border-gray-700 dark:text-white/90"
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {muestra.data?.length === 0 && (
              <tr><td className="px-4 py-4 text-gray-500" colSpan={Math.max(claves.length, 1)}>{t("datos.sin_datos")}</td></tr>
            )}
            {muestra.data?.map((fila, i) => (
              <tr key={i} className="border-t border-gray-100 dark:border-gray-800">
                {claves.map((k) => <td key={k} className="px-4 py-2 whitespace-nowrap">{String((fila as Record<string, unknown>)[k] ?? "")}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Historial de cargas */}
      <div className="mt-10">
        <HistorialCargas datasetId={id} />
      </div>
    </>
  );
}
