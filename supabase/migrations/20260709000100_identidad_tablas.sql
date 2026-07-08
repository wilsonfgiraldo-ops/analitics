-- ============================================================================
-- Migración 0001 — Identidad y multi-tenant: tablas (Sprint 1)
-- organizaciones · perfiles · roles · permisos · rol_permisos · membresias
-- Ver docs/03-modelo-de-datos.md §2. RLS y helpers van en la migración 0002.
-- ============================================================================

-- Esquema privado para funciones auxiliares (helpers RLS, hooks, triggers).
-- No se expone por PostgREST; solo se conceden EXECUTE puntuales.
create schema if not exists private;
revoke all on schema private from anon, authenticated;

-- Helper: mantiene actualizado_en en cada UPDATE.
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- --- organizaciones (tenant raíz) ------------------------------------------
create table public.organizaciones (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (length(trim(nombre)) > 0),
  slug           text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  pais           char(2) not null default 'CO',
  moneda         char(3) not null default 'USD',
  zona_horaria   text not null default 'America/Bogota',
  estado         text not null default 'activa'
                 check (estado in ('activa','suspendida','cancelada')),
  configuracion  jsonb not null default '{}',
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create trigger trg_org_touch before update on public.organizaciones
  for each row execute function private.touch_updated_at();

-- --- perfiles (espejo de auth.users) ---------------------------------------
create table public.perfiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  nombre_completo text not null default '',
  avatar_url      text,
  idioma          text not null default 'es' check (idioma in ('es','en')),
  -- Organización activa del usuario. La lee el hook de token para inyectar el
  -- claim org_id; al cambiar de organización se actualiza y se refresca sesión.
  org_activa      uuid references public.organizaciones(id) on delete set null,
  ultimo_acceso   timestamptz,
  creado_en       timestamptz not null default now()
);

-- Crea el perfil automáticamente al registrarse un usuario en auth.users.
-- security definer: corre como owner para poder escribir en public.perfiles.
create or replace function private.crear_perfil_al_registrar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre_completo, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',
             new.raw_user_meta_data->>'name', ''),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger trg_crear_perfil
  after insert on auth.users
  for each row execute function private.crear_perfil_al_registrar();

-- --- roles ------------------------------------------------------------------
-- org_id NULL = rol de sistema (compartido por todos los tenants).
create table public.roles (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid references public.organizaciones(id) on delete cascade,
  clave      text not null,
  nombre     text not null,
  es_sistema boolean not null default false,
  creado_en  timestamptz not null default now(),
  unique (org_id, clave)
);
-- Unicidad de la clave para roles de sistema (org_id IS NULL).
create unique index roles_sistema_clave_key
  on public.roles (clave) where org_id is null;

-- --- permisos (catálogo global) --------------------------------------------
create table public.permisos (
  id     integer generated always as identity primary key,
  clave  text not null unique,   -- 'dashboards.crear', 'pbi.administrar', ...
  modulo text not null,
  descripcion text not null default ''
);

-- --- rol_permisos (M:N) -----------------------------------------------------
create table public.rol_permisos (
  rol_id     uuid    not null references public.roles(id) on delete cascade,
  permiso_id integer not null references public.permisos(id) on delete cascade,
  primary key (rol_id, permiso_id)
);
create index rol_permisos_permiso_idx on public.rol_permisos (permiso_id);

-- --- membresias (usuario ↔ organización) -----------------------------------
create table public.membresias (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizaciones(id) on delete cascade,
  usuario_id   uuid not null references public.perfiles(id) on delete cascade,
  rol_id       uuid not null references public.roles(id),
  sucursales   uuid[],                      -- null = todas (sucursales llegan en Sprint 2)
  estado       text not null default 'activa'
               check (estado in ('invitada','activa','suspendida')),
  invitado_por uuid references public.perfiles(id),
  creado_en    timestamptz not null default now(),
  unique (org_id, usuario_id)
);

-- Índices para RLS y para el hook de token (buscan por usuario_id / org_id).
create index membresias_usuario_idx on public.membresias (usuario_id);
create index membresias_org_idx     on public.membresias (org_id);
create index roles_org_idx          on public.roles (org_id);
