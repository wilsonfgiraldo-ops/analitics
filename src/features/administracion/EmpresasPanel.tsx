import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import Label from "../../components/form/Label";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import { listarEmpresas, crearEmpresa } from "./api";

export default function EmpresasPanel() {
  const { t } = useTranslation();
  const { orgId, tienePermiso } = useAuth();
  const qc = useQueryClient();
  const puedeGestionar = tienePermiso("empresas.gestionar");

  const [nombre, setNombre] = useState("");
  const [nit, setNit] = useState("");

  const empresas = useQuery({
    queryKey: ["empresas"],
    queryFn: async () => {
      const r = await listarEmpresas();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mutCrear = useMutation({
    mutationFn: async () => {
      if (!orgId) throw new Error("Sin organización activa");
      const r = await crearEmpresa(nombre.trim(), nit.trim() || null, orgId);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => {
      setNombre("");
      setNit("");
      qc.invalidateQueries({ queryKey: ["empresas"] });
    },
  });

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
        {t("admin.empresas")}
      </h2>

      {mutCrear.error && (
        <div className="p-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(mutCrear.error as Error).message}
        </div>
      )}

      {puedeGestionar && (
        <form
          onSubmit={(e) => { e.preventDefault(); mutCrear.mutate(); }}
          className="flex flex-wrap items-end gap-3 p-4 border border-gray-200 rounded-xl dark:border-gray-800"
        >
          <div className="flex-1 min-w-40">
            <Label>{t("admin.nombre")}</Label>
            <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={t("admin.empresa_placeholder")} />
          </div>
          <div className="w-40">
            <Label>NIT</Label>
            <Input value={nit} onChange={(e) => setNit(e.target.value)} />
          </div>
          <Button size="sm" disabled={mutCrear.isPending || nombre.trim().length === 0}>
            {t("admin.agregar")}
          </Button>
        </form>
      )}

      <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">{t("admin.nombre")}</th>
              <th className="px-4 py-3">NIT</th>
              <th className="px-4 py-3">{t("admin.estado")}</th>
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {empresas.isLoading && (
              <tr><td className="px-4 py-4" colSpan={3}>{t("common.cargando")}</td></tr>
            )}
            {empresas.data?.length === 0 && (
              <tr><td className="px-4 py-4 text-gray-500" colSpan={3}>{t("admin.sin_empresas")}</td></tr>
            )}
            {empresas.data?.map((e) => (
              <tr key={e.id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-4 py-3">{e.nombre}</td>
                <td className="px-4 py-3">{e.nit || "—"}</td>
                <td className="px-4 py-3">{e.activa ? t("admin.estado_activa") : t("admin.inactiva")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
