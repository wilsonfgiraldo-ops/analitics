import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { consultarAuditoria } from "./api";

const ACCIONES = ["", "insert", "update", "delete"];

export default function AuditoriaPanel() {
  const { t } = useTranslation();
  const [accion, setAccion] = useState("");

  const eventos = useQuery({
    queryKey: ["auditoria", accion],
    queryFn: async () => {
      const r = await consultarAuditoria({ accion: accion || undefined });
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          {t("admin.auditoria")}
        </h2>
        <select
          value={accion}
          onChange={(e) => setAccion(e.target.value)}
          className="h-9 rounded-lg border border-gray-300 bg-transparent px-2 text-sm dark:border-gray-700 dark:text-white/90 dark:bg-gray-900"
        >
          {ACCIONES.map((a) => (
            <option key={a} value={a}>{a ? t(`admin.accion_${a}`) : t("admin.todas")}</option>
          ))}
        </select>
      </div>

      {eventos.error && (
        <div className="p-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(eventos.error as Error).message}
        </div>
      )}

      <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">{t("admin.fecha")}</th>
              <th className="px-4 py-3">{t("admin.accion")}</th>
              <th className="px-4 py-3">{t("admin.tabla")}</th>
              <th className="px-4 py-3">{t("admin.registro")}</th>
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {eventos.isLoading && (
              <tr><td className="px-4 py-4" colSpan={4}>{t("common.cargando")}</td></tr>
            )}
            {eventos.data?.length === 0 && (
              <tr><td className="px-4 py-4 text-gray-500" colSpan={4}>{t("admin.sin_eventos")}</td></tr>
            )}
            {eventos.data?.map((e) => (
              <tr key={e.id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-4 py-3 whitespace-nowrap">{new Date(e.creado_en).toLocaleString()}</td>
                <td className="px-4 py-3">{t(`admin.accion_${e.accion}`, e.accion)}</td>
                <td className="px-4 py-3">{e.tabla}</td>
                <td className="px-4 py-3 font-mono text-xs text-gray-500">{e.registro_id?.slice(0, 8) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
