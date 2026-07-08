-- ============================================================================
-- Migración 0004 — Custom Access Token Hook (Sprint 1)
-- Inyecta en el JWT los claims org_id, rol y permisos de la organización activa
-- del usuario. Es la fuente de verdad que consumen las políticas RLS.
-- Ver docs/02-arquitectura.md §5 y docs/03-modelo-de-datos.md §10.
--
-- Se registra en supabase/config.toml → [auth.hook.custom_access_token].
-- security definer: lee las tablas de identidad como owner (bypass RLS), pero
-- solo para el user_id que trae el evento.
-- ============================================================================
create or replace function private.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (event ->> 'user_id')::uuid;
  v_claims   jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_org      uuid;
  v_rol      text;
  v_permisos jsonb;
begin
  -- Org activa: la marcada en el perfil o, si no hay, la primera membresía activa.
  select coalesce(
    (select p.org_activa from public.perfiles p where p.id = v_uid),
    (select m.org_id
       from public.membresias m
       where m.usuario_id = v_uid and m.estado = 'activa'
       order by m.creado_en
       limit 1)
  ) into v_org;

  if v_org is not null then
    -- Rol del usuario en esa organización (valida que la membresía siga activa).
    select r.clave into v_rol
    from public.membresias m
    join public.roles r on r.id = m.rol_id
    where m.usuario_id = v_uid and m.org_id = v_org and m.estado = 'activa';

    if v_rol is not null then
      select coalesce(jsonb_agg(distinct pe.clave), '[]'::jsonb) into v_permisos
      from public.membresias m
      join public.rol_permisos rp on rp.rol_id = m.rol_id
      join public.permisos pe on pe.id = rp.permiso_id
      where m.usuario_id = v_uid and m.org_id = v_org and m.estado = 'activa';

      v_claims := v_claims
        || jsonb_build_object('org_id', v_org)
        || jsonb_build_object('rol', v_rol)
        || jsonb_build_object('permisos', coalesce(v_permisos, '[]'::jsonb));
    end if;
  end if;

  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

-- Solo el rol de Auth (GoTrue) puede ejecutar el hook.
grant usage on schema private to supabase_auth_admin;
grant execute on function private.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function private.custom_access_token_hook(jsonb)
  from authenticated, anon, public;
