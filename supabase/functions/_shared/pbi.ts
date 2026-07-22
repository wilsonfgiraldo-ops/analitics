// Utilidades compartidas para Power BI: token de Azure AD (client_credentials)
// con caché en memoria y llamadas a la REST API. Convención Soltec: no lanza,
// devuelve Result.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { err, ok, type Result } from "./result.ts";

const PBI_SCOPE = "https://analysis.windows.net/powerbi/api/.default";
export const PBI_API = "https://api.powerbi.com/v1.0/myorg";

export interface ConfigPBI {
  tenant_id_ad: string;
  client_id: string;
  secreto: string;
}

// Caché de tokens AAD por organización (55 min; el token dura 60).
const cache = new Map<string, { token: string; expira: number }>();

export function admin(): SupabaseClient {
  return createClient(
    (Deno.env.get("SUPABASE_URL") ?? "").trim(),
    (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim(),
  );
}

/** Lee la configuración de Azure AD de la organización (secreto descifrado de Vault). */
export async function leerConfig(sb: SupabaseClient, orgId: string): Promise<Result<ConfigPBI>> {
  const { data, error } = await sb.rpc("leer_config_pbi", { p_org: orgId });
  if (error) return err(error.message);
  const fila = Array.isArray(data) ? data[0] : data;
  if (!fila?.tenant_id_ad || !fila?.client_id) {
    return err("Power BI no está configurado para esta organización");
  }
  if (!fila?.secreto) {
    return err("Falta el client secret de Azure AD (vuelve a guardarlo en la configuración)");
  }
  return ok(fila as ConfigPBI);
}

/** Obtiene (o reutiliza) un token de Azure AD para el service principal. */
export async function tokenAAD(orgId: string, cfg: ConfigPBI): Promise<Result<string>> {
  const guardado = cache.get(orgId);
  if (guardado && guardado.expira > Date.now()) return ok(guardado.token);

  const url = `https://login.microsoftonline.com/${cfg.tenant_id_ad}/oauth2/v2.0/token`;
  const cuerpo = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: cfg.client_id,
    client_secret: cfg.secreto,
    scope: PBI_SCOPE,
  });
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: cuerpo,
    });
    const json = await resp.json();
    if (!resp.ok) {
      // Mensajes accionables: el 80% del soporte será configuración de Azure.
      const desc = String(json?.error_description ?? json?.error ?? resp.status);
      if (desc.includes("AADSTS7000215")) return err("El client secret es incorrecto o expiró. Genera uno nuevo en Azure Portal → App registrations → Certificates & secrets.");
      if (desc.includes("AADSTS700016")) return err("El Client ID no existe en ese Tenant. Verifica ambos valores en Azure Portal.");
      if (desc.includes("AADSTS90002")) return err("El Tenant ID no existe. Cópialo de Azure Portal → Microsoft Entra ID → Overview.");
      return err(`Azure AD rechazó las credenciales: ${desc}`);
    }
    const token = json.access_token as string;
    cache.set(orgId, { token, expira: Date.now() + 55 * 60 * 1000 });
    return ok(token);
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
}

/** GET a la REST API de Power BI. */
export async function pbiGet<T>(token: string, ruta: string): Promise<Result<T>> {
  try {
    const resp = await fetch(`${PBI_API}${ruta}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) {
      const detalle = await resp.text();
      if (resp.status === 401 || resp.status === 403) {
        return err(
          "Power BI denegó el acceso. Revisa que el service principal esté habilitado en el portal de administración de Power BI y que sea miembro del workspace.",
        );
      }
      return err(`Power BI ${resp.status}: ${detalle.slice(0, 300)}`);
    }
    return ok((await resp.json()) as T);
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
}

/** POST a la REST API de Power BI. */
export async function pbiPost<T>(token: string, ruta: string, cuerpo: unknown): Promise<Result<T>> {
  try {
    const resp = await fetch(`${PBI_API}${ruta}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    if (!resp.ok) {
      const detalle = await resp.text();
      return err(`Power BI ${resp.status}: ${detalle.slice(0, 300)}`);
    }
    return ok((await resp.json()) as T);
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
}

/** Verifica el JWT del llamador y devuelve su usuario + claims. */
export async function usuarioDe(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const c = createClient(
    (Deno.env.get("SUPABASE_URL") ?? "").trim(),
    (Deno.env.get("SUPABASE_ANON_KEY") ?? "").trim(),
    { global: { headers: { Authorization: auth } } },
  );
  const { data } = await c.auth.getUser();
  if (!data.user) return null;
  // Claims (org_id, rol, permisos) del token, inyectados por el hook.
  let claims: Record<string, unknown> = {};
  try {
    claims = JSON.parse(atob(auth.slice(7).split(".")[1]));
  } catch { /* token opaco: sin claims */ }
  return { user: data.user, claims };
}
