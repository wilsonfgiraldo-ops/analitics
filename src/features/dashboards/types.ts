import type { Consulta } from "./ast";

export type TipoWidget = "kpi" | "linea" | "barra" | "pastel" | "tabla" | "texto";

export const TIPOS_WIDGET: { tipo: TipoWidget; icono: string }[] = [
  { tipo: "kpi", icono: "🔢" },
  { tipo: "linea", icono: "📈" },
  { tipo: "barra", icono: "📊" },
  { tipo: "pastel", icono: "🥧" },
  { tipo: "tabla", icono: "🗒️" },
];

export interface Dashboard {
  id: string;
  nombre: string;
  descripcion: string | null;
  publicado: boolean;
  es_predeterminado: boolean;
  creado_en: string;
}

export interface Widget {
  id: string;
  dashboard_id: string;
  tipo: TipoWidget;
  titulo: string;
  consulta: Partial<Consulta>;
  visual: Record<string, unknown>;
  orden: number;
}

/** Fila de resultado de consultar_dataset (objeto dinámico dimensión→valor, métrica→número). */
export type FilaResultado = Record<string, string | number | null>;
