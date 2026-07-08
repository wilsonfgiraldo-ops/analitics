// Edge Function `enviar-email` — envío de correos con plantillas fijas (no HTML
// arbitrario del cliente). Protegida: exige un JWT válido de Supabase.
//   POST .../enviar-email        body { tipo, datos }   (tipo: 'invitacion')
//   GET  .../enviar-email/test   envía un correo de prueba (diagnóstico)
import { createClient } from "jsr:@supabase/supabase-js@2";
import { preflight, json } from "../_shared/cors.ts";
import { enviarEmail, plantillaInvitacion } from "../_shared/email.ts";

// Verifica el JWT del llamador; retorna el usuario o null.
async function usuarioDe(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const supabase = createClient(
    (Deno.env.get("SUPABASE_URL") ?? "").trim(),
    (Deno.env.get("SUPABASE_ANON_KEY") ?? "").trim(),
    { global: { headers: { Authorization: auth } } },
  );
  const { data } = await supabase.auth.getUser();
  return data.user;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  const usuario = await usuarioDe(req);
  if (!usuario) return json(req, { ok: false, error: "No autenticado" }, 401);

  const url = new URL(req.url);
  const ruta = url.pathname.split("/").filter(Boolean).pop();

  // Diagnóstico: envía un correo de prueba al propio usuario.
  if (req.method === "GET" && ruta === "test") {
    const res = await enviarEmail(
      usuario.email ?? "",
      "Prueba SOLTEC Analytics",
      "<p>Configuración de correo correcta ✅</p>",
    );
    return res.ok
      ? json(req, { ok: true, id: res.value })
      : json(req, { ok: false, error: res.error }, 500);
  }

  if (req.method !== "POST") {
    return json(req, { ok: false, error: "Método no permitido" }, 405);
  }

  let body: { tipo?: string; datos?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return json(req, { ok: false, error: "JSON inválido" }, 400);
  }

  if (body.tipo === "invitacion") {
    const email = String(body.datos?.email ?? "");
    const orgNombre = String(body.datos?.orgNombre ?? "");
    const link = String(body.datos?.link ?? "");
    if (!email || !link) {
      return json(req, { ok: false, error: "Faltan datos de la invitación" }, 400);
    }
    const { subject, html } = plantillaInvitacion(orgNombre, link);
    const res = await enviarEmail(email, subject, html);
    return res.ok
      ? json(req, { ok: true, id: res.value })
      : json(req, { ok: false, error: res.error }, 500);
  }

  return json(req, { ok: false, error: "Tipo de correo no soportado" }, 400);
});
