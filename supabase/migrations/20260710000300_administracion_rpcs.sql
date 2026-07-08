-- ============================================================================
-- Migración 0007 — Administración: RPCs (Sprint 2)
-- Gestión de usuarios e invitaciones. security definer con verificación de
-- permiso (private.has_permission) y alcance por organización (private.org_id).
-- empresas/sucursales/branding se gestionan por CRUD directo con RLS.
-- ============================================================================

-- Revoca las sesiones de un usuario (fuerza reemisión de JWT tras cambio de rol
-- o suspensión). Uso interno.
create or replace function private.revocar_sesiones(p_uid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_uid;
$$;

-- --- listar_miembros --------------------------------------------------------
create or replace function public.listar_miembros()
returns table (
  membresia_id uuid,
  usuario_id   uuid,
  nombre       text,
  email        text,
  rol          text,
  estado       text,
  ultimo_acceso timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
begin
  if v_org is null then
    raise exception 'Sin organización activa' using errcode = '42501';
  end if;
  return query
    select m.id, m.usuario_id, p.nombre_completo, u.email::text, r.clave, m.estado, p.ultimo_acceso
    from public.membresias m
    join public.perfiles p on p.id = m.usuario_id
    join auth.users u on u.id = m.usuario_id
    join public.roles r on r.id = m.rol_id
    where m.org_id = v_org
    order by p.nombre_completo nulls last;
end;
$$;

-- --- invitar_usuario --------------------------------------------------------
create or replace function public.invitar_usuario(p_email text, p_rol_clave text)
returns table (id uuid, email text, token text, expira_en timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.org_id();
  v_rol   uuid;
  v_email text := lower(trim(p_email));
begin
  if v_org is null or not private.has_permission('usuarios.invitar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select r.id into v_rol
  from public.roles r
  where r.clave = p_rol_clave and (r.es_sistema or r.org_id = v_org)
  order by (r.org_id = v_org) desc
  limit 1;
  if v_rol is null then
    raise exception 'Rol "%" inexistente', p_rol_clave using errcode = '22023';
  end if;

  -- ¿ya es miembro?
  if exists (
    select 1 from public.membresias m
    join auth.users u on u.id = m.usuario_id
    where m.org_id = v_org and lower(u.email) = v_email
  ) then
    raise exception 'Ese correo ya pertenece a la organización' using errcode = '23505';
  end if;

  return query
    with ins as (
      insert into public.invitaciones (org_id, email, rol_id, invitado_por)
      values (v_org, v_email, v_rol, auth.uid())
      on conflict (org_id, lower(email)) where (estado = 'pendiente')
      do update set rol_id = excluded.rol_id,
                    expira_en = now() + interval '7 days',
                    invitado_por = auth.uid()
      returning invitaciones.id, invitaciones.email, invitaciones.token, invitaciones.expira_en
    )
    select ins.id, ins.email, ins.token, ins.expira_en from ins;
end;
$$;

-- --- reenviar / revocar invitación -----------------------------------------
create or replace function public.reenviar_invitacion(p_id uuid)
returns table (id uuid, email text, token text, expira_en timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
begin
  if v_org is null or not private.has_permission('usuarios.invitar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
    with upd as (
      update public.invitaciones
      set expira_en = now() + interval '7 days', estado = 'pendiente'
      where invitaciones.id = p_id and invitaciones.org_id = v_org
      returning invitaciones.id, invitaciones.email, invitaciones.token, invitaciones.expira_en
    )
    select upd.id, upd.email, upd.token, upd.expira_en from upd;
end;
$$;

create or replace function public.revocar_invitacion(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
begin
  if v_org is null or not private.has_permission('usuarios.invitar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update public.invitaciones set estado = 'revocada'
  where id = p_id and org_id = v_org and estado = 'pendiente';
end;
$$;

-- --- aceptar_invitacion (la llama el usuario invitado) ----------------------
create or replace function public.aceptar_invitacion(p_token text)
returns uuid  -- org_id al que se unió
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  v_inv   public.invitaciones;
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;

  select * into v_inv from public.invitaciones
  where token = p_token and estado = 'pendiente';
  if v_inv.id is null then
    raise exception 'Invitación inválida o ya utilizada' using errcode = '22023';
  end if;
  if v_inv.expira_en < now() then
    update public.invitaciones set estado = 'expirada' where id = v_inv.id;
    raise exception 'La invitación expiró' using errcode = '22023';
  end if;
  if lower(v_inv.email) <> v_email then
    raise exception 'La invitación es para otro correo' using errcode = '42501';
  end if;

  insert into public.membresias (org_id, usuario_id, rol_id, estado, invitado_por)
  values (v_inv.org_id, v_uid, v_inv.rol_id, 'activa', v_inv.invitado_por)
  on conflict (org_id, usuario_id) do update set estado = 'activa', rol_id = excluded.rol_id;

  update public.invitaciones set estado = 'aceptada', aceptada_en = now() where id = v_inv.id;
  update public.perfiles set org_activa = v_inv.org_id where id = v_uid;
  return v_inv.org_id;
end;
$$;

-- --- cambiar_rol / suspender / reactivar ------------------------------------
create or replace function public.cambiar_rol_membresia(p_membresia_id uuid, p_rol_clave text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
  v_rol uuid;
  v_m   public.membresias;
begin
  if v_org is null or not private.has_permission('usuarios.gestionar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_m from public.membresias where id = p_membresia_id and org_id = v_org;
  if v_m.id is null then
    raise exception 'Membresía inexistente' using errcode = '22023';
  end if;

  select r.id into v_rol from public.roles r
  where r.clave = p_rol_clave and (r.es_sistema or r.org_id = v_org)
  order by (r.org_id = v_org) desc limit 1;
  if v_rol is null then
    raise exception 'Rol "%" inexistente', p_rol_clave using errcode = '22023';
  end if;

  -- No dejar a la organización sin ningún Propietario activo.
  if (select r.clave from public.roles r where r.id = v_m.rol_id) = 'propietario'
     and p_rol_clave <> 'propietario'
     and (select count(*) from public.membresias m
          join public.roles r on r.id = m.rol_id
          where m.org_id = v_org and r.clave = 'propietario' and m.estado = 'activa') <= 1 then
    raise exception 'Debe existir al menos un Propietario activo' using errcode = '23514';
  end if;

  update public.membresias set rol_id = v_rol where id = p_membresia_id;
  perform private.revocar_sesiones(v_m.usuario_id);  -- reemite JWT con nuevos permisos
end;
$$;

create or replace function public.suspender_membresia(p_membresia_id uuid, p_suspender boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
  v_m   public.membresias;
begin
  if v_org is null or not private.has_permission('usuarios.gestionar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_m from public.membresias where id = p_membresia_id and org_id = v_org;
  if v_m.id is null then
    raise exception 'Membresía inexistente' using errcode = '22023';
  end if;

  if p_suspender
     and (select r.clave from public.roles r where r.id = v_m.rol_id) = 'propietario'
     and (select count(*) from public.membresias m
          join public.roles r on r.id = m.rol_id
          where m.org_id = v_org and r.clave = 'propietario' and m.estado = 'activa') <= 1 then
    raise exception 'No puedes suspender al último Propietario activo' using errcode = '23514';
  end if;

  update public.membresias set estado = case when p_suspender then 'suspendida' else 'activa' end
  where id = p_membresia_id;
  if p_suspender then
    perform private.revocar_sesiones(v_m.usuario_id);
  end if;
end;
$$;

-- --- Grants -----------------------------------------------------------------
revoke execute on function public.listar_miembros() from public, anon;
revoke execute on function public.invitar_usuario(text, text) from public, anon;
revoke execute on function public.reenviar_invitacion(uuid) from public, anon;
revoke execute on function public.revocar_invitacion(uuid) from public, anon;
revoke execute on function public.aceptar_invitacion(text) from public, anon;
revoke execute on function public.cambiar_rol_membresia(uuid, text) from public, anon;
revoke execute on function public.suspender_membresia(uuid, boolean) from public, anon;

grant execute on function public.listar_miembros() to authenticated;
grant execute on function public.invitar_usuario(text, text) to authenticated;
grant execute on function public.reenviar_invitacion(uuid) to authenticated;
grant execute on function public.revocar_invitacion(uuid) to authenticated;
grant execute on function public.aceptar_invitacion(text) to authenticated;
grant execute on function public.cambiar_rol_membresia(uuid, text) to authenticated;
grant execute on function public.suspender_membresia(uuid, boolean) to authenticated;
