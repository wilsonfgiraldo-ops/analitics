import { defineConfig } from "vitest/config";

// Configuración de pruebas unitarias/integración del frontend y utilidades compartidas.
// Las pruebas de RLS y e2e viven fuera de vitest (ver tests/rls y tests/e2e).
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.ts", "src/**/*.{test,spec}.tsx"],
    exclude: ["node_modules", "dist", "supabase", "tests/e2e"],
    globals: false,
  },
});
