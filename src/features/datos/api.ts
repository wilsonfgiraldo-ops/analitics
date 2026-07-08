import { supabase } from "../../lib/supabaseClient";
import { ok, err, type Result } from "../../lib/result";
import type { Campo, Dataset, ErrorFila, MapItem, PreviewResultado } from "./types";

async function authHeader(): Promise<Record<string, string> | undefined> {
  const { data } = await supabase.auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : undefined;
}

export async function listarDatasets(): Promise<Result<Dataset[]>> {
  const { data, error } = await supabase
    .from("conjuntos_datos")
    .select("id, nombre, descripcion, filas_count, creado_en")
    .order("creado_en", { ascending: false });
  return error ? err(error.message) : ok((data ?? []) as Dataset[]);
}

export async function crearDataset(nombre: string, descripcion: string | null): Promise<Result<string>> {
  const { data, error } = await supabase.rpc("crear_dataset", {
    p_nombre: nombre,
    p_descripcion: descripcion,
  });
  return error ? err(error.message) : ok(data as string);
}

export async function eliminarDataset(id: string): Promise<Result<void>> {
  const { error } = await supabase.from("conjuntos_datos").delete().eq("id", id);
  return error ? err(error.message) : ok(undefined);
}

/** Sube el archivo al bucket privado, en la carpeta de la organización. */
export async function subirArchivo(orgId: string, file: File): Promise<Result<string>> {
  const limpio = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${orgId}/${crypto.randomUUID()}-${limpio}`;
  const { error } = await supabase.storage.from("importaciones").upload(path, file, {
    upsert: false,
  });
  return error ? err(error.message) : ok(path);
}

export async function previewArchivo(archivoPath: string): Promise<Result<PreviewResultado>> {
  const { data, error } = await supabase.functions.invoke("etl-runner/preview", {
    body: { archivo_path: archivoPath },
    headers: await authHeader(),
  });
  if (error) return err(error.message);
  if (!data?.ok) return err(data?.error ?? "Error al previsualizar");
  return ok(data as PreviewResultado);
}

export async function iniciarImportacion(
  datasetId: string,
  archivoPath: string,
  archivoNombre: string,
  modo: string,
  mapeo: MapItem[],
): Promise<Result<string>> {
  const mapeoLimpio = mapeo
    .filter((m) => m.incluir && m.clave)
    .map((m) => ({
      origen: m.origen,
      clave: m.clave,
      etiqueta: m.etiqueta,
      tipo: m.tipo,
      es_metrica: m.es_metrica,
      es_dimension: m.es_dimension,
      requerido: m.requerido,
    }));
  const { data, error } = await supabase.rpc("iniciar_importacion", {
    p_dataset: datasetId,
    p_path: archivoPath,
    p_nombre: archivoNombre,
    p_modo: modo,
    p_mapeo: mapeoLimpio,
  });
  return error ? err(error.message) : ok(data as string);
}

export async function ejecutarImportacion(ejecucionId: string): Promise<Result<void>> {
  const { data, error } = await supabase.functions.invoke("etl-runner/ejecutar", {
    body: { ejecucion_id: ejecucionId },
    headers: await authHeader(),
  });
  if (error) return err(error.message);
  if (!data?.ok) return err(data?.error ?? "La importación falló");
  return ok(undefined);
}

export async function listarCampos(datasetId: string): Promise<Result<Campo[]>> {
  const { data, error } = await supabase
    .from("campos_dataset")
    .select("id, dataset_id, clave, etiqueta, tipo, es_metrica, es_dimension, orden")
    .eq("dataset_id", datasetId)
    .order("orden");
  return error ? err(error.message) : ok((data ?? []) as Campo[]);
}

export async function actualizarCampo(
  id: string,
  cambios: Partial<Pick<Campo, "etiqueta" | "es_metrica" | "es_dimension" | "tipo">>,
): Promise<Result<void>> {
  const { error } = await supabase.from("campos_dataset").update(cambios).eq("id", id);
  return error ? err(error.message) : ok(undefined);
}

export async function muestraDataset(datasetId: string): Promise<Result<Record<string, unknown>[]>> {
  const { data, error } = await supabase.rpc("muestra_dataset", {
    p_dataset: datasetId,
    p_limite: 50,
  });
  return error ? err(error.message) : ok((data ?? []) as Record<string, unknown>[]);
}

export async function listarErrores(ejecucionId: string): Promise<Result<ErrorFila[]>> {
  const { data, error } = await supabase
    .from("etl_errores")
    .select("numero_fila, campo, regla, valor, mensaje")
    .eq("ejecucion_id", ejecucionId)
    .order("numero_fila")
    .limit(500);
  return error ? err(error.message) : ok((data ?? []) as ErrorFila[]);
}
