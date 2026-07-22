import { supabase } from "../../lib/supabaseClient";
import { ok, err, type Result } from "../../lib/result";
import type { ConfigPBI, PermisoPBI, ReportePBI, TokenEmbed } from "./types";

async function authHeader(): Promise<Record<string, string> | undefined> {
  const { data } = await supabase.auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : undefined;
}

// --- Configuración ----------------------------------------------------------
export async function obtenerConfig(): Promise<Result<ConfigPBI | null>> {
  const { data, error } = await supabase
    .from("pbi_configuraciones")
    .select("id, tenant_id_ad, client_id, secreto_ref, activa, ultima_sync, ultimo_error")
    .maybeSingle();
  return error ? err(error.message) : ok((data ?? null) as ConfigPBI | null);
}

/** El secreto se envía una sola vez; se cifra en Vault y nunca se devuelve. */
export async function guardarConfig(
  tenantId: string,
  clientId: string,
  secreto: string | null,
): Promise<Result<void>> {
  const { error } = await supabase.rpc("guardar_config_pbi", {
    p_tenant_id: tenantId,
    p_client_id: clientId,
    p_secret: secreto,
  });
  return error ? err(error.message) : ok(undefined);
}

export async function probarConexion(): Promise<Result<{ id: string; nombre: string }[]>> {
  const { data, error } = await supabase.functions.invoke("pbi-admin/probar-conexion", {
    body: {},
    headers: await authHeader(),
  });
  if (error) return err(error.message);
  if (!data?.ok) return err(data?.error ?? "No se pudo conectar");
  return ok(data.workspaces as { id: string; nombre: string }[]);
}

export async function sincronizar(): Promise<Result<{ workspaces: number; reportes: number }>> {
  const { data, error } = await supabase.functions.invoke("pbi-admin/sincronizar", {
    body: {},
    headers: await authHeader(),
  });
  if (error) return err(error.message);
  if (!data?.ok) return err(data?.error ?? "La sincronización falló");
  return ok({ workspaces: data.workspaces, reportes: data.reportes });
}

// --- Reportes ---------------------------------------------------------------
export async function listarReportes(): Promise<Result<ReportePBI[]>> {
  const { data, error } = await supabase
    .from("pbi_reportes")
    .select("id, workspace_fk, report_id, dataset_id, nombre, embed_url, publicado, activo, pbi_workspaces(nombre)")
    .eq("activo", true)
    .order("nombre");
  return error ? err(error.message) : ok((data ?? []) as unknown as ReportePBI[]);
}

export async function publicarReporte(id: string, publicado: boolean): Promise<Result<void>> {
  const { error } = await supabase.from("pbi_reportes").update({ publicado }).eq("id", id);
  return error ? err(error.message) : ok(undefined);
}

// --- Permisos ---------------------------------------------------------------
export async function listarPermisos(reporteId: string): Promise<Result<PermisoPBI[]>> {
  const { data, error } = await supabase
    .from("pbi_permisos")
    .select("id, reporte_fk, tipo, usuario_id, rol_id, rls_roles, rls_username_tpl")
    .eq("reporte_fk", reporteId);
  return error ? err(error.message) : ok((data ?? []) as PermisoPBI[]);
}

export async function otorgarPermisoRol(
  orgId: string,
  reporteId: string,
  rolId: string,
  rlsRoles: string[],
): Promise<Result<void>> {
  const { error } = await supabase.from("pbi_permisos").insert({
    org_id: orgId,
    reporte_fk: reporteId,
    tipo: "rol",
    rol_id: rolId,
    rls_roles: rlsRoles,
    rls_username_tpl: rlsRoles.length > 0 ? "{{email}}" : null,
  });
  return error ? err(error.message) : ok(undefined);
}

export async function revocarPermiso(id: string): Promise<Result<void>> {
  const { error } = await supabase.from("pbi_permisos").delete().eq("id", id);
  return error ? err(error.message) : ok(undefined);
}

// --- Token de embebido ------------------------------------------------------
export async function obtenerToken(reporteId: string): Promise<Result<TokenEmbed>> {
  const { data, error } = await supabase.functions.invoke("pbi-token-service", {
    body: { reporte_id: reporteId },
    headers: await authHeader(),
  });
  if (error) return err(error.message);
  if (!data?.ok) return err(data?.error ?? "No se pudo generar el token");
  return ok(data as TokenEmbed);
}

/** Roles del sistema, para asignar permisos por rol. */
export async function listarRoles(): Promise<Result<{ id: string; clave: string; nombre: string }[]>> {
  const { data, error } = await supabase
    .from("roles")
    .select("id, clave, nombre")
    .order("nombre");
  return error ? err(error.message) : ok((data ?? []) as { id: string; clave: string; nombre: string }[]);
}
