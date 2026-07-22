-- ============================================================================
-- Migración 0013 — Súper administrador de plataforma
--
-- Nivel por encima de los tenants: el equipo de SOLTEC. Diseño deliberado:
-- el súper admin NO rompe las políticas RLS por organización (no se añade un
-- "or es_super_admin" a cada tabla, que sería frágil y difícil de auditar).
-- En su lugar puede CAMBIARSE a cualquier organización; dentro de ella opera
-- con las mismas políticas que cualquier miembro, y todo queda auditado.
-- ============================================================================

create table public.plataforma_admins (
  usuario_id uuid primary key references public.perfiles(id) on delete cascade,
  nota       text,
  creado_en  timestamptz not null default now()
);

alter table public.plataforma_admins enable row level security;

-- El claim lo inyecta el hook de token; leerlo evita recursión en RLS.
create or replace function private.es_super_admin()
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select coalesce((auth.jwt() ->> 'es_super_admin')::boolean, false);
$fn$;

grant execute on function private.es_super_admin() to authenticated;

create policy plataforma_admins_select on public.plataforma_admins
  for select to authenticated using ((select private.es_super_admin()));

-- ============================================================================
-- Hook de token: añade el claim es_super_admin y, para el súper admin, concede
-- permisos completos dentro de la organización en la que esté trabajando.
-- ============================================================================
create or replace function private.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_uid      uuid := (event ->> 'user_id')::uuid;
  v_claims   jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_org      uuid;
  v_rol      text;
  v_permisos jsonb;
  v_super    boolean;
begin
  v_super := exists (select 1 from public.plataforma_admins where usuario_id = v_uid);

  select coalesce(
    (select p.org_activa from public.perfiles p where p.id = v_uid),
    (select m.org_id
       from public.membresias m
       where m.usuario_id = v_uid and m.estado = 'activa'
       order by m.creado_en
       limit 1)
  ) into v_org;

  if v_org is not null then
    select r.clave into v_rol
    from public.membresias m
    join public.roles r on r.id = m.rol_id
    where m.usuario_id = v_uid and m.org_id = v_org and m.estado = 'activa';

    if v_super then
      -- Súper admin: acceso completo en la organización activa, tenga o no membresía.
      v_rol := coalesce(v_rol, 'propietario');
      select coalesce(jsonb_agg(clave), '[]'::jsonb) into v_permisos from public.permisos;
    elsif v_rol is not null then
      select coalesce(jsonb_agg(distinct pe.clave), '[]'::jsonb) into v_permisos
      from public.membresias m
      join public.rol_permisos rp on rp.rol_id = m.rol_id
      join public.permisos pe on pe.id = rp.permiso_id
      where m.usuario_id = v_uid and m.org_id = v_org and m.estado = 'activa';
    end if;

    if v_rol is not null then
      v_claims := v_claims
        || jsonb_build_object('org_id', v_org)
        || jsonb_build_object('rol', v_rol)
        || jsonb_build_object('permisos', coalesce(v_permisos, '[]'::jsonb));
    end if;
  end if;

  v_claims := v_claims || jsonb_build_object('es_super_admin', v_super);
  return jsonb_set(event, '{claims}', v_claims);
end;
$fn$;

grant execute on function private.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function private.custom_access_token_hook(jsonb) from authenticated, anon, public;

-- ============================================================================
-- Cambio de organización: el súper admin puede entrar a cualquiera.
-- ============================================================================
create or replace function public.set_org_activa(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;
  if not exists (select 1 from public.plataforma_admins where usuario_id = v_uid)
     and not exists (
       select 1 from public.membresias
       where usuario_id = v_uid and org_id = p_org and estado = 'activa'
     ) then
    raise exception 'No perteneces a esta organización' using errcode = '42501';
  end if;
  update public.perfiles set org_activa = p_org where id = v_uid;
end;
$fn$;

-- ============================================================================
-- Consola de plataforma: listado de todas las empresas (solo súper admin).
-- ============================================================================
create or replace function public.listar_organizaciones_plataforma()
returns table (
  org_id     uuid,
  nombre     text,
  slug       text,
  estado     text,
  usuarios   bigint,
  datasets   bigint,
  dashboards bigint,
  creado_en  timestamptz
)
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not exists (select 1 from public.plataforma_admins where usuario_id = auth.uid()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
    select o.id, o.nombre, o.slug, o.estado,
           (select count(*) from public.membresias m where m.org_id = o.id and m.estado = 'activa'),
           (select count(*) from public.conjuntos_datos d where d.org_id = o.id),
           (select count(*) from public.dashboards b where b.org_id = o.id),
           o.creado_en
    from public.organizaciones o
    order by o.creado_en desc;
end;
$fn$;

revoke execute on function public.listar_organizaciones_plataforma() from public, anon;
grant execute on function public.listar_organizaciones_plataforma() to authenticated;
