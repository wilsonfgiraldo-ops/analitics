import { Navigate, Outlet } from "react-router";
import { useAuth } from "../../features/auth/useAuth";

/** Exige sesión activa; si no la hay, redirige a /signin. */
export function RequireAuth() {
  const { session, cargando } = useAuth();
  if (cargando) return null; // evita parpadeo mientras se resuelve la sesión
  if (!session) return <Navigate to="/signin" replace />;
  return <Outlet />;
}
