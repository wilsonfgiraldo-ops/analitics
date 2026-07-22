import { describe, it, expect } from "vitest";
import { validarConsulta, aliasDe } from "./ast";
import type { Campo } from "../datos/types";

// UUID v4 válido (versión 4 en el 3er grupo, variante 8 en el 4º): Zod 4 valida
// UUIDs según RFC 9562, así que un UUID "de relleno" no sirve como fixture.
const DS = "11111111-1111-4111-8111-111111111111";

function campo(clave: string, tipo: Campo["tipo"], extra?: Partial<Campo>): Campo {
  return {
    id: clave,
    dataset_id: DS,
    clave,
    etiqueta: clave,
    tipo,
    es_metrica: tipo === "numero" || tipo === "moneda" || tipo === "porcentaje",
    es_dimension: tipo === "texto" || tipo === "fecha",
    orden: 0,
    ...extra,
  };
}

const CAMPOS: Campo[] = [
  campo("ventas", "numero"),
  campo("sucursal", "texto"),
  campo("fecha", "fecha"),
];

describe("validarConsulta", () => {
  it("acepta una consulta válida y aplica defaults", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ campo: "ventas", agg: "sum" }] },
      CAMPOS,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.limite).toBe(1000);
      expect(r.value.dimensiones).toEqual([]);
    }
  });

  it("rechaza si no hay métricas", () => {
    const r = validarConsulta({ dataset_id: DS, metricas: [] }, CAMPOS);
    expect(r.ok).toBe(false);
  });

  it("rechaza dataset_id no-uuid", () => {
    const r = validarConsulta({ dataset_id: "x", metricas: [{ agg: "count" }] }, CAMPOS);
    expect(r.ok).toBe(false);
  });

  it("permite count sin campo", () => {
    const r = validarConsulta({ dataset_id: DS, metricas: [{ agg: "count" }] }, CAMPOS);
    expect(r.ok).toBe(true);
  });

  it("rechaza sum sobre campo no numérico", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ campo: "sucursal", agg: "sum" }] },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("sucursal");
  });

  it("rechaza campo de métrica inexistente", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ campo: "fantasma", agg: "avg" }] },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
  });

  it("rechaza más de 2 dimensiones", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ agg: "count" }], dimensiones: ["a", "b", "c"] },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
  });

  it("rechaza dimensión inexistente", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ agg: "count" }], dimensiones: ["fantasma"] },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
  });

  it("rechaza filtro sobre campo inexistente", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ agg: "count" }], filtros: [{ campo: "x", op: "eq", valor: "1" }] },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
  });

  it("acepta filtros y dimensiones válidos", () => {
    const r = validarConsulta(
      {
        dataset_id: DS,
        metricas: [{ campo: "ventas", agg: "sum", alias: "total" }],
        dimensiones: ["sucursal"],
        filtros: [{ campo: "fecha", op: "gte", valor: "2026-01-01" }],
        orden: { campo: "total", dir: "desc" },
      },
      CAMPOS,
    );
    expect(r.ok).toBe(true);
  });

  it("rechaza orden por columna que no está en la salida", () => {
    const r = validarConsulta(
      {
        dataset_id: DS,
        metricas: [{ campo: "ventas", agg: "sum" }],
        orden: { campo: "inexistente", dir: "asc" },
      },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
  });

  it("rechaza límite fuera de rango", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ agg: "count" }], limite: 99999 },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
  });

  it("aliasDe replica el alias que genera el SQL (agg_campo)", () => {
    // consultar_dataset usa: v_agg || '_' || coalesce(v_clave,'x')
    expect(aliasDe({ campo: "ventas", agg: "sum" })).toBe("sum_ventas");
    expect(aliasDe({ agg: "count" })).toBe("count_x");
    expect(aliasDe({ campo: "ventas", agg: "sum", alias: "total" })).toBe("total");
    expect(aliasDe(undefined)).toBe("valor");
  });

  it("rechaza operador inválido", () => {
    const r = validarConsulta(
      { dataset_id: DS, metricas: [{ agg: "count" }], filtros: [{ campo: "ventas", op: "raro", valor: "1" }] },
      CAMPOS,
    );
    expect(r.ok).toBe(false);
  });
});
