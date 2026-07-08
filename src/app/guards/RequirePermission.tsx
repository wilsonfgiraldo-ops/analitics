import type { ReactNode } from "react";
import { useAuth } from "../../features/auth/useAuth";

/**
 * Renderiza `children` solo si el usuario tiene el permiso. Es UX (oculta lo que
 * no puede usar); la autoridad real es RLS en la base de datos.
 */
export function RequirePermission({
  permiso,
  children,
  fallback = null,
}: {
  permiso: string;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { tienePermiso } = useAuth();
  return tienePermiso(permiso) ? <>{children}</> : <>{fallback}</>;
}
