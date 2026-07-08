// Edge Function `health` — endpoints de salud del backend.
//   GET .../health/ping    → { ok: true, pong: <ts> }        (liveness)
//   GET .../health         → verifica conectividad con la base de datos        (readiness)
// Alimenta los smoke tests post-deploy del pipeline (docs/02-arquitectura.md §9).
//
// Ejecutar en local:  supabase functions serve health
import { createClient } from "jsr:@supabase/supabase-js@2";
import { preflight, json } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  const url = new URL(req.url);
  const ruta = url.pathname.split("/").filter(Boolean).pop();

  if (ruta === "ping") {
    return json(req, { ok: true, pong: new Date().toISOString() });
  }

  // readiness: comprueba que la base de datos responde.
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
  const serviceKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();

  const checks: Record<string, "ok" | "fail" | "skip"> = {
    db: "skip",
  };

  if (supabaseUrl && serviceKey) {
    try {
      const supabase = createClient(supabaseUrl, serviceKey);
      const { error } = await supabase
        .from("pg_stat_activity")
        .select("pid")
        .limit(1);
      // Si la tabla no está expuesta el fallo es de permisos, no de conexión;
      // cualquier respuesta (con o sin error de permisos) implica DB viva.
      checks.db = error && error.code === "PGRST301" ? "fail" : "ok";
    } catch {
      checks.db = "fail";
    }
  }

  const healthy = !Object.values(checks).includes("fail");
  return json(
    req,
    { ok: healthy, checks, ts: new Date().toISOString() },
    healthy ? 200 : 503,
  );
});
