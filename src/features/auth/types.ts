// Tipos del dominio de autenticación e identidad (Sprint 1).

/** Organización a la que pertenece el usuario (resultado de mis_organizaciones). */
export interface OrgResumen {
  org_id: string;
  nombre: string;
  slug: string;
  rol: string;
  estado: string;
}

/** Proveedores OAuth soportados (Supabase Auth). */
export type ProveedorOAuth = "google" | "azure";

/** Datos para registrar una organización nueva. */
export interface NuevaOrganizacion {
  nombre: string;
  slug: string;
  pais?: string;
  moneda?: string;
  zonaHoraria?: string;
}
