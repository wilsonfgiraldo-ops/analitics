// CORS para Edge Functions. Convención heredada del stack Soltec: los headers
// se adjuntan a TODAS las respuestas (incluidas las de error), y OPTIONS se
// responde 204 explícitamente, para que el navegador nunca reciba un error CORS
// que oculte el error real.

const ORIGINS = (Deno.env.get("CORS_ORIGIN") ?? "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

export function corsHeaders(origin: string | null): Record<string, string> {
  const limpio = (origin ?? "").trim().replace(/\/$/, "");
  const permitido =
    ORIGINS.length === 0 || (limpio && ORIGINS.includes(limpio));
  return {
    "Access-Control-Allow-Origin": permitido && limpio ? limpio : ORIGINS[0] ?? "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
}

/** Respuesta preflight estándar. */
export function preflight(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("Origin")),
  });
}

/** JSON helper que siempre incluye headers CORS. */
export function json(
  req: Request,
  body: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req.headers.get("Origin")),
      "Content-Type": "application/json",
    },
  });
}
