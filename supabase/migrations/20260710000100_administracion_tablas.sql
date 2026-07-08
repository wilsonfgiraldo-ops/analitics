-- ============================================================================
-- Migración 0005 — Administración: empresas, sucursales, branding, invitaciones
-- (Sprint 2). Ver docs/03-modelo-de-datos.md §2, §8 y docs/07-modulos-plataforma.md.
-- ============================================================================

-- --- empresas ---------------------------------------------------------------
create table public.empresas (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizaciones(id) on delete cascade,
  nombre         text not null check (length(trim(nombre)) > 0),
  nit            text,
  activa         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index empresas_org_idx on public.empresas (org_id);
create trigger trg_empresas_touch before update on public.empresas
  for each row execute function private.touch_updated_at();

-- --- sucursales -------------------------------------------------------------
create table public.sucursales (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizaciones(id) on delete cascade,
  empresa_id     uuid not null references public.empresas(id) on delete cascade,
  nombre         text not null check (length(trim(nombre)) > 0),
  ciudad         text,
  activa         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index sucursales_org_idx     on public.sucursales (org_id);
create index sucursales_empresa_idx on public.sucursales (empresa_id);
create trigger trg_sucursales_touch before update on public.sucursales
  for each row execute function private.touch_updated_at();

-- --- branding (1:1 con la organización) ------------------------------------
create table public.branding (
  org_id                uuid primary key references public.organizaciones(id) on delete cascade,
  logo_url              text,
  logo_oscuro_url       text,
  favicon_url           text,
  color_primario        text not null default '#465fff',
  color_secundario      text,
  dominio_personalizado text unique,
  email_remitente       text,
  css_extra             text,
  actualizado_en        timestamptz not null default now()
);
create trigger trg_branding_touch before update on public.branding
  for each row execute function private.touch_updated_at();

-- Crea la fila de branding por defecto al crear una organización.
create or replace function private.crear_branding_por_defecto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.branding (org_id) values (new.id)
  on conflict (org_id) do nothing;
  return new;
end;
$$;
create trigger trg_org_branding after insert on public.organizaciones
  for each row execute function private.crear_branding_por_defecto();

-- --- invitaciones -----------------------------------------------------------
create table public.invitaciones (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizaciones(id) on delete cascade,
  email        text not null check (position('@' in email) > 1),
  rol_id       uuid not null references public.roles(id),
  token        text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  estado       text not null default 'pendiente'
               check (estado in ('pendiente','aceptada','expirada','revocada')),
  invitado_por uuid references public.perfiles(id),
  expira_en    timestamptz not null default now() + interval '7 days',
  creado_en    timestamptz not null default now(),
  aceptada_en  timestamptz
);
create index invitaciones_org_idx   on public.invitaciones (org_id);
create index invitaciones_email_idx on public.invitaciones (lower(email));
-- Una sola invitación pendiente por (org, email).
create unique index invitaciones_pendiente_key
  on public.invitaciones (org_id, lower(email)) where estado = 'pendiente';

-- ============================================================================
-- RLS
-- ============================================================================
alter table public.empresas   enable row level security;
alter table public.sucursales enable row level security;
alter table public.branding   enable row level security;
alter table public.invitaciones enable row level security;

-- empresas: lectura para el tenant; escritura con permiso empresas.gestionar.
create policy empresas_select on public.empresas
  for select to authenticated using (org_id = (select private.org_id()));
create policy empresas_insert on public.empresas
  for insert to authenticated
  with check (org_id = (select private.org_id()) and (select private.has_permission('empresas.gestionar')));
create policy empresas_update on public.empresas
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('empresas.gestionar')))
  with check (org_id = (select private.org_id()));
create policy empresas_delete on public.empresas
  for delete to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('empresas.gestionar')));

-- sucursales: idéntico patrón.
create policy sucursales_select on public.sucursales
  for select to authenticated using (org_id = (select private.org_id()));
create policy sucursales_insert on public.sucursales
  for insert to authenticated
  with check (org_id = (select private.org_id()) and (select private.has_permission('empresas.gestionar')));
create policy sucursales_update on public.sucursales
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('empresas.gestionar')))
  with check (org_id = (select private.org_id()));
create policy sucursales_delete on public.sucursales
  for delete to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('empresas.gestionar')));

-- branding: lectura para el tenant; escritura con permiso organizacion.editar.
create policy branding_select on public.branding
  for select to authenticated using (org_id = (select private.org_id()));
create policy branding_insert on public.branding
  for insert to authenticated
  with check (org_id = (select private.org_id()) and (select private.has_permission('organizacion.editar')));
create policy branding_update on public.branding
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('organizacion.editar')))
  with check (org_id = (select private.org_id()));

-- invitaciones: solo quien puede invitar las ve; la escritura es vía RPC.
create policy invitaciones_select on public.invitaciones
  for select to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('usuarios.invitar')));
