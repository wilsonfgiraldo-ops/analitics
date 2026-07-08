import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useDropzone } from "react-dropzone";
import PageMeta from "../../components/common/PageMeta";
import Button from "../../components/ui/button/Button";
import Input from "../../components/form/input/InputField";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../auth/useAuth";
import {
  listarDatasets,
  crearDataset,
  subirArchivo,
  previewArchivo,
  iniciarImportacion,
  ejecutarImportacion,
  listarErrores,
} from "./api";
import { aClave, TIPOS_CAMPO, type Ejecucion, type MapItem, type PreviewResultado } from "./types";

export default function ImportWizard() {
  const { t } = useTranslation();
  const { orgId } = useAuth();
  const navigate = useNavigate();

  const [paso, setPaso] = useState(1);
  const [datasetId, setDatasetId] = useState("");
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [archivoPath, setArchivoPath] = useState("");
  const [archivoNombre, setArchivoNombre] = useState("");
  const [preview, setPreview] = useState<PreviewResultado | null>(null);
  const [mapeo, setMapeo] = useState<MapItem[]>([]);
  const [ejecucionId, setEjecucionId] = useState("");
  const [ejec, setEjec] = useState<Ejecucion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const datasets = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => {
      const r = await listarDatasets();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  // Progreso en vivo de la ejecución.
  useEffect(() => {
    if (!ejecucionId) return;
    const canal = supabase
      .channel(`etl-${ejecucionId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "etl_ejecuciones", filter: `id=eq.${ejecucionId}` },
        (payload) => setEjec(payload.new as Ejecucion),
      )
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [ejecucionId]);

  const onDrop = async (files: File[]) => {
    setError(null);
    const file = files[0];
    if (!file || !orgId) return;
    setOcupado(true);
    setArchivoNombre(file.name);
    const sub = await subirArchivo(orgId, file);
    if (!sub.ok) { setError(sub.error); setOcupado(false); return; }
    setArchivoPath(sub.value);
    const prev = await previewArchivo(sub.value);
    setOcupado(false);
    if (!prev.ok) { setError(prev.error); return; }
    setPreview(prev.value);
    setMapeo(
      prev.value.columnas.map((c) => ({
        origen: c.nombre,
        clave: aClave(c.nombre),
        etiqueta: c.nombre,
        tipo: c.tipo,
        es_metrica: c.tipo === "numero" || c.tipo === "moneda" || c.tipo === "porcentaje",
        es_dimension: c.tipo === "texto" || c.tipo === "fecha",
        requerido: false,
        incluir: true,
      })),
    );
    setPaso(2);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    accept: {
      "text/csv": [".csv"],
      "application/vnd.ms-excel": [".xls"],
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
    },
  });

  function editarMap(i: number, cambios: Partial<MapItem>) {
    setMapeo((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...cambios } : m)));
  }

  async function importar() {
    setError(null);
    setOcupado(true);
    let dsId = datasetId;
    if (!dsId && nuevoNombre.trim()) {
      const cd = await crearDataset(nuevoNombre.trim(), null);
      if (!cd.ok) { setError(cd.error); setOcupado(false); return; }
      dsId = cd.value;
    }
    if (!dsId) { setError(t("datos.elige_dataset")); setOcupado(false); return; }

    const ini = await iniciarImportacion(dsId, archivoPath, archivoNombre, "insertar", mapeo);
    if (!ini.ok) { setError(ini.error); setOcupado(false); return; }
    setDatasetId(dsId);
    setEjecucionId(ini.value);
    setPaso(3);
    const ejecRes = await ejecutarImportacion(ini.value);
    setOcupado(false);
    if (!ejecRes.ok) setError(ejecRes.error);
    // Estado final por si el último evento Realtime no llegó.
    const { data } = await supabase.from("etl_ejecuciones").select("*").eq("id", ini.value).single();
    if (data) setEjec(data as Ejecucion);
  }

  async function descargarErrores() {
    const r = await listarErrores(ejecucionId);
    if (!r.ok) return;
    const filas = [["fila", "campo", "regla", "valor", "mensaje"], ...r.value.map((e) => [
      String(e.numero_fila), e.campo ?? "", e.regla, e.valor ?? "", e.mensaje,
    ])];
    const csv = filas.map((f) => f.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "errores_importacion.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageMeta title={`${t("datos.importar")} · SOLTEC Analytics`} description={t("datos.importar")} />
      <h1 className="mb-1 text-2xl font-semibold text-gray-800 dark:text-white/90">{t("datos.importar")}</h1>
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{t(`datos.paso_${paso}`)}</p>

      {error && (
        <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {error}
        </div>
      )}

      {/* Paso 1: dataset + archivo */}
      {paso === 1 && (
        <div className="space-y-5 max-w-2xl">
          <div>
            <label className="block mb-1 text-sm text-gray-600 dark:text-gray-400">{t("datos.destino")}</label>
            <select
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              className="w-full h-11 rounded-lg border border-gray-300 bg-transparent px-4 text-sm dark:border-gray-700 dark:text-white/90 dark:bg-gray-900"
            >
              <option value="">{t("datos.nuevo_dataset")}</option>
              {datasets.data?.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </div>
          {!datasetId && (
            <Input value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder={t("datos.nuevo_placeholder")} />
          )}
          <div
            {...getRootProps()}
            className={`p-10 text-center border-2 border-dashed rounded-2xl cursor-pointer transition ${
              isDragActive ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-gray-300 dark:border-gray-700"
            }`}
          >
            <input {...getInputProps()} />
            <p className="text-gray-600 dark:text-gray-300">{ocupado ? t("datos.procesando_archivo") : t("datos.suelta_archivo")}</p>
            <p className="mt-1 text-xs text-gray-400">CSV, XLSX, XLS</p>
          </div>
        </div>
      )}

      {/* Paso 2: mapeo */}
      {paso === 2 && preview && (
        <div className="space-y-5">
          <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
                <tr>
                  <th className="px-3 py-2">{t("datos.incluir")}</th>
                  <th className="px-3 py-2">{t("datos.columna")}</th>
                  <th className="px-3 py-2">{t("datos.etiqueta")}</th>
                  <th className="px-3 py-2">{t("datos.tipo")}</th>
                  <th className="px-3 py-2">{t("datos.metrica")}</th>
                  <th className="px-3 py-2">{t("datos.dimension")}</th>
                  <th className="px-3 py-2">{t("datos.requerido")}</th>
                </tr>
              </thead>
              <tbody className="text-gray-700 dark:text-gray-300">
                {mapeo.map((m, i) => (
                  <tr key={m.origen} className="border-t border-gray-100 dark:border-gray-800">
                    <td className="px-3 py-2"><input type="checkbox" checked={m.incluir} onChange={(e) => editarMap(i, { incluir: e.target.checked })} /></td>
                    <td className="px-3 py-2 font-medium">{m.origen}</td>
                    <td className="px-3 py-2">
                      <input value={m.etiqueta} onChange={(e) => editarMap(i, { etiqueta: e.target.value })}
                        className="h-8 px-2 border border-gray-300 rounded bg-transparent dark:border-gray-700 dark:text-white/90" />
                    </td>
                    <td className="px-3 py-2">
                      <select value={m.tipo} onChange={(e) => editarMap(i, { tipo: e.target.value as MapItem["tipo"] })}
                        className="h-8 px-2 border border-gray-300 rounded bg-transparent dark:border-gray-700 dark:text-white/90 dark:bg-gray-900">
                        {TIPOS_CAMPO.map((tp) => <option key={tp} value={tp}>{t(`datos.tipo_${tp}`)}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-2"><input type="checkbox" checked={m.es_metrica} onChange={(e) => editarMap(i, { es_metrica: e.target.checked })} /></td>
                    <td className="px-3 py-2"><input type="checkbox" checked={m.es_dimension} onChange={(e) => editarMap(i, { es_dimension: e.target.checked })} /></td>
                    <td className="px-3 py-2"><input type="checkbox" checked={m.requerido} onChange={(e) => editarMap(i, { requerido: e.target.checked })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-3">
            <Button size="sm" variant="outline" onClick={() => setPaso(1)}>{t("datos.atras")}</Button>
            <Button size="sm" onClick={importar} disabled={ocupado}>{ocupado ? t("auth.procesando") : t("datos.importar_ahora")}</Button>
          </div>
        </div>
      )}

      {/* Paso 3: progreso / resultado */}
      {paso === 3 && (
        <div className="max-w-lg space-y-5">
          <div className="p-6 border border-gray-200 rounded-2xl dark:border-gray-800">
            <p className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
              {t(`datos.estado_${ejec?.estado ?? "en_cola"}`, ejec?.estado ?? "")}
            </p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-gray-500">{t("datos.leidas")}</dt><dd className="text-right">{ejec?.filas_leidas ?? 0}</dd>
              <dt className="text-gray-500">{t("datos.cargadas")}</dt><dd className="text-right">{ejec?.filas_cargadas ?? 0}</dd>
              <dt className="text-gray-500">{t("datos.con_error")}</dt><dd className="text-right">{ejec?.filas_error ?? 0}</dd>
            </dl>
          </div>
          <div className="flex gap-3">
            {(ejec?.filas_error ?? 0) > 0 && (
              <Button size="sm" variant="outline" onClick={descargarErrores}>{t("datos.descargar_errores")}</Button>
            )}
            <Button size="sm" onClick={() => navigate(`/datos/${datasetId}`)}>{t("datos.ver_dataset")}</Button>
          </div>
        </div>
      )}
    </>
  );
}
