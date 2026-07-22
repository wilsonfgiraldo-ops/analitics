// Edge Function `pbi-admin` — administración de Power BI.
//   POST .../pbi-admin/probar-conexion  → valida credenciales y lista workspaces
//   POST .../pbi-admin/sincronizar      → importa workspaces y reportes al catálogo
// Única pieza con acceso al client secret (vía Vault + service_role).
import { preflight, json } from "../_shared/cors.ts";
import { admin, leerConfig, tokenAAD, pbiGet, usuarioDe } from "../_shared/pbi.ts";

interface Workspace { id: string; name: string }
interface Reporte {
  id: string; name: string; embedUrl: string; datasetId?: string; reportType?: string;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  const sesion = await usuarioDe(req);
  if (!sesion) return json(req, { ok: false, error: "No autenticado" }, 401);

  const orgId = String(sesion.claims.org_id ?? "");
  const permisos = (sesion.claims.permisos ?? []) as string[];
  if (!orgId) return json(req, { ok: false, error: "Sin organización activa" }, 403);
  if (!permisos.includes("pbi.administrar")) {
    return json(req, { ok: false, error: "No autorizado" }, 403);
  }

  const ruta = new URL(req.url).pathname.split("/").filter(Boolean).pop();
  const sb = admin();

  const cfg = await leerConfig(sb, orgId);
  if (!cfg.ok) return json(req, { ok: false, error: cfg.error }, 400);

  const token = await tokenAAD(orgId, cfg.value);
  if (!token.ok) return json(req, { ok: false, error: token.error }, 400);

  // --- Probar conexión ------------------------------------------------------
  if (ruta === "probar-conexion") {
    const ws = await pbiGet<{ value: Workspace[] }>(token.value, "/groups");
    if (!ws.ok) return json(req, { ok: false, error: ws.error }, 400);
    return json(req, {
      ok: true,
      workspaces: ws.value.value.map((w) => ({ id: w.id, nombre: w.name })),
    });
  }

  // --- Sincronizar catálogo -------------------------------------------------
  if (ruta === "sincronizar") {
    const ws = await pbiGet<{ value: Workspace[] }>(token.value, "/groups");
    if (!ws.ok) {
      await sb.from("pbi_configuraciones").update({ ultimo_error: ws.error }).eq("org_id", orgId);
      return json(req, { ok: false, error: ws.error }, 400);
    }

    let nWs = 0;
    let nRep = 0;
    for (const w of ws.value.value) {
      const { data: fila, error } = await sb
        .from("pbi_workspaces")
        .upsert(
          { org_id: orgId, workspace_id: w.id, nombre: w.name, sincronizado_en: new Date().toISOString() },
          { onConflict: "org_id,workspace_id" },
        )
        .select("id")
        .single();
      if (error || !fila) continue;
      nWs++;

      const reps = await pbiGet<{ value: Reporte[] }>(token.value, `/groups/${w.id}/reports`);
      if (!reps.ok) continue;
      for (const r of reps.value.value) {
        const { error: e2 } = await sb.from("pbi_reportes").upsert(
          {
            org_id: orgId,
            workspace_fk: fila.id,
            report_id: r.id,
            dataset_id: r.datasetId ?? null,
            nombre: r.name,
            embed_url: r.embedUrl,
            tipo: "report",
            activo: true,
          },
          { onConflict: "org_id,report_id" },
        );
        if (!e2) nRep++;
      }
    }

    await sb
      .from("pbi_configuraciones")
      .update({ ultima_sync: new Date().toISOString(), ultimo_error: null })
      .eq("org_id", orgId);

    return json(req, { ok: true, workspaces: nWs, reportes: nRep });
  }

  return json(req, { ok: false, error: "Ruta inválida" }, 400);
});
