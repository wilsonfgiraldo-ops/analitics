import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import Label from "../../components/form/Label";
import { listarCampos, listarDatasets } from "../datos/api";
import { validarConsulta, aliasDe, AGREGACIONES, type Metrica } from "./ast";
import WidgetRender from "./WidgetRender";
import { crearWidget, actualizarWidget } from "./api";
import { TIPOS_WIDGET, type TipoWidget, type Widget } from "./types";

export default function WidgetEditor({
  orgId,
  dashboardId,
  widget,
  orden,
  onClose,
  onSaved,
}: {
  orgId: string;
  dashboardId: string;
  widget?: Widget;
  orden: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [titulo, setTitulo] = useState(widget?.titulo ?? "");
  const [tipo, setTipo] = useState<TipoWidget>(widget?.tipo ?? "kpi");
  const [datasetId, setDatasetId] = useState<string>(widget?.consulta?.dataset_id ?? "");
  const [dims, setDims] = useState<string[]>(widget?.consulta?.dimensiones ?? []);
  const [metricas, setMetricas] = useState<Metrica[]>(
    (widget?.consulta?.metricas as Metrica[]) ?? [{ agg: "count" }],
  );
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const datasets = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => {
      const r = await listarDatasets();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const campos = useQuery({
    queryKey: ["campos", datasetId],
    queryFn: async () => {
      const r = await listarCampos(datasetId);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    enabled: Boolean(datasetId),
  });

  const dimensionesDisp = campos.data?.filter((c) => c.es_dimension) ?? [];
  const metricasDisp = campos.data?.filter((c) => c.es_metrica) ?? [];

  const consulta = useMemo(
    () => ({
      dataset_id: datasetId,
      dimensiones: tipo === "kpi" ? [] : dims,
      metricas,
      limite: tipo === "barra" ? 10 : 1000,
      ...(tipo === "barra" && metricas[0]
        ? { orden: { campo: aliasDe(metricas[0]), dir: "desc" as const } }
        : {}),
    }),
    [datasetId, dims, metricas, tipo],
  );

  const valido = campos.data ? validarConsulta(consulta, campos.data) : null;
  const previewWidget: Widget = {
    id: widget?.id ?? "preview",
    dashboard_id: dashboardId,
    tipo,
    titulo,
    consulta,
    visual: {},
    orden,
  };

  function setMetrica(i: number, cambios: Partial<Metrica>) {
    setMetricas((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...cambios } : m)));
  }

  async function guardar() {
    setError(null);
    if (!datasetId) { setError(t("dash.elige_dataset")); return; }
    if (campos.data && valido && !valido.ok) { setError(valido.error); return; }
    setGuardando(true);
    const res = widget
      ? await actualizarWidget(widget.id, { titulo, tipo, consulta })
      : await crearWidget(orgId, dashboardId, tipo, titulo || t(`dash.tipo_${tipo}`), consulta, orden);
    setGuardando(false);
    if (!res.ok) { setError(res.error); return; }
    onSaved();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex bg-black/40">
      <div className="flex flex-col w-full max-w-3xl gap-4 p-6 ml-auto overflow-y-auto bg-white dark:bg-gray-900">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">{t("dash.widget")}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>

        {error && (
          <div className="p-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">{error}</div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>{t("dash.titulo_widget")}</Label>
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={t(`dash.tipo_${tipo}`)} />
          </div>
          <div>
            <Label>{t("dash.tipo")}</Label>
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoWidget)}
              className="w-full h-11 px-3 border border-gray-300 rounded-lg bg-transparent dark:border-gray-700 dark:text-white/90 dark:bg-gray-900">
              {TIPOS_WIDGET.map((x) => <option key={x.tipo} value={x.tipo}>{x.icono} {t(`dash.tipo_${x.tipo}`)}</option>)}
            </select>
          </div>
        </div>

        <div>
          <Label>{t("dash.dataset")}</Label>
          <select value={datasetId} onChange={(e) => { setDatasetId(e.target.value); setDims([]); }}
            className="w-full h-11 px-3 border border-gray-300 rounded-lg bg-transparent dark:border-gray-700 dark:text-white/90 dark:bg-gray-900">
            <option value="">—</option>
            {datasets.data?.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </div>

        {/* Métricas */}
        <div>
          <Label>{t("dash.metricas")}</Label>
          <div className="space-y-2">
            {metricas.map((m, i) => (
              <div key={i} className="flex gap-2">
                <select value={m.agg} onChange={(e) => setMetrica(i, { agg: e.target.value as Metrica["agg"] })}
                  className="h-10 px-2 border border-gray-300 rounded-lg bg-transparent dark:border-gray-700 dark:text-white/90 dark:bg-gray-900">
                  {AGREGACIONES.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
                {m.agg !== "count" && (
                  <select value={m.campo ?? ""} onChange={(e) => setMetrica(i, { campo: e.target.value })}
                    className="flex-1 h-10 px-2 border border-gray-300 rounded-lg bg-transparent dark:border-gray-700 dark:text-white/90 dark:bg-gray-900">
                    <option value="">{t("dash.elige_campo")}</option>
                    {metricasDisp.map((c) => <option key={c.id} value={c.clave}>{c.etiqueta}</option>)}
                  </select>
                )}
                {metricas.length > 1 && (
                  <button onClick={() => setMetricas((p) => p.filter((_, idx) => idx !== i))} className="px-2 text-error-500">✕</button>
                )}
              </div>
            ))}
            <button onClick={() => setMetricas((p) => [...p, { agg: "sum" }])} className="text-sm text-brand-500 hover:text-brand-600">+ {t("dash.agregar_metrica")}</button>
          </div>
        </div>

        {/* Dimensiones (no aplican a KPI) */}
        {tipo !== "kpi" && (
          <div>
            <Label>{t("dash.dimensiones")} ({t("dash.max2")})</Label>
            <div className="flex flex-wrap gap-2">
              {dimensionesDisp.map((c) => {
                const activo = dims.includes(c.clave);
                return (
                  <button key={c.id}
                    onClick={() => setDims((p) => activo ? p.filter((x) => x !== c.clave) : p.length < 2 ? [...p, c.clave] : p)}
                    className={`px-3 py-1 text-sm rounded-full border ${activo ? "border-brand-500 text-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-gray-300 text-gray-600 dark:border-gray-700 dark:text-gray-400"}`}>
                    {c.etiqueta}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Vista previa */}
        <div>
          <Label>{t("dash.preview")}</Label>
          <div className="p-4 border border-gray-200 rounded-2xl dark:border-gray-800 h-64">
            {datasetId && (!valido || valido.ok)
              ? <WidgetRender widget={previewWidget} />
              : <div className="flex items-center justify-center h-full text-sm text-gray-400">{valido && !valido.ok ? valido.error : t("dash.configura_widget")}</div>}
          </div>
        </div>

        <div className="flex gap-3">
          <Button size="sm" variant="outline" onClick={onClose}>{t("admin.cancelar")}</Button>
          <Button size="sm" onClick={guardar} disabled={guardando}>{guardando ? t("auth.procesando") : t("dash.guardar")}</Button>
        </div>
      </div>
    </div>
  );
}
