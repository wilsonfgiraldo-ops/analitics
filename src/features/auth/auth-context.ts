import { createContext } from "react";
import type { Session, User } from "@supabase/supabase-js";
import type { AuthClaims } from "../../lib/jwt";

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  claims: AuthClaims | null;
  orgId: string | null;
  rol: string | null;
  permisos: string[];
  /** Administrador de la plataforma (SOLTEC), por encima de los tenants. */
  esSuperAdmin: boolean;
  cargando: boolean;
  /** ¿el usuario tiene el permiso en la organización activa? (solo UI; RLS es la autoridad). */
  tienePermiso: (permiso: string) => boolean;
  /** Reemite el JWT (tras cambiar de organización o de rol). */
  refrescar: () => Promise<void>;
  cerrar: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
