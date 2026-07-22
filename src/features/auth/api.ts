import { supabase } from "../../lib/supabaseClient";
import { env } from "../../lib/env";
import { ok, err, type Result } from "../../lib/result";
import type { NuevaOrganizacion, OrgResumen, ProveedorOAuth } from "./types";

/**
 * Proveedores OAuth que deben mostrarse en la UI. Se controlan por configuración
 * (VITE_OAUTH_PROVIDERS) para no ofrecer botones que Supabase rechazaría con
 * "Unsupported provider: provider is not enabled".
 */
export function proveedoresOAuth(): ProveedorOAuth[] {
  return env.VITE_OAUTH_PROVIDERS.split(",")
    .map((p) => p.trim().toLowerCase())
    .filter((p): p is ProveedorOAuth => p === "google" || p === "azure");
}

// Capa de acceso a Supabase Auth + RPCs de identidad. Todas las funciones
// retornan Result (convención Soltec): no lanzan por errores esperados.

export async function iniciarConPassword(
  email: string,
  password: string,
): Promise<Result<void>> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? err(error.message) : ok(undefined);
}

export async function iniciarConMagicLink(email: string): Promise<Result<void>> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin },
  });
  return error ? err(error.message) : ok(undefined);
}

export async function iniciarConOAuth(
  proveedor: ProveedorOAuth,
): Promise<Result<void>> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: proveedor,
    options: { redirectTo: window.location.origin },
  });
  return error ? err(error.message) : ok(undefined);
}

/**
 * Registra un usuario. `sesion` indica si quedó autenticado de inmediato
 * (confirmación de correo desactivada) o si debe verificar su correo primero.
 */
export async function registrar(
  email: string,
  password: string,
  nombreCompleto: string,
): Promise<Result<{ sesion: boolean }>> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: nombreCompleto },
      emailRedirectTo: window.location.origin,
    },
  });
  return error ? err(error.message) : ok({ sesion: data.session !== null });
}

export async function cerrarSesion(): Promise<Result<void>> {
  const { error } = await supabase.auth.signOut();
  return error ? err(error.message) : ok(undefined);
}

export async function crearOrganizacion(
  input: NuevaOrganizacion,
): Promise<Result<string>> {
  const { data, error } = await supabase.rpc("crear_organizacion_y_propietario", {
    p_nombre: input.nombre,
    p_slug: input.slug,
    p_pais: input.pais ?? "CO",
    p_moneda: input.moneda ?? "USD",
    p_zona_horaria: input.zonaHoraria ?? "America/Bogota",
  });
  return error ? err(error.message) : ok(data as string);
}

export async function misOrganizaciones(): Promise<Result<OrgResumen[]>> {
  const { data, error } = await supabase.rpc("mis_organizaciones");
  return error ? err(error.message) : ok((data ?? []) as OrgResumen[]);
}

export async function fijarOrgActiva(orgId: string): Promise<Result<void>> {
  const { error } = await supabase.rpc("set_org_activa", { p_org: orgId });
  if (error) return err(error.message);
  // Reemite el JWT con los claims (org_id/rol/permisos) de la nueva organización.
  const { error: refreshError } = await supabase.auth.refreshSession();
  return refreshError ? err(refreshError.message) : ok(undefined);
}

export async function aceptarInvitacion(token: string): Promise<Result<void>> {
  const { error } = await supabase.rpc("aceptar_invitacion", { p_token: token });
  if (error) return err(error.message);
  await supabase.auth.refreshSession(); // reemite JWT con la nueva membresía/org
  return ok(undefined);
}
