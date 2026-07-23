import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import { historialCargas, eliminarCarga } from "./api";

function badge(estado: string): string {
  const base = "inline-flex px-2 py-0.5 rounded-full text-xs font-medium ";
  if (estado === "completado") return base + "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400";
  if (estado === "fallido") return base + "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400";
  if (estado === "completado_con_errores") return base + "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400";
  return base + "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300";
}

/** Historial de cargas. Deshacer una carga exige el permiso datos.eliminar. */
export default function HistorialCargas({ datasetId }: { datasetId?: string }) {
  const { t } = useTranslation();
  const { tienePermiso } = useAuth();
  const qc = useQueryClient();
  const puedeEliminar = tienePermiso("datos.eliminar");

  const cargas = useQuery({
    queryKey: ["historial-cargas", datasetId ?? "todas"],
    queryFn: async () => {
      const r = await historialCargas(datasetId);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mutBorrar = useMutation({
    mutationFn: async (id: string) => {
      const r = await eliminarCarga(id);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["historial-cargas"] });
      qc.invalidateQueries({ queryKey: ["muestra"] });
      qc.invalidateQueries({ queryKey: ["datasets"] });
    },
  });

  return (
    <div>
      <h2 className="mb-2 text-lg font-semibold text-gray-800 dark:text-white/90">
        {t("datos.historial")}
      </h2>

      {mutBorrar.error && (
        <div className="p-3 mb-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(mutBorrar.error as Error).message}
        </div>
      )}

      <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">{t("datos.archivo")}</th>
              {!datasetId && <th className="px-4 py-3">Dataset</th>}
              <th className="px-4 py-3">{t("datos.estado")}</th>
              <th className="px-4 py-3 text-right">{t("datos.cargadas")}</th>
              <th className="px-4 py-3 text-right">{t("datos.con_error")}</th>
              <th className="px-4 py-3">{t("datos.cargado_por")}</th>
              <th className="px-4 py-3">{t("admin.fecha")}</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {cargas.isLoading && (
              <tr><td className="px-4 py-4" colSpan={8}>{t("common.cargando")}</td></tr>
            )}
            {cargas.data?.length === 0 && (
              <tr><td className="px-4 py-4 text-gray-500" colSpan={8}>{t("datos.sin_cargas")}</td></tr>
            )}
            {cargas.data?.map((c) => (
              <tr key={c.id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-4 py-3">{c.archivo}</td>
                {!datasetId && <td className="px-4 py-3 text-gray-500">{c.dataset}</td>}
                <td className="px-4 py-3"><span className={badge(c.estado)}>{t(`datos.estado_${c.estado}`, c.estado)}</span></td>
                <td className="px-4 py-3 text-right">{c.filas_cargadas}</td>
                <td className="px-4 py-3 text-right">{c.filas_error}</td>
                <td className="px-4 py-3 text-gray-500">{c.usuario}</td>
                <td className="px-4 py-3 whitespace-nowrap text-gray-500">
                  {new Date(c.iniciado_en).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right">
                  {puedeEliminar && c.filas_cargadas > 0 && (
                    <button
                      onClick={() => {
                        if (confirm(t("datos.confirmar_deshacer"))) mutBorrar.mutate(c.id);
                      }}
                      disabled={mutBorrar.isPending}
                      className="text-sm text-error-500 hover:text-error-600"
                    >
                      {t("datos.deshacer")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!puedeEliminar && (
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t("datos.nota_borrado")}</p>
      )}
    </div>
  );
}
