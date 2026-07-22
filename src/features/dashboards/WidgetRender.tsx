import { useQuery } from "@tanstack/react-query";
import Chart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { useTranslation } from "react-i18next";
import { consultarDataset } from "./api";
import type { FilaResultado, Widget } from "./types";
import { aliasDe } from "./ast";

function numero(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return isNaN(n) ? 0 : n;
}

export default function WidgetRender({ widget }: { widget: Widget }) {
  const { t } = useTranslation();
  const consulta = widget.consulta;

  const q = useQuery({
    queryKey: ["widget-data", widget.id, JSON.stringify(consulta)],
    queryFn: async () => {
      const r = await consultarDataset(consulta);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    enabled: Boolean(consulta?.dataset_id && (consulta?.metricas?.length ?? 0) > 0),
  });

  if (!consulta?.dataset_id) {
    return <Vacio texto={t("dash.widget_sin_config")} />;
  }
  if (q.isLoading) return <Skeleton />;
  if (q.error) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2 text-sm text-error-600">
        <span>{(q.error as Error).message}</span>
        <button onClick={() => q.refetch()} className="text-brand-500 hover:text-brand-600">
          {t("common.reintentar")}
        </button>
      </div>
    );
  }
  const rows = q.data ?? [];
  if (rows.length === 0) return <Vacio texto={t("dash.sin_datos")} />;

  switch (widget.tipo) {
    case "kpi":
      return <KpiView rows={rows} metricaAlias={aliasDe(consulta.metricas?.[0])} />;
    case "tabla":
      return <TablaView rows={rows} />;
    case "linea":
    case "barra":
    case "pastel":
      return <ChartView widget={widget} rows={rows} />;
    default:
      return <Vacio texto={widget.tipo} />;
  }
}

function KpiView({ rows, metricaAlias }: { rows: FilaResultado[]; metricaAlias: string }) {
  const valor = numero(rows[0]?.[metricaAlias]);
  return (
    <div className="flex flex-col items-center justify-center h-full">
      <span className="text-3xl font-bold text-gray-800 dark:text-white/90">
        {valor.toLocaleString(undefined, { maximumFractionDigits: 2 })}
      </span>
    </div>
  );
}

function TablaView({ rows }: { rows: FilaResultado[] }) {
  const cols = Object.keys(rows[0] ?? {});
  return (
    <div className="overflow-auto max-h-full">
      <table className="w-full text-sm">
        <thead className="text-left text-gray-500 dark:text-gray-400">
          <tr>{cols.map((c) => <th key={c} className="px-2 py-1 whitespace-nowrap">{c}</th>)}</tr>
        </thead>
        <tbody className="text-gray-700 dark:text-gray-300">
          {rows.slice(0, 100).map((r, i) => (
            <tr key={i} className="border-t border-gray-100 dark:border-gray-800">
              {cols.map((c) => <td key={c} className="px-2 py-1 whitespace-nowrap">{String(r[c] ?? "")}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChartView({ widget, rows }: { widget: Widget; rows: FilaResultado[] }) {
  const consulta = widget.consulta;
  const dimKey = consulta.dimensiones?.[0];
  const alias = aliasDe(consulta.metricas?.[0]);
  const categorias = dimKey ? rows.map((r) => String(r[dimKey] ?? "")) : rows.map((_, i) => `#${i + 1}`);
  const valores = rows.map((r) => numero(r[alias]));

  if (widget.tipo === "pastel") {
    const opciones: ApexOptions = {
      labels: categorias,
      legend: { position: "bottom" },
      dataLabels: { enabled: true },
    };
    return <Chart type="pie" options={opciones} series={valores} height="100%" />;
  }

  const opciones: ApexOptions = {
    chart: { toolbar: { show: false }, fontFamily: "Outfit, sans-serif" },
    colors: ["#465fff"],
    xaxis: { categories: categorias },
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: 2 },
    grid: { borderColor: "#e4e7ec" },
  };
  return (
    <Chart
      type={widget.tipo === "linea" ? "line" : "bar"}
      options={opciones}
      series={[{ name: alias, data: valores }]}
      height="100%"
    />
  );
}

function Skeleton() {
  return <div className="w-full h-full rounded-lg animate-pulse bg-gray-100 dark:bg-gray-800" />;
}

function Vacio({ texto }: { texto: string }) {
  return (
    <div className="flex items-center justify-center h-full text-sm text-gray-400">{texto}</div>
  );
}
