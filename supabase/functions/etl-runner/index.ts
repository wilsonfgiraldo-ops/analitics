// Edge Function `etl-runner` — motor de importación CSV/Excel.
//   POST .../etl-runner/preview   { archivo_path }        → columnas + muestra
//   POST .../etl-runner/ejecutar  { ejecucion_id }        → carga con progreso
// Usa service_role para leer Storage y escribir en el esquema `datos`.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
import { preflight, json } from "../_shared/cors.ts";

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").trim();
const SERVICE_KEY = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
const ANON_KEY = (Deno.env.get("SUPABASE_ANON_KEY") ?? "").trim();
const LOTE = 1000;

// --- utilidades -------------------------------------------------------------
function admin(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_KEY);
}

async function usuarioDe(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const c = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
  });
  const { data } = await c.auth.getUser();
  return data.user;
}

// FNV-1a: hash rápido y determinista para deduplicar filas.
function hashFila(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16);
}

function detectarTipo(valores: string[]): "numero" | "fecha" | "texto" {
  const no = valores.filter((v) => v !== "" && v != null);
  if (no.length === 0) return "texto";
  if (no.every((v) => !isNaN(Number(String(v).replace(",", "."))))) return "numero";
  if (no.every((v) => !isNaN(Date.parse(String(v))))) return "fecha";
  return "texto";
}

// Convierte el archivo (bytes) en una matriz de strings [filas][columnas].
function aMatriz(nombre: string, bytes: Uint8Array): string[][] {
  const esExcel = /\.(xlsx|xls)$/i.test(nombre);
  if (esExcel) {
    const wb = XLSX.read(bytes, { type: "array" });
    const hoja = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(hoja, { header: 1, raw: false, defval: "" }) as string[][];
  }
  // CSV: detecta delimitador entre coma y punto y coma.
  const texto = new TextDecoder("utf-8").decode(bytes);
  const primera = texto.split(/\r?\n/)[0] ?? "";
  const delim = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  return texto
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "")
    .map((linea) => linea.split(delim).map((c) => c.trim().replace(/^"|"$/g, "")));
}

function coerce(valor: string, tipo: string): { ok: boolean; out: unknown } {
  const v = (valor ?? "").trim();
  if (v === "") return { ok: true, out: null };
  if (tipo === "numero" || tipo === "moneda" || tipo === "porcentaje") {
    const n = Number(v.replace(/[^0-9.,-]/g, "").replace(",", "."));
    return isNaN(n) ? { ok: false, out: null } : { ok: true, out: n };
  }
  if (tipo === "fecha") {
    const t = Date.parse(v);
    return isNaN(t) ? { ok: false, out: null } : { ok: true, out: new Date(t).toISOString().slice(0, 10) };
  }
  if (tipo === "booleano") {
    return { ok: true, out: /^(true|1|si|sí|yes)$/i.test(v) };
  }
  return { ok: true, out: v };
}

async function descargar(path: string): Promise<Uint8Array> {
  const { data, error } = await admin().storage.from("importaciones").download(path);
  if (error || !data) throw new Error(`No se pudo leer el archivo: ${error?.message}`);
  return new Uint8Array(await data.arrayBuffer());
}

// --- handlers ---------------------------------------------------------------
async function preview(req: Request, archivoPath: string): Promise<Response> {
  const bytes = await descargar(archivoPath);
  const nombre = archivoPath.split("/").pop() ?? "";
  const matriz = aMatriz(nombre, bytes);
  if (matriz.length === 0) return json(req, { ok: false, error: "Archivo vacío" }, 400);
  const encabezados = matriz[0].map((h, i) => (h?.toString().trim() || `columna_${i + 1}`));
  const filas = matriz.slice(1, 51);
  const columnas = encabezados.map((nombre, i) => ({
    nombre,
    tipo: detectarTipo(filas.map((f) => String(f[i] ?? ""))),
  }));
  const muestra = filas.slice(0, 20).map((f) =>
    Object.fromEntries(encabezados.map((h, i) => [h, f[i] ?? ""]))
  );
  return json(req, { ok: true, columnas, muestra, total_muestra: filas.length });
}

interface MapItem {
  origen: string;
  clave: string;
  tipo: string;
  requerido?: boolean;
}

async function ejecutar(req: Request, ejecucionId: string, userId: string): Promise<Response> {
  const sb = admin();
  const { data: ejec } = await sb.from("etl_ejecuciones").select("*").eq("id", ejecucionId).single();
  if (!ejec) return json(req, { ok: false, error: "Ejecución inexistente" }, 404);

  // El usuario debe pertenecer a la organización de la ejecución.
  const { data: miembro } = await sb
    .from("membresias")
    .select("id")
    .eq("org_id", ejec.org_id)
    .eq("usuario_id", userId)
    .eq("estado", "activa")
    .maybeSingle();
  if (!miembro) return json(req, { ok: false, error: "No autorizado" }, 403);

  await sb.from("etl_ejecuciones").update({ estado: "procesando" }).eq("id", ejecucionId);

  try {
    const bytes = await descargar(ejec.archivo_path);
    const matriz = aMatriz(ejec.archivo_nombre, bytes);
    const encabezados = (matriz[0] ?? []).map((h, i) => (h?.toString().trim() || `columna_${i + 1}`));
    const idx = new Map(encabezados.map((h, i) => [h, i]));
    const mapeo = (ejec.mapeo as MapItem[]).filter((m) => m.clave && m.origen);
    const campoFecha = mapeo.find((m) => m.tipo === "fecha");

    const filasDatos = matriz.slice(1);
    const validas: { org_id: string; dataset_id: string; fila: Record<string, unknown>; fecha_ref: string | null; hash_fila: string }[] = [];
    const errores: { org_id: string; ejecucion_id: string; numero_fila: number; campo: string | null; regla: string; valor: string | null; mensaje: string }[] = [];
    let leidas = 0;

    for (const fila of filasDatos) {
      leidas++;
      const obj: Record<string, unknown> = {};
      let filaOk = true;
      for (const m of mapeo) {
        const raw = String(fila[idx.get(m.origen) ?? -1] ?? "");
        if (m.requerido && raw.trim() === "") {
          errores.push({ org_id: ejec.org_id, ejecucion_id: ejecucionId, numero_fila: leidas, campo: m.clave, regla: "requerido", valor: raw, mensaje: `Campo "${m.clave}" es obligatorio` });
          filaOk = false;
          continue;
        }
        const c = coerce(raw, m.tipo);
        if (!c.ok) {
          errores.push({ org_id: ejec.org_id, ejecucion_id: ejecucionId, numero_fila: leidas, campo: m.clave, regla: "tipo", valor: raw, mensaje: `"${raw}" no es un valor de tipo ${m.tipo}` });
          filaOk = false;
          continue;
        }
        obj[m.clave] = c.out;
      }
      if (filaOk) {
        const fecha = campoFecha ? (obj[campoFecha.clave] as string | null) : null;
        validas.push({
          org_id: ejec.org_id,
          dataset_id: ejec.dataset_id,
          fila: obj,
          fecha_ref: fecha,
          hash_fila: hashFila(`${ejec.dataset_id}:${JSON.stringify(obj)}`),
        });
      }
      if (leidas % 2000 === 0) {
        await sb.from("etl_ejecuciones").update({ filas_leidas: leidas, filas_validas: validas.length, filas_error: errores.length }).eq("id", ejecucionId);
      }
    }

    // Umbral de aborto: si >50% de filas fallan, no se carga nada.
    if (leidas > 0 && errores.length > leidas * 0.5) {
      await sb.from("etl_errores").insert(errores.slice(0, 500));
      await sb.from("etl_ejecuciones").update({
        estado: "fallido",
        filas_leidas: leidas, filas_validas: validas.length, filas_error: errores.length,
        error: "Más del 50% de las filas tienen errores; no se cargó nada.",
        terminado_en: new Date().toISOString(),
      }).eq("id", ejecucionId);
      return json(req, { ok: false, error: "Umbral de errores superado" }, 200);
    }

    // Carga por lotes vía RPC definer (dedup por hash dentro de la función).
    let cargadas = 0;
    for (let i = 0; i < validas.length; i += LOTE) {
      const lote = validas.slice(i, i + LOTE);
      const { data: insertadas, error } = await sb.rpc("cargar_filas", { p_filas: lote });
      if (error) throw new Error(error.message);
      cargadas += (insertadas as number) ?? 0;
      await sb.from("etl_ejecuciones").update({ filas_cargadas: cargadas }).eq("id", ejecucionId);
    }

    if (errores.length > 0) await sb.from("etl_errores").insert(errores.slice(0, 500));

    // Recalcula el contador del dataset.
    await sb.rpc("recontar_dataset", { p_dataset: ejec.dataset_id });

    await sb.from("etl_ejecuciones").update({
      estado: errores.length > 0 ? "completado_con_errores" : "completado",
      filas_leidas: leidas, filas_validas: validas.length,
      filas_error: errores.length, filas_cargadas: cargadas,
      resumen: { leidas, validas: validas.length, errores: errores.length, cargadas },
      terminado_en: new Date().toISOString(),
    }).eq("id", ejecucionId);

    return json(req, { ok: true, leidas, cargadas, errores: errores.length });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await sb.from("etl_ejecuciones").update({ estado: "fallido", error: msg, terminado_en: new Date().toISOString() }).eq("id", ejecucionId);
    return json(req, { ok: false, error: msg }, 500);
  }
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  const usuario = await usuarioDe(req);
  if (!usuario) return json(req, { ok: false, error: "No autenticado" }, 401);

  const url = new URL(req.url);
  const ruta = url.pathname.split("/").filter(Boolean).pop();
  let body: { archivo_path?: string; ejecucion_id?: string } = {};
  try {
    body = await req.json();
  } catch {
    return json(req, { ok: false, error: "JSON inválido" }, 400);
  }

  if (ruta === "preview" && body.archivo_path) {
    return await preview(req, body.archivo_path);
  }
  if (ruta === "ejecutar" && body.ejecucion_id) {
    return await ejecutar(req, body.ejecucion_id, usuario.id);
  }
  return json(req, { ok: false, error: "Ruta o parámetros inválidos" }, 400);
});
