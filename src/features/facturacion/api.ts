import { supabase } from "../../lib/supabaseClient";
import { ok, err, type Result } from "../../lib/result";

export interface Plan {
  id: string;
  nombre: string;
  precio_mes: number;
  precio_anio: number;
  limites: Record<string, number>;
  orden: number;
}

export interface Suscripcion {
  plan_id: string;
  estado: "trial" | "activa" | "morosa" | "suspendida" | "cancelada";
  ciclo: "mensual" | "anual";
  trial_hasta: string | null;
  periodo_actual_fin: string | null;
}

export interface UsoLimite {
  recurso: string;
  usado: number;
  limite: number; // -1 = ilimitado
}

export async function listarPlanes(): Promise<Result<Plan[]>> {
  const { data, error } = await supabase
    .from("planes")
    .select("id, nombre, precio_mes, precio_anio, limites, orden")
    .order("orden");
  return error ? err(error.message) : ok((data ?? []) as Plan[]);
}

export async function obtenerSuscripcion(): Promise<Result<Suscripcion | null>> {
  const { data, error } = await supabase
    .from("suscripciones")
    .select("plan_id, estado, ciclo, trial_hasta, periodo_actual_fin")
    .maybeSingle();
  return error ? err(error.message) : ok((data ?? null) as Suscripcion | null);
}

export async function usoYLimites(): Promise<Result<UsoLimite[]>> {
  const { data, error } = await supabase.rpc("uso_y_limites");
  return error ? err(error.message) : ok((data ?? []) as UsoLimite[]);
}

/** Días restantes de prueba (null si no está en trial). */
export function diasDeTrial(s: Suscripcion | null): number | null {
  if (!s || s.estado !== "trial" || !s.trial_hasta) return null;
  const ms = new Date(s.trial_hasta).getTime() - Date.now();
  return Math.max(Math.ceil(ms / 86_400_000), 0);
}
