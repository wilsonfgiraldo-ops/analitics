-- ============================================================================
-- Migración 0002 — Identidad: helpers RLS + políticas (Sprint 1)
-- Frontera de seguridad multi-tenant. Ver docs/03-modelo-de-datos.md §10 y
-- docs/09-seguridad.md §1.
--
-- Buenas prácticas aplicadas (Supabase Postgres best practices):
--  - Los helpers se envuelven en (select ...) dentro de las políticas para que
--    el planner los evalúe UNA vez por statement (initplan), no por fila.
--  - Helpers en esquema privado, con search_path = '', EXECUTE mínimo.
--  - Índices en las columnas usadas por las políticas (creados en 0001).
-- ============================================================================

-- --- Helpers de contexto (leen los claims del JWT) -------------------------
-- org_id de la organización activa del usuario (inyectado por el hook, mig. 0004).
create or replace function private.org_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() ->> 'org_id', '')::uuid;
$$;

-- clave del rol del usuario en la organización activa.
create or replace function private.rol()
returns text
language sql
stable
set search_path = ''
as $$
  select auth.jwt() ->> 'rol';
$$;

-- ¿el usuario tiene el permiso p en la organización activa?
create or replace function private.has_permission(p text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'permisos' ? p, false);
$$;

-- authenticated puede resolver nombres en `private` y ejecutar SOLO estos helpers.
grant usage on schema private to authenticated;
grant execute on function private.org_id()            to authenticated;
grant execute on function private.rol()               to authenticated;
grant execute on function private.has_permission(text) to authenticated;

-- ============================================================================
-- RLS — se habilita en las 6 tablas y se definen políticas explícitas.
-- anon no recibe ninguna política => denegado por defecto.
-- ============================================================================

-- --- organizaciones ---------------------------------------------------------
alter table public.organizaciones enable row level security;

create policy org_select on public.organizaciones
  for select to authenticated
  using (id = (select private.org_id()));

create policy org_update on public.organizaciones
  for update to authenticated
  using (id = (select private.org_id()) and (select private.has_permission('organizacion.editar')))
  with check (id = (select private.org_id()));

-- --- perfiles ---------------------------------------------------------------
alter table public.perfiles enable row level security;

create policy perfil_select_propio on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy perfil_update_propio on public.perfiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- --- roles ------------------------------------------------------------------
alter table public.roles enable row level security;

create policy roles_select on public.roles
  for select to authenticated
  using (es_sistema or org_id = (select private.org_id()));

-- --- permisos (catálogo de solo lectura) -----------------------------------
alter table public.permisos enable row level security;

create policy permisos_select on public.permisos
  for select to authenticated
  using (true);

-- --- rol_permisos -----------------------------------------------------------
alter table public.rol_permisos enable row level security;

create policy rol_permisos_select on public.rol_permisos
  for select to authenticated
  using (
    exists (
      select 1 from public.roles r
      where r.id = rol_permisos.rol_id
        and (r.es_sistema or r.org_id = (select private.org_id()))
    )
  );

-- --- membresias -------------------------------------------------------------
alter table public.membresias enable row level security;

-- Miembros de la organización activa (para listados del propio tenant).
create policy membresias_select on public.membresias
  for select to authenticated
  using (org_id = (select private.org_id()));

-- NOTA: la escritura de organizaciones/roles/membresias NO tiene política para
-- authenticated en el Sprint 1: se realiza vía RPCs security-definer (mig. 0003)
-- y, en el Sprint 2, vía el módulo de administración con permisos específicos.
