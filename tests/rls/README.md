# Suite de pruebas RLS (aislamiento multi-tenant)

**Inversión con mejor retorno del proyecto.** Se escribe en el **Sprint 1**, junto con las primeras tablas de identidad, y desde entonces corre en CI en cada PR.

## Qué verifica

Con **dos tenants sembrados** (A y B) y la matriz completa de roles (Propietario, Administrador, Editor, Analista, Lector):

1. Un usuario del tenant A **nunca** lee, escribe ni borra filas del tenant B — en ninguna tabla de negocio.
2. Cada permiso de la matriz `rol × acción × tabla` se respeta (p. ej. un Lector no puede `insert` en `dashboards`).
3. **Ninguna tabla del esquema `public` existe sin RLS habilitada** (test estructural que consulta `pg_tables` / `pg_policies`).
4. Los esquemas `datos` y `auditoria` no son accesibles por PostgREST (solo vía funciones seguras).

## Cómo se ejecuta

`supabase test db` (pgTAP). Los archivos `*.sql` de esta carpeta se registran en la
configuración de pruebas de Supabase. En CI se activa el paso comentado en
`.github/workflows/ci.yml` (job `database`).

> Regla: cada migración que cree una tabla de negocio debe venir acompañada de
> su política RLS y su caso en esta suite. Un PR que añade una tabla sin RLS
> debe fallar el build.
