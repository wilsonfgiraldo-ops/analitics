export interface Dataset {
  id: string;
  nombre: string;
  descripcion: string | null;
  filas_count: number;
  creado_en: string;
}

export interface Campo {
  id: string;
  dataset_id: string;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  es_metrica: boolean;
  es_dimension: boolean;
  orden: number;
}

export type TipoCampo = "texto" | "numero" | "moneda" | "fecha" | "booleano" | "porcentaje";

export interface ColumnaPreview {
  nombre: string;
  tipo: TipoCampo;
}

export interface PreviewResultado {
  columnas: ColumnaPreview[];
  muestra: Record<string, string>[];
  total_muestra: number;
}

/** Un elemento del mapeo columna origen → campo destino. */
export interface MapItem {
  origen: string;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  es_metrica: boolean;
  es_dimension: boolean;
  requerido: boolean;
  incluir: boolean;
}

export interface Ejecucion {
  id: string;
  estado: string;
  filas_leidas: number;
  filas_validas: number;
  filas_error: number;
  filas_cargadas: number;
  error: string | null;
}

export interface ErrorFila {
  numero_fila: number;
  campo: string | null;
  regla: string;
  valor: string | null;
  mensaje: string;
}

export const TIPOS_CAMPO: TipoCampo[] = ["texto", "numero", "moneda", "fecha", "booleano", "porcentaje"];

/** Deriva una clave técnica (snake) a partir del nombre de columna. */
export function aClave(nombre: string): string {
  return nombre
    .normalize("NFD")
    .split("")
    .filter((ch) => {
      const c = ch.charCodeAt(0);
      return c < 0x0300 || c > 0x036f;
    })
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "campo";
}
