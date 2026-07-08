-- ============================================================================
-- Migración 0006 — Auditoría (Sprint 2)
-- Bitácora inmutable particionada por mes + trigger genérico + RPC de consulta.
-- Ver docs/03-modelo-de-datos.md §9 y docs/07-modulos-plataforma.md §D.
-- ============================================================================

create table auditoria.eventos_auditoria (
  id          bigint generated always as identity,
  org_id      uuid,
  usuario_id  uuid,
  accion      text not null,          -- insert | update | delete
  tabla       text not null,
  registro_id text,
  antes       jsonb,
  despues     jsonb,
  ip          text,
  creado_en   timestamptz not null default now(),
  primary key (id, creado_en)
) partition by range (creado_en);

create index eventos_auditoria_org_idx
  on auditoria.eventos_auditoria (org_id, creado_en desc);

-- Crea (idempotente) la partición mensual que contiene la fecha dada.
create or replace function private.crear_particion_auditoria(p_mes date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_ini date := date_trunc('month', p_mes)::date;
  v_fin date := (date_trunc('month', p_mes) + interval '1 month')::date;
  v_nombre text := 'eventos_auditoria_' || to_char(v_ini, 'YYYYMM');
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auditoria' and c.relname = v_nombre
  ) then
    execute format(
      'create table auditoria.%I partition of auditoria.eventos_auditoria for values from (%L) to (%L)',
      v_nombre, v_ini, v_fin
    );
  end if;
end;
$$;

-- Runway inicial de particiones (jul–dic 2026). pg_cron creará las futuras.
select private.crear_particion_auditoria('2026-07-01');
select private.crear_particion_auditoria('2026-08-01');
select private.crear_particion_auditoria('2026-09-01');
select private.crear_particion_auditoria('2026-10-01');
select private.crear_particion_auditoria('2026-11-01');
select private.crear_particion_auditoria('2026-12-01');

-- Trigger genérico: registra INSERT/UPDATE/DELETE con antes/después.
-- Genérico por tabla: extrae org_id (o id, para organizaciones) del propio row.
create or replace function private.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into auditoria.eventos_auditoria
    (org_id, usuario_id, accion, tabla, registro_id, antes, despues, ip)
  values (
    coalesce(v_row->>'org_id', v_row->>'id')::uuid,
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    v_row->>'id',
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end,
    nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for'
  );
  return coalesce(new, old);
end;
$$;

-- Aplica el trigger a las tablas de negocio relevantes.
create trigger trg_aud after insert or update or delete on public.organizaciones
  for each row execute function private.registrar_auditoria();
create trigger trg_aud after insert or update or delete on public.empresas
  for each row execute function private.registrar_auditoria();
create trigger trg_aud after insert or update or delete on public.sucursales
  for each row execute function private.registrar_auditoria();
create trigger trg_aud after insert or update or delete on public.membresias
  for each row execute function private.registrar_auditoria();
create trigger trg_aud after insert or update or delete on public.roles
  for each row execute function private.registrar_auditoria();
create trigger trg_aud after insert or update or delete on public.branding
  for each row execute function private.registrar_auditoria();
create trigger trg_aud after insert or update or delete on public.invitaciones
  for each row execute function private.registrar_auditoria();

-- RLS: nadie escribe/lee directo (el esquema no se expone por PostgREST y el
-- trigger inserta como owner). La lectura pasa por consultar_auditoria().
alter table auditoria.eventos_auditoria enable row level security;

-- Consulta de auditoría para el módulo de administración (requiere permiso).
create or replace function public.consultar_auditoria(
  p_desde   timestamptz default now() - interval '30 days',
  p_hasta   timestamptz default now(),
  p_usuario uuid    default null,
  p_accion  text    default null,
  p_tabla   text    default null,
  p_limite  int     default 200
)
returns table (
  id          bigint,
  usuario_id  uuid,
  accion      text,
  tabla       text,
  registro_id text,
  antes       jsonb,
  despues     jsonb,
  ip          text,
  creado_en   timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
begin
  if v_org is null or not private.has_permission('auditoria.ver') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
    select e.id, e.usuario_id, e.accion, e.tabla, e.registro_id,
           e.antes, e.despues, e.ip, e.creado_en
    from auditoria.eventos_auditoria e
    where e.org_id = v_org
      and e.creado_en between p_desde and p_hasta
      and (p_usuario is null or e.usuario_id = p_usuario)
      and (p_accion  is null or e.accion = p_accion)
      and (p_tabla   is null or e.tabla = p_tabla)
    order by e.creado_en desc
    limit least(greatest(p_limite, 1), 1000);
end;
$$;

revoke execute on function public.consultar_auditoria(timestamptz, timestamptz, uuid, text, text, int)
  from public, anon;
grant execute on function public.consultar_auditoria(timestamptz, timestamptz, uuid, text, text, int)
  to authenticated;
