import { z } from "zod";

/**
 * Validación de las variables de entorno del frontend en tiempo de arranque.
 * Falla rápido y con un mensaje claro si falta configuración, en lugar de
 * producir errores opacos más adelante (p. ej. "fetch to undefined").
 *
 * Solo variables con prefijo VITE_ llegan al bundle del navegador. NUNCA se
 * exponen aquí secretos de servidor (service_role, secretos de pasarelas, etc.).
 */
const esquema = z.object({
  VITE_SUPABASE_URL: z.string().url("VITE_SUPABASE_URL debe ser una URL válida"),
  VITE_SUPABASE_ANON_KEY: z
    .string()
    .min(1, "VITE_SUPABASE_ANON_KEY es obligatoria"),
  VITE_APP_ENV: z
    .enum(["local", "staging", "production"])
    .default("local"),
});

function cargarEnv() {
  const parsed = esquema.safeParse(import.meta.env);
  if (!parsed.success) {
    const detalle = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Configuración de entorno inválida. Revisa tu archivo .env:\n${detalle}`,
    );
  }
  return parsed.data;
}

export const env = cargarEnv();
