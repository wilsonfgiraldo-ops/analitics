-- ============================================================================
-- Migración 0003 — Identidad: RPCs de registro y selección de tenant (Sprint 1)
-- Funciones security-definer: corren como owner (bypass RLS) pero SIEMPRE
-- validan auth.uid() para evitar escalamiento. Ver docs/09-seguridad.md §1.
-- ============================================================================

-- Crea una organización y deja al usuario actual como Propietario.
-- Es el backend de "registro con tenant" (Sprint 1).
create or replace function public.crear_organizacion_y_propietario(
  p_nombre       text,
  p_slug         text,
  p_pais         char(2) default 'CO',
  p_moneda       char(3) default 'USD',
  p_zona_horaria text default 'America/Bogota'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_rol uuid;
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;

  select id into v_rol
  from public.roles
  where es_sistema and clave = 'propietario';

  if v_rol is null then
    raise exception 'Rol de sistema "propietario" no encontrado (seed pendiente)';
  end if;

  begin
    insert into public.organizaciones (nombre, slug, pais, moneda, zona_horaria)
    values (trim(p_nombre), lower(trim(p_slug)), p_pais, p_moneda, p_zona_horaria)
    returning id into v_org;
  exception when unique_violation then
    raise exception 'El identificador "%" ya está en uso', p_slug
      using errcode = '23505';
  end;

  insert into public.membresias (org_id, usuario_id, rol_id, estado)
  values (v_org, v_uid, v_rol, 'activa');

  return v_org;
end;
$$;

-- Organizaciones a las que pertenece el usuario actual (para el selector de
-- tenant en el login, antes de que exista el claim org_id).
create or replace function public.mis_organizaciones()
returns table (
  org_id uuid,
  nombre text,
  slug   text,
  rol    text,
  estado text
)
language sql
security definer
set search_path = ''
as $$
  select o.id, o.nombre, o.slug, r.clave, m.estado
  from public.membresias m
  join public.organizaciones o on o.id = m.org_id
  join public.roles r on r.id = m.rol_id
  where m.usuario_id = auth.uid()
    and m.estado = 'activa'
    and o.estado <> 'cancelada'
  order by o.nombre;
$$;

-- Cambia la organización activa del usuario (para el selector de tenant).
-- Tras llamarla, el cliente debe refrescar la sesión para reemitir el JWT con
-- los claims de la nueva organización.
create or replace function public.set_org_activa(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.membresias
    where usuario_id = v_uid and org_id = p_org and estado = 'activa'
  ) then
    raise exception 'No perteneces a esta organización' using errcode = '42501';
  end if;
  update public.perfiles set org_activa = p_org where id = v_uid;
end;
$$;

-- Solo usuarios autenticados; nunca anon/public.
revoke execute on function public.set_org_activa(uuid) from public, anon;
grant execute on function public.set_org_activa(uuid) to authenticated;
revoke execute on function public.crear_organizacion_y_propietario(text, text, char, char, text)
  from public, anon;
revoke execute on function public.mis_organizaciones() from public, anon;
grant execute on function public.crear_organizacion_y_propietario(text, text, char, char, text)
  to authenticated;
grant execute on function public.mis_organizaciones() to authenticated;
