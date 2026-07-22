import { useState } from "react";
import { useParams, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import Button from "../../components/ui/button/Button";
import { useAuth } from "../auth/useAuth";
import WidgetRender from "./WidgetRender";
import WidgetEditor from "./WidgetEditor";
import { listarWidgets, eliminarWidget, listarDashboards } from "./api";
import type { Widget } from "./types";

export default function Constructor() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { orgId } = useAuth();
  const qc = useQueryClient();
  const [editor, setEditor] = useState<{ widget?: Widget } | null>(null);

  const dashboard = useQuery({
    queryKey: ["dashboards"],
    queryFn: async () => {
      const r = await listarDashboards();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    select: (todos) => todos.find((d) => d.id === id),
  });

  const widgets = useQuery({
    queryKey: ["widgets", id],
    queryFn: async () => {
      const r = await listarWidgets(id);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const mutDel = useMutation({
    mutationFn: async (widgetId: string) => {
      const r = await eliminarWidget(widgetId);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["widgets", id] }),
  });

  const items = widgets.data ?? [];
  const proximoOrden = items.length;

  return (
    <>
      <PageMeta title={`${t("dash.constructor")} · SOLTEC Analytics`} description={t("dash.constructor")} />
      <div className="flex items-center justify-between mb-6">
        <div>
          <button onClick={() => navigate("/dashboards")} className="mb-1 text-sm text-brand-500 hover:text-brand-600">← {t("dash.titulo")}</button>
          <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">{dashboard.data?.nombre ?? "—"}</h1>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate(`/dashboards/${id}`)}>{t("dash.ver")}</Button>
          <Button size="sm" onClick={() => setEditor({})}>+ {t("dash.agregar_widget")}</Button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-10 text-center border border-dashed rounded-2xl border-gray-300 dark:border-gray-700">
          <p className="mb-4 text-gray-500 dark:text-gray-400">{t("dash.constructor_vacio")}</p>
          <Button size="sm" onClick={() => setEditor({})}>+ {t("dash.agregar_widget")}</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((w) => (
            <div key={w.id} className="p-4 border border-gray-200 rounded-2xl dark:border-gray-800 dark:bg-white/[0.03]">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">{w.titulo}</h3>
                <div className="flex gap-2 text-sm">
                  <button onClick={() => setEditor({ widget: w })} className="text-brand-500 hover:text-brand-600">{t("dash.editar")}</button>
                  <button onClick={() => mutDel.mutate(w.id)} className="text-error-500 hover:text-error-600">✕</button>
                </div>
              </div>
              <div className={w.tipo === "kpi" ? "h-28" : "h-64"}>
                <WidgetRender widget={w} />
              </div>
            </div>
          ))}
        </div>
      )}

      {editor && orgId && (
        <WidgetEditor
          orgId={orgId}
          dashboardId={id}
          widget={editor.widget}
          orden={editor.widget?.orden ?? proximoOrden}
          onClose={() => setEditor(null)}
          onSaved={() => qc.invalidateQueries({ queryKey: ["widgets", id] })}
        />
      )}
    </>
  );
}
