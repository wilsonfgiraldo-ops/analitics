import { useContext } from "react";
import { AuthContext } from "./auth-context";

/** Accede a la sesión y los claims. Debe usarse dentro de <AuthProvider>. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  }
  return ctx;
}
