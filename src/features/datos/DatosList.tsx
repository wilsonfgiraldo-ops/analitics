import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import { useAuth } from "../auth/useAuth";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import { listarDatasets, crearDataset } from "./api";
import { PLANTILLAS, descargarPlantilla } from "./plantillas";
import HistorialCargas from "./HistorialCargas";

export default function DatosList() {
  const { t } = useTranslation();
  const { tienePermiso } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [nombre, setNombre] = useState("");
  const puedeImportar = tienePermiso("datos.importar");

  const datasets = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => {
      const r = await listarDatasets();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mutCrear = useMutation({
    mutationFn: async () => {
      const r = await crearDataset(nombre.trim(), null);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    onSuccess: () => {
      setNombre("");
      qc.invalidateQueries({ queryKey: ["datasets"] });
    },
  });

  return (
    <>
      <PageMeta title={`${t("datos.titulo")} · SOLTEC Analytics`} description={t("datos.titulo")} />
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">{t("datos.titulo")}</h1>
        {puedeImportar && (
          <Button size="sm" onClick={() => navigate("/datos/importar")}>
            {t("datos.importar")}
          </Button>
        )}
      </div>

      {mutCrear.error && (
        <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(mutCrear.error as Error).message}
        </div>
      )}

      {puedeImportar && (
        <form
          onSubmit={(e) => { e.preventDefault(); if (nombre.trim()) mutCrear.mutate(); }}
          className="flex items-end gap-3 mb-6"
        >
          <div className="flex-1 max-w-sm">
            <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={t("datos.nuevo_placeholder")} />
          </div>
          <Button size="sm" variant="outline" disabled={mutCrear.isPending || nombre.trim().length === 0}>
            {t("datos.crear_vacio")}
          </Button>
        </form>
      )}

      {datasets.data?.length === 0 && (
        <div className="p-10 text-center border border-dashed rounded-2xl border-gray-300 dark:border-gray-700">
          <p className="mb-4 text-gray-500 dark:text-gray-400">{t("datos.vacio")}</p>
          {puedeImportar && <Button size="sm" onClick={() => navigate("/datos/importar")}>{t("datos.importar")}</Button>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {datasets.data?.map((d) => (
          <Link
            key={d.id}
            to={`/datos/${d.id}`}
            className="p-5 transition border border-gray-200 rounded-2xl hover:border-brand-300 dark:border-gray-800 dark:hover:border-brand-700"
          >
            <h3 className="font-medium text-gray-800 dark:text-white/90">{d.nombre}</h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {d.filas_count.toLocaleString()} {t("datos.filas")}
            </p>
          </Link>
        ))}
      </div>

      {/* Plantillas de ejemplo para carga masiva */}
      <div className="p-5 mt-10 border border-gray-200 rounded-2xl dark:border-gray-800">
        <h2 className="font-medium text-gray-800 dark:text-white/90">{t("datos.plantillas")}</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500 dark:text-gray-400">{t("datos.plantillas_nota")}</p>
        <div className="flex flex-wrap gap-3">
          {PLANTILLAS.map((p) => (
            <button
              key={p.id}
              onClick={() => descargarPlantilla(p)}
              className="px-4 py-2 text-sm transition border border-gray-300 rounded-lg text-gray-700 hover:border-brand-400 hover:text-brand-500 dark:border-gray-700 dark:text-gray-300"
            >
              ⬇ {t(`datos.plantilla_${p.id}`, p.id)}
            </button>
          ))}
        </div>
      </div>

      {/* Historial global de cargas */}
      <div className="mt-10">
        <HistorialCargas />
      </div>
    </>
  );
}
