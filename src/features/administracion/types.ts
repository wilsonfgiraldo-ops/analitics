export interface Miembro {
  membresia_id: string;
  usuario_id: string;
  nombre: string | null;
  email: string;
  rol: string;
  estado: "invitada" | "activa" | "suspendida";
  ultimo_acceso: string | null;
}

export interface Invitacion {
  id: string;
  email: string;
  estado: "pendiente" | "aceptada" | "expirada" | "revocada";
  expira_en: string;
  creado_en: string;
}

export interface InvitacionCreada {
  id: string;
  email: string;
  token: string;
  expira_en: string;
}

export interface EventoAuditoria {
  id: number;
  usuario_id: string | null;
  accion: string;
  tabla: string;
  registro_id: string | null;
  antes: unknown;
  despues: unknown;
  ip: string | null;
  creado_en: string;
}

export interface Empresa {
  id: string;
  nombre: string;
  nit: string | null;
  activa: boolean;
  creado_en: string;
}

/** Roles de sistema asignables desde la UI de administración. */
export const ROLES_ASIGNABLES = [
  "administrador",
  "editor",
  "analista",
  "lector",
] as const;
