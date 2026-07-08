# Suite de pruebas RLS (aislamiento multi-tenant)

**Inversión con mejor retorno del proyecto.** Se escribe en el **Sprint 1**, junto con las primeras tablas de identidad, y desde entonces corre en CI en cada PR.

## Qué verifica

Con **dos tenants sembrados** (A y B) y la matriz completa de roles (Propietario, Administrador, Editor, Analista, Lector):

1. Un usuario del tenant A **nunca** lee, escribe ni borra filas del tenant B — en ninguna tabla de negocio.
2. Cada permiso de la matriz `rol × acción × tabla` se respeta (p. ej. un Lector no puede `insert` en `dashboards`).
3. **Ninguna tabla del esquema `public` existe sin RLS habilitada** (test estructural que consulta `pg_tables` / `pg_policies`).
4. Los esquemas `datos` y `auditoria` no son accesibles por PostgREST (solo vía funciones seguras).

## Cómo se ejecuta

`supabase test db` (pgTAP). Los archivos de prueba viven en **`supabase/tests/*.test.sql`**
(donde el CLI de Supabase los descubre). En CI corren en el job `database` de
`.github/workflows/ci.yml`.

Pruebas actuales (Sprint 1):
- `supabase/tests/00_estructura_rls.test.sql` — ninguna tabla `public` sin RLS.
- `supabase/tests/01_aislamiento_tenant.test.sql` — un tenant no ve datos de otro.

> Esta carpeta (`tests/rls/`) documenta la estrategia; los `.sql` ejecutables
> están en `supabase/tests/`.

> Regla: cada migración que cree una tabla de negocio debe venir acompañada de
> su política RLS y su caso en esta suite. Un PR que añade una tabla sin RLS
> debe fallar el build.
