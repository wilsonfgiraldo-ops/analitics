/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL del proyecto Supabase (https://xxxx.supabase.co). */
  readonly VITE_SUPABASE_URL: string;
  /** Clave pública anónima (anon key) de Supabase. Segura para el navegador. */
  readonly VITE_SUPABASE_ANON_KEY: string;
  /** Entorno lógico de la app: 'local' | 'staging' | 'production'. */
  readonly VITE_APP_ENV?: "local" | "staging" | "production";
  /** Proveedores OAuth habilitados, separados por coma (ej. "google,azure"). */
  readonly VITE_OAUTH_PROVIDERS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
