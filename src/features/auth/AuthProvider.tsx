import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabaseClient";
import { decodeJwtPayload } from "../../lib/jwt";
import { AuthContext, type AuthContextValue } from "./auth-context";

/**
 * Provee la sesión de Supabase y los claims (org_id/rol/permisos) a toda la app.
 * Se suscribe a los cambios de auth para mantener el estado sincronizado.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!activo) return;
      setSession(data.session);
      setCargando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => {
      setSession(s);
    });
    return () => {
      activo = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const claims = decodeJwtPayload(session?.access_token);
    const permisos = claims?.permisos ?? [];
    return {
      session,
      user: session?.user ?? null,
      claims,
      orgId: claims?.org_id ?? null,
      rol: claims?.rol ?? null,
      permisos,
      esSuperAdmin: claims?.es_super_admin === true,
      cargando,
      tienePermiso: (permiso: string) => permisos.includes(permiso),
      refrescar: async () => {
        await supabase.auth.refreshSession();
      },
      cerrar: async () => {
        await supabase.auth.signOut();
      },
    };
  }, [session, cargando]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
