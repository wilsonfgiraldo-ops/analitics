// Edge Function `pbi-token-service` — genera embed tokens de Power BI.
//   POST .../pbi-token-service  { reporte_id }  → { embed_token, embed_url, expira_en }
// Deny by default: sin permiso explícito (o pbi.administrar) no se emite token.
// Si el permiso define roles RLS, el token se emite con identidad efectiva.
import { preflight, json } from "../_shared/cors.ts";
import { admin, leerConfig, tokenAAD, pbiPost, usuarioDe } from "../_shared/pbi.ts";

interface RespuestaToken { token: string; expiration: string }

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { ok: false, error: "Método no permitido" }, 405);

  const sesion = await usuarioDe(req);
  if (!sesion) return json(req, { ok: false, error: "No autenticado" }, 401);

  const orgId = String(sesion.claims.org_id ?? "");
  const rol = String(sesion.claims.rol ?? "");
  const permisos = (sesion.claims.permisos ?? []) as string[];
  if (!orgId) return json(req, { ok: false, error: "Sin organización activa" }, 403);

  let body: { reporte_id?: string };
  try {
    body = await req.json();
  } catch {
    return json(req, { ok: false, error: "JSON inválido" }, 400);
  }
  if (!body.reporte_id) return json(req, { ok: false, error: "Falta reporte_id" }, 400);

  const sb = admin();

  // Reporte + workspace, siempre acotado a la organización del token.
  const { data: rep } = await sb
    .from("pbi_reportes")
    .select("id, report_id, dataset_id, embed_url, publicado, activo, pbi_workspaces(workspace_id)")
    .eq("id", body.reporte_id)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!rep) return json(req, { ok: false, error: "Reporte inexistente" }, 404);

  const esAdmin = permisos.includes("pbi.administrar");

  // Autorización: administrador, o permiso explícito por usuario/rol.
  let rlsRoles: string[] = [];
  let usernameTpl: string | null = null;
  if (!esAdmin) {
    if (!rep.publicado || !rep.activo) {
      return json(req, { ok: false, error: "El reporte no está publicado" }, 403);
    }
    const { data: permisosRep } = await sb
      .from("pbi_permisos")
      .select("tipo, usuario_id, rls_roles, rls_username_tpl, roles(clave)")
      .eq("reporte_fk", rep.id)
      .eq("org_id", orgId);

    const coincide = (permisosRep ?? []).find((p) =>
      (p.tipo === "usuario" && p.usuario_id === sesion.user.id) ||
      (p.tipo === "rol" && (p.roles as { clave?: string } | null)?.clave === rol)
    );
    if (!coincide) return json(req, { ok: false, error: "No autorizado" }, 403);
    rlsRoles = (coincide.rls_roles ?? []) as string[];
    usernameTpl = (coincide.rls_username_tpl ?? null) as string | null;
  }

  const cfg = await leerConfig(sb, orgId);
  if (!cfg.ok) return json(req, { ok: false, error: cfg.error }, 400);
  const token = await tokenAAD(orgId, cfg.value);
  if (!token.ok) return json(req, { ok: false, error: token.error }, 400);

  const workspaceId = (rep.pbi_workspaces as { workspace_id?: string } | null)?.workspace_id;
  if (!workspaceId) return json(req, { ok: false, error: "Workspace no sincronizado" }, 400);

  // Identidad efectiva para la seguridad por fila del dataset de Power BI.
  const cuerpo: Record<string, unknown> = { accessLevel: "View" };
  if (rlsRoles.length > 0 && rep.dataset_id) {
    const username = (usernameTpl ?? "{{email}}")
      .replace("{{email}}", sesion.user.email ?? "")
      .replace("{{user_id}}", sesion.user.id);
    cuerpo.identities = [{ username, roles: rlsRoles, datasets: [rep.dataset_id] }];
  }

  const gen = await pbiPost<RespuestaToken>(
    token.value,
    `/groups/${workspaceId}/reports/${rep.report_id}/GenerateToken`,
    cuerpo,
  );
  if (!gen.ok) return json(req, { ok: false, error: gen.error }, 400);

  // Bitácora de emisión (auditoría de accesos).
  await sb.from("pbi_tokens_log").insert({
    org_id: orgId,
    reporte_fk: rep.id,
    usuario_id: sesion.user.id,
    expira_en: gen.value.expiration,
  });

  return json(req, {
    ok: true,
    embed_token: gen.value.token,
    embed_url: rep.embed_url,
    report_id: rep.report_id,
    expira_en: gen.value.expiration,
  });
});
