import { supabase } from "../../lib/supabaseClient";
import { ok, err, type Result } from "../../lib/result";
import type { Consulta } from "./ast";
import type { Dashboard, FilaResultado, TipoWidget, Widget } from "./types";
import { listarCampos } from "../datos/api";

// --- Dashboards -------------------------------------------------------------
export async function listarDashboards(): Promise<Result<Dashboard[]>> {
  const { data, error } = await supabase
    .from("dashboards")
    .select("id, nombre, descripcion, publicado, es_predeterminado, creado_en")
    .order("es_predeterminado", { ascending: false })
    .order("creado_en", { ascending: false });
  return error ? err(error.message) : ok((data ?? []) as Dashboard[]);
}

export async function crearDashboard(
  orgId: string,
  nombre: string,
): Promise<Result<string>> {
  const { data, error } = await supabase
    .from("dashboards")
    .insert({ org_id: orgId, nombre })
    .select("id")
    .single();
  return error ? err(error.message) : ok((data as { id: string }).id);
}

export async function eliminarDashboard(id: string): Promise<Result<void>> {
  const { error } = await supabase.from("dashboards").delete().eq("id", id);
  return error ? err(error.message) : ok(undefined);
}

// --- Widgets ----------------------------------------------------------------
export async function listarWidgets(dashboardId: string): Promise<Result<Widget[]>> {
  const { data, error } = await supabase
    .from("widgets")
    .select("id, dashboard_id, tipo, titulo, consulta, visual, orden")
    .eq("dashboard_id", dashboardId)
    .order("orden");
  return error ? err(error.message) : ok((data ?? []) as Widget[]);
}

export async function crearWidget(
  orgId: string,
  dashboardId: string,
  tipo: TipoWidget,
  titulo: string,
  consulta: Partial<Consulta>,
  orden: number,
): Promise<Result<string>> {
  const { data, error } = await supabase
    .from("widgets")
    .insert({ org_id: orgId, dashboard_id: dashboardId, tipo, titulo, consulta, orden })
    .select("id")
    .single();
  return error ? err(error.message) : ok((data as { id: string }).id);
}

export async function actualizarWidget(
  id: string,
  cambios: Partial<Pick<Widget, "titulo" | "tipo" | "consulta" | "visual" | "orden">>,
): Promise<Result<void>> {
  const { error } = await supabase.from("widgets").update(cambios).eq("id", id);
  return error ? err(error.message) : ok(undefined);
}

export async function eliminarWidget(id: string): Promise<Result<void>> {
  const { error } = await supabase.from("widgets").delete().eq("id", id);
  return error ? err(error.message) : ok(undefined);
}

// --- Motor de consultas -----------------------------------------------------
export async function consultarDataset(consulta: Partial<Consulta>): Promise<Result<FilaResultado[]>> {
  const { data, error } = await supabase.rpc("consultar_dataset", { p_consulta: consulta });
  return error ? err(error.message) : ok((data ?? []) as FilaResultado[]);
}

// --- Dashboard autogenerado (el "momento aha" tras importar) ----------------
export async function autogenerarDashboard(
  orgId: string,
  datasetId: string,
  nombre: string,
): Promise<Result<string>> {
  const camposRes = await listarCampos(datasetId);
  if (!camposRes.ok) return camposRes;
  const campos = camposRes.value;

  const metricas = campos.filter((c) => c.es_metrica);
  const dimFecha = campos.find((c) => c.tipo === "fecha");
  const dimTexto = campos.find((c) => c.es_dimension && c.tipo === "texto");

  const dash = await crearDashboard(orgId, nombre);
  if (!dash.ok) return dash;
  const dashboardId = dash.value;

  let orden = 0;
  const tareas: Promise<Result<string>>[] = [];

  // KPIs: suma de las primeras métricas.
  for (const m of metricas.slice(0, 3)) {
    tareas.push(
      crearWidget(orgId, dashboardId, "kpi", m.etiqueta, {
        dataset_id: datasetId,
        metricas: [{ campo: m.clave, agg: "sum" }],
      }, orden++),
    );
  }
  // Serie de tiempo: métrica por fecha.
  if (dimFecha && metricas[0]) {
    tareas.push(
      crearWidget(orgId, dashboardId, "linea", `${metricas[0].etiqueta} por fecha`, {
        dataset_id: datasetId,
        dimensiones: [dimFecha.clave],
        metricas: [{ campo: metricas[0].clave, agg: "sum" }],
        orden: { campo: dimFecha.clave, dir: "asc" },
      }, orden++),
    );
  }
  // Barra: top por dimensión de texto.
  if (dimTexto && metricas[0]) {
    const alias = `sum_${metricas[0].clave}`;
    tareas.push(
      crearWidget(orgId, dashboardId, "barra", `${metricas[0].etiqueta} por ${dimTexto.etiqueta}`, {
        dataset_id: datasetId,
        dimensiones: [dimTexto.clave],
        metricas: [{ campo: metricas[0].clave, agg: "sum", alias }],
        orden: { campo: alias, dir: "desc" },
        limite: 10,
      }, orden++),
    );
  }
  // Conteo de registros como KPI si no había métricas.
  if (metricas.length === 0) {
    tareas.push(
      crearWidget(orgId, dashboardId, "kpi", "Registros", {
        dataset_id: datasetId,
        metricas: [{ agg: "count" }],
      }, orden++),
    );
  }

  const resultados = await Promise.all(tareas);
  const fallo = resultados.find((r) => !r.ok);
  if (fallo && !fallo.ok) return err(fallo.error);

  return ok(dashboardId);
}
