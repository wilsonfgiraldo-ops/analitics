import { supabase } from "../../lib/supabaseClient";
import { ok, err, type Result } from "../../lib/result";
import type {
  Empresa,
  EventoAuditoria,
  Invitacion,
  InvitacionCreada,
  Miembro,
} from "./types";

// --- Miembros ---------------------------------------------------------------
export async function listarMiembros(): Promise<Result<Miembro[]>> {
  const { data, error } = await supabase.rpc("listar_miembros");
  return error ? err(error.message) : ok((data ?? []) as Miembro[]);
}

export async function cambiarRol(
  membresiaId: string,
  rolClave: string,
): Promise<Result<void>> {
  const { error } = await supabase.rpc("cambiar_rol_membresia", {
    p_membresia_id: membresiaId,
    p_rol_clave: rolClave,
  });
  return error ? err(error.message) : ok(undefined);
}

export async function suspenderMembresia(
  membresiaId: string,
  suspender: boolean,
): Promise<Result<void>> {
  const { error } = await supabase.rpc("suspender_membresia", {
    p_membresia_id: membresiaId,
    p_suspender: suspender,
  });
  return error ? err(error.message) : ok(undefined);
}

// --- Invitaciones -----------------------------------------------------------
export async function listarInvitaciones(): Promise<Result<Invitacion[]>> {
  const { data, error } = await supabase
    .from("invitaciones")
    .select("id, email, estado, expira_en, creado_en")
    .eq("estado", "pendiente")
    .order("creado_en", { ascending: false });
  return error ? err(error.message) : ok((data ?? []) as Invitacion[]);
}

export async function invitarUsuario(
  email: string,
  rolClave: string,
): Promise<Result<InvitacionCreada>> {
  const { data, error } = await supabase.rpc("invitar_usuario", {
    p_email: email,
    p_rol_clave: rolClave,
  });
  if (error) return err(error.message);
  const fila = Array.isArray(data) ? data[0] : data;
  return ok(fila as InvitacionCreada);
}

export async function revocarInvitacion(id: string): Promise<Result<void>> {
  const { error } = await supabase.rpc("revocar_invitacion", { p_id: id });
  return error ? err(error.message) : ok(undefined);
}

/** Construye el enlace de aceptación y, si hay correo configurado, lo envía. */
export async function enviarCorreoInvitacion(
  email: string,
  orgNombre: string,
  token: string,
): Promise<Result<void>> {
  const link = `${window.location.origin}/aceptar-invitacion?token=${token}`;
  const { data: sesion } = await supabase.auth.getSession();
  const { error } = await supabase.functions.invoke("enviar-email", {
    body: { tipo: "invitacion", datos: { email, orgNombre, link } },
    headers: sesion.session
      ? { Authorization: `Bearer ${sesion.session.access_token}` }
      : undefined,
  });
  return error ? err(error.message) : ok(undefined);
}

// --- Auditoría --------------------------------------------------------------
export async function consultarAuditoria(filtros?: {
  accion?: string;
  tabla?: string;
}): Promise<Result<EventoAuditoria[]>> {
  const { data, error } = await supabase.rpc("consultar_auditoria", {
    p_accion: filtros?.accion ?? null,
    p_tabla: filtros?.tabla ?? null,
  });
  return error ? err(error.message) : ok((data ?? []) as EventoAuditoria[]);
}

// --- Empresas (CRUD directo con RLS) ---------------------------------------
export async function listarEmpresas(): Promise<Result<Empresa[]>> {
  const { data, error } = await supabase
    .from("empresas")
    .select("id, nombre, nit, activa, creado_en")
    .order("nombre");
  return error ? err(error.message) : ok((data ?? []) as Empresa[]);
}

export async function crearEmpresa(
  nombre: string,
  nit: string | null,
  orgId: string,
): Promise<Result<void>> {
  const { error } = await supabase
    .from("empresas")
    .insert({ nombre, nit, org_id: orgId });
  return error ? err(error.message) : ok(undefined);
}
