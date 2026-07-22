import { z } from "zod";
import { ok, err, type Result } from "../../lib/result";
import type { Campo } from "../datos/types";

// AST de consulta: estructura validada que viaja a la RPC consultar_dataset.
// El cliente valida para UX; la autoridad real es la validación en la base de datos.

export const AGREGACIONES = ["sum", "avg", "min", "max", "count", "count_distinct"] as const;
export const OPERADORES = ["eq", "neq", "gt", "gte", "lt", "lte", "contiene"] as const;

export const metricaSchema = z.object({
  campo: z.string().optional(),
  agg: z.enum(AGREGACIONES),
  alias: z.string().optional(),
});

export const filtroSchema = z.object({
  campo: z.string().min(1),
  op: z.enum(OPERADORES),
  valor: z.string(),
});

export const ordenSchema = z.object({
  campo: z.string().min(1),
  dir: z.enum(["asc", "desc"]).default("asc"),
});

export const consultaSchema = z.object({
  dataset_id: z.string().uuid(),
  metricas: z.array(metricaSchema).min(1, "Agrega al menos una métrica").max(6),
  dimensiones: z.array(z.string()).max(2, "Máximo 2 dimensiones").default([]),
  filtros: z.array(filtroSchema).max(20).default([]),
  orden: ordenSchema.nullish(),
  limite: z.number().int().min(1).max(10000).default(1000),
});

export type Consulta = z.infer<typeof consultaSchema>;
export type Metrica = z.infer<typeof metricaSchema>;
export type Filtro = z.infer<typeof filtroSchema>;

/**
 * Alias de la columna de salida de una métrica. DEBE coincidir con el que genera
 * consultar_dataset en SQL (`agg || '_' || campo`), o los gráficos no encontrarán
 * el valor en la fila resultante.
 */
export function aliasDe(m: Partial<Metrica> | undefined): string {
  if (!m) return "valor";
  return m.alias ?? `${m.agg}_${m.campo ?? "x"}`;
}

/**
 * Valida una consulta contra el esquema del dataset: campos existentes,
 * agregaciones sólo sobre campos numéricos (salvo count), dimensiones válidas.
 * Devuelve la consulta normalizada o un mensaje de error.
 */
export function validarConsulta(raw: unknown, campos: Campo[]): Result<Consulta> {
  const parsed = consultaSchema.safeParse(raw);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Consulta inválida");
  }
  const consulta = parsed.data;
  const porClave = new Map(campos.map((c) => [c.clave, c]));
  const numericos = new Set(["numero", "moneda", "porcentaje"]);

  for (const m of consulta.metricas) {
    if (m.agg === "count") continue; // count no requiere campo
    if (!m.campo || !porClave.has(m.campo)) {
      return err(`Campo desconocido en métrica: ${m.campo ?? "(vacío)"}`);
    }
    const campo = porClave.get(m.campo)!;
    if ((m.agg === "sum" || m.agg === "avg") && !numericos.has(campo.tipo)) {
      return err(`No se puede ${m.agg} sobre el campo no numérico "${m.campo}"`);
    }
  }

  for (const d of consulta.dimensiones) {
    if (!porClave.has(d)) return err(`Dimensión desconocida: ${d}`);
  }

  for (const f of consulta.filtros) {
    if (!porClave.has(f.campo)) return err(`Campo desconocido en filtro: ${f.campo}`);
  }

  if (consulta.orden) {
    const salidas = new Set<string>([
      ...consulta.dimensiones,
      ...consulta.metricas.map((m) => m.alias ?? `${m.agg}_${m.campo ?? "x"}`),
    ]);
    if (!salidas.has(consulta.orden.campo)) {
      return err(`El orden debe ser por una columna de la consulta: ${consulta.orden.campo}`);
    }
  }

  return ok(consulta);
}
