import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import WidgetRender from "./WidgetRender";
import { listarWidgets } from "./api";
import type { Widget } from "./types";

/** Renderiza los widgets de un dashboard en una grilla responsiva (solo lectura). */
export default function DashboardView({ dashboardId }: { dashboardId: string }) {
  const { t } = useTranslation();
  const widgets = useQuery({
    queryKey: ["widgets", dashboardId],
    queryFn: async () => {
      const r = await listarWidgets(dashboardId);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  if (widgets.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-56 rounded-2xl animate-pulse bg-gray-100 dark:bg-gray-800" />
        ))}
      </div>
    );
  }
  if (widgets.error) {
    return <p className="text-sm text-error-600">{(widgets.error as Error).message}</p>;
  }
  const items = widgets.data ?? [];
  if (items.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">{t("dash.sin_widgets")}</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((w) => (
        <WidgetCard key={w.id} widget={w} />
      ))}
    </div>
  );
}

function WidgetCard({ widget }: { widget: Widget }) {
  const alto = widget.tipo === "kpi" ? "h-32" : "h-72";
  return (
    <div className="p-4 border border-gray-200 rounded-2xl dark:border-gray-800 dark:bg-white/[0.03]">
      <h3 className="mb-2 text-sm font-medium text-gray-600 dark:text-gray-400">{widget.titulo}</h3>
      <div className={alto}>
        <WidgetRender widget={widget} />
      </div>
    </div>
  );
}
