/**
 * Plantillas de ejemplo para carga masiva. Son genéricas a propósito (el
 * producto no asume industria): sirven para que el usuario vea el formato
 * esperado y pueda probar la importación en un minuto.
 */
export interface Plantilla {
  id: string;
  archivo: string;
  columnas: string[];
  filas: (string | number)[][];
}

function hoyMenos(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

export const PLANTILLAS: Plantilla[] = [
  {
    id: "ventas",
    archivo: "plantilla-ventas.csv",
    columnas: ["fecha", "sucursal", "categoria", "producto", "cantidad", "valor"],
    filas: [
      [hoyMenos(30), "Norte", "Bebidas", "Producto A", 12, 240000],
      [hoyMenos(29), "Norte", "Snacks", "Producto B", 5, 75000],
      [hoyMenos(28), "Sur", "Bebidas", "Producto A", 20, 400000],
      [hoyMenos(20), "Sur", "Aseo", "Producto C", 8, 96000],
      [hoyMenos(12), "Centro", "Bebidas", "Producto D", 15, 300000],
      [hoyMenos(5), "Centro", "Snacks", "Producto B", 9, 135000],
      [hoyMenos(1), "Norte", "Aseo", "Producto C", 3, 36000],
    ],
  },
  {
    id: "inventario",
    archivo: "plantilla-inventario.csv",
    columnas: ["fecha", "bodega", "sku", "descripcion", "existencia", "costo_unitario"],
    filas: [
      [hoyMenos(7), "Principal", "SKU-001", "Artículo 1", 120, 8500],
      [hoyMenos(7), "Principal", "SKU-002", "Artículo 2", 45, 12300],
      [hoyMenos(7), "Secundaria", "SKU-001", "Artículo 1", 60, 8500],
      [hoyMenos(1), "Secundaria", "SKU-003", "Artículo 3", 15, 22000],
    ],
  },
  {
    id: "clientes",
    archivo: "plantilla-clientes.csv",
    columnas: ["fecha_alta", "cliente", "ciudad", "segmento", "compras", "valor_total"],
    filas: [
      [hoyMenos(120), "Cliente Uno", "Bogotá", "Mayorista", 14, 5400000],
      [hoyMenos(90), "Cliente Dos", "Medellín", "Minorista", 6, 890000],
      [hoyMenos(45), "Cliente Tres", "Cali", "Mayorista", 22, 7300000],
      [hoyMenos(10), "Cliente Cuatro", "Barranquilla", "Minorista", 2, 210000],
    ],
  },
];

function aCsv(p: Plantilla): string {
  const escapar = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [p.columnas.map(escapar).join(","), ...p.filas.map((f) => f.map(escapar).join(","))].join("\n");
}

/** Descarga la plantilla como CSV (con BOM para que Excel respete los acentos). */
export function descargarPlantilla(p: Plantilla): void {
  const blob = new Blob(["﻿" + aCsv(p)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = p.archivo;
  a.click();
  URL.revokeObjectURL(url);
}
