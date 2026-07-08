// Servicio de email vía Resend. Convención Soltec: NUNCA lanza; retorna
// { ok: true, id } | { ok: false, error }, y el llamador registra el resultado.
import { err, ok, type Result } from "./result.ts";

const API = "https://api.resend.com/emails";

export async function enviarEmail(
  to: string,
  subject: string,
  html: string,
): Promise<Result<string>> {
  const apiKey = (Deno.env.get("RESEND_API_KEY") ?? "").trim();
  const from = (Deno.env.get("RESEND_FROM") ?? "").trim();
  if (!apiKey || !from) {
    return err("RESEND_API_KEY o RESEND_FROM ausentes");
  }
  try {
    const resp = await fetch(API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html }),
    });
    if (!resp.ok) {
      const detalle = await resp.text();
      return err(`Resend ${resp.status}: ${detalle}`);
    }
    const data = await resp.json();
    return ok((data?.id as string) ?? "");
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
}

// --- Plantillas (HTML server-side; nunca HTML arbitrario del cliente) -------

function escapar(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );
}

export function plantillaInvitacion(
  orgNombre: string,
  link: string,
): { subject: string; html: string } {
  const org = escapar(orgNombre);
  const url = escapar(link);
  return {
    subject: `Te invitaron a ${org} en SOLTEC Analytics`,
    html: `
      <div style="font-family:Outfit,Arial,sans-serif;max-width:480px;margin:auto;color:#1d2939">
        <h2 style="color:#465fff">SOLTEC Analytics</h2>
        <p>Te invitaron a unirte a <strong>${org}</strong>.</p>
        <p>
          <a href="${url}" style="display:inline-block;background:#465fff;color:#fff;
             padding:12px 20px;border-radius:8px;text-decoration:none">Aceptar invitación</a>
        </p>
        <p style="color:#667085;font-size:13px">Si el botón no funciona, copia este enlace:<br>${url}</p>
        <p style="color:#98a2b3;font-size:12px">Esta invitación expira en 7 días.</p>
      </div>`,
  };
}
