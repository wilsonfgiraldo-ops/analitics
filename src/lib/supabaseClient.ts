import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

/**
 * Cliente Supabase único para toda la SPA.
 *
 * - Usa la anon key: toda operación queda sujeta a las políticas RLS de la base
 *   de datos (doc 03 §10). El frontend NUNCA usa service_role.
 * - Persiste la sesión y refresca el token automáticamente (rotación de refresh
 *   token gestionada por Supabase Auth — doc 09 §2).
 */
export const supabase = createClient(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  },
);
