import { Navigate, Outlet } from "react-router";
import { useAuth } from "../../features/auth/useAuth";

/**
 * Exige una organización activa (claim org_id). Un usuario recién registrado sin
 * organización se redirige al onboarding para crear la suya.
 */
export function RequireOrg() {
  const { orgId } = useAuth();
  if (!orgId) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}
