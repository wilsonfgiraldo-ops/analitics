import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Button from "../../components/ui/button/Button";
import Input from "../../components/form/input/InputField";
import Label from "../../components/form/Label";
import { useAuth } from "../auth/useAuth";
import {
  listarReportes, publicarReporte, listarPermisos,
  otorgarPermisoRol, revocarPermiso, listarRoles,
} from "./api";

export default function ReportesPBI() {
  const { t } = useTranslation();
  const { orgId } = useAuth();
  const qc = useQueryClient();
  const [seleccion, setSeleccion] = useState<string | null>(null);

  const reportes = useQuery({
    queryKey: ["pbi-reportes"],
    queryFn: async () => {
      const r = await listarReportes();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mutPublicar = useMutation({
    mutationFn: async (v: { id: string; publicado: boolean }) => {
      const r = await publicarReporte(v.id, v.publicado);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pbi-reportes"] }),
  });

  return (
    <div className="space-y-6">
      {reportes.error && (
        <div className="p-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(reportes.error as Error).message}
        </div>
      )}
      {mutPublicar.error && (
        <div className="p-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(mutPublicar.error as Error).message}
        </div>
      )}

      {reportes.data?.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("pbi.sin_reportes_admin")}</p>
      )}

      <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">{t("pbi.reporte")}</th>
              <th className="px-4 py-3">Workspace</th>
              <th className="px-4 py-3">{t("pbi.publicado")}</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {reportes.isLoading && (
              <tr><td className="px-4 py-4" colSpan={4}>{t("common.cargando")}</td></tr>
            )}
            {reportes.data?.map((r) => (
              <tr key={r.id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-4 py-3">{r.nombre}</td>
                <td className="px-4 py-3 text-gray-500">{r.pbi_workspaces?.nombre ?? "—"}</td>
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={r.publicado}
                    onChange={(e) => mutPublicar.mutate({ id: r.id, publicado: e.target.checked })}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setSeleccion(seleccion === r.id ? null : r.id)}
                    className="text-sm text-brand-500 hover:text-brand-600"
                  >
                    {t("pbi.permisos")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {seleccion && orgId && (
        <PanelPermisos orgId={orgId} reporteId={seleccion} onCerrar={() => setSeleccion(null)} />
      )}
    </div>
  );
}

function PanelPermisos({
  orgId, reporteId, onCerrar,
}: { orgId: string; reporteId: string; onCerrar: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [rolId, setRolId] = useState("");
  const [rlsRoles, setRlsRoles] = useState("");

  const roles = useQuery({
    queryKey: ["roles"],
    queryFn: async () => {
      const r = await listarRoles();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const permisos = useQuery({
    queryKey: ["pbi-permisos", reporteId],
    queryFn: async () => {
      const r = await listarPermisos(reporteId);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mutAgregar = useMutation({
    mutationFn: async () => {
      const lista = rlsRoles.split(",").map((s) => s.trim()).filter(Boolean);
      const r = await otorgarPermisoRol(orgId, reporteId, rolId, lista);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => {
      setRolId(""); setRlsRoles("");
      qc.invalidateQueries({ queryKey: ["pbi-permisos", reporteId] });
    },
  });

  const mutQuitar = useMutation({
    mutationFn: async (id: string) => {
      const r = await revocarPermiso(id);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pbi-permisos", reporteId] }),
  });

  const nombreRol = (id: string | null) => roles.data?.find((r) => r.id === id)?.nombre ?? "—";

  return (
    <div className="p-5 border border-gray-200 rounded-2xl dark:border-gray-800">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium text-gray-800 dark:text-white/90">{t("pbi.permisos_titulo")}</h3>
        <button onClick={onCerrar} className="text-gray-500 hover:text-gray-700">✕</button>
      </div>

      {(mutAgregar.error || mutQuitar.error) && (
        <div className="p-3 mb-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {((mutAgregar.error || mutQuitar.error) as Error).message}
        </div>
      )}

      <ul className="mb-4 space-y-2 text-sm">
        {permisos.data?.length === 0 && (
          <li className="text-gray-500">{t("pbi.sin_permisos")}</li>
        )}
        {permisos.data?.map((p) => (
          <li key={p.id} className="flex items-center justify-between">
            <span className="text-gray-700 dark:text-gray-300">
              {t("pbi.rol")}: <strong>{nombreRol(p.rol_id)}</strong>
              {p.rls_roles.length > 0 && (
                <span className="ml-2 text-xs text-gray-500">RLS: {p.rls_roles.join(", ")}</span>
              )}
            </span>
            <button onClick={() => mutQuitar.mutate(p.id)} className="text-error-500 hover:text-error-600">
              {t("pbi.quitar")}
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label>{t("pbi.rol")}</Label>
          <select
            value={rolId}
            onChange={(e) => setRolId(e.target.value)}
            className="h-11 px-3 border border-gray-300 rounded-lg bg-transparent dark:border-gray-700 dark:text-white/90 dark:bg-gray-900"
          >
            <option value="">—</option>
            {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
        </div>
        <div className="flex-1 min-w-48">
          <Label>{t("pbi.rls_roles")}</Label>
          <Input value={rlsRoles} onChange={(e) => setRlsRoles(e.target.value)} placeholder="Ventas, Region Norte" />
        </div>
        <Button size="sm" onClick={() => mutAgregar.mutate()} disabled={!rolId || mutAgregar.isPending}>
          {t("pbi.agregar")}
        </Button>
      </div>
      <p className="mt-2 text-xs text-gray-500">{t("pbi.rls_nota")}</p>
    </div>
  );
}
