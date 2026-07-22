-- ============================================================================
-- Migración 0014 — Planes, suscripciones y límites (Sprint 6)
-- Ver docs/01-vision-y-modelo-comercial.md §3 y docs/03-modelo-de-datos.md §3.
-- Los límites se aplican con TRIGGERS, no en la capa de aplicación: así se
-- respetan venga la escritura por PostgREST, por RPC o por service_role.
-- ============================================================================

create table public.planes (
  id          text primary key,
  nombre      text not null,
  precio_mes  numeric(10,2) not null,
  precio_anio numeric(10,2) not null,
  limites     jsonb not null,          -- -1 = ilimitado
  publico     boolean not null default true,
  orden       int not null
);

create table public.suscripciones (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null unique references public.organizaciones(id) on delete cascade,
  plan_id            text not null references public.planes(id),
  estado             text not null default 'trial'
                     check (estado in ('trial','activa','morosa','suspendida','cancelada')),
  ciclo              text not null default 'mensual' check (ciclo in ('mensual','anual')),
  proveedor          text,
  id_externo         text,
  id_cliente_externo text,
  trial_hasta        timestamptz,
  periodo_actual_fin timestamptz,
  cancelada_en       timestamptz,
  creado_en          timestamptz not null default now(),
  actualizado_en     timestamptz not null default now()
);
create trigger trg_susc_touch before update on public.suscripciones
  for each row execute function private.touch_updated_at();

create table public.facturas (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizaciones(id) on delete cascade,
  numero         text,
  total          numeric(12,2) not null,
  moneda         char(3) not null default 'USD',
  estado         text not null check (estado in ('pendiente','pagada','fallida','anulada')),
  periodo_ini    date,
  periodo_fin    date,
  pdf_url        text,
  creado_en      timestamptz not null default now()
);
create index facturas_org_idx on public.facturas (org_id, creado_en desc);

create table public.pagos (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizaciones(id) on delete cascade,
  factura_id uuid references public.facturas(id) on delete set null,
  proveedor  text not null,
  id_externo text not null,
  monto      numeric(12,2) not null,
  moneda     char(3) not null default 'USD',
  estado     text not null check (estado in ('aprobado','rechazado','pendiente','reembolsado')),
  creado_en  timestamptz not null default now(),
  unique (proveedor, id_externo)          -- idempotencia de webhooks
);

-- Log crudo de webhooks de pasarelas (depuración y reproceso).
create table public.eventos_pago (
  id               bigint generated always as identity primary key,
  proveedor        text not null,
  id_externo       text,
  tipo_normalizado text,
  payload          jsonb not null,
  procesado        boolean not null default false,
  error            text,
  recibido_en      timestamptz not null default now()
);
create unique index eventos_pago_dedup on public.eventos_pago (proveedor, id_externo)
  where id_externo is not null;

-- Medición de consumo (facturación por uso y medidores de la UI).
create table public.uso_recursos (
  org_id   uuid not null references public.organizaciones(id) on delete cascade,
  periodo  date not null,
  recurso  text not null,
  cantidad bigint not null default 0,
  primary key (org_id, periodo, recurso)
);

-- ============================================================================
-- Catálogo de planes (docs/01 §3)
-- ============================================================================
insert into public.planes (id, nombre, precio_mes, precio_anio, orden, limites) values
 ('starter','Starter',49,490,1, jsonb_build_object(
    'usuarios',5,'empresas',1,'dashboards',3,'reportes',10,'datasets',5,'fuentes',2,
    'storage_gb',1,'pbi_reportes',0,'etl_programados',0,'ia_consultas',0,'api_requests',0)),
 ('professional','Professional',149,1490,2, jsonb_build_object(
    'usuarios',15,'empresas',1,'dashboards',15,'reportes',50,'datasets',25,'fuentes',5,
    'storage_gb',10,'pbi_reportes',3,'etl_programados',5,'ia_consultas',100,'api_requests',10000)),
 ('business','Business',399,3990,3, jsonb_build_object(
    'usuarios',40,'empresas',3,'dashboards',-1,'reportes',-1,'datasets',-1,'fuentes',15,
    'storage_gb',50,'pbi_reportes',20,'etl_programados',25,'ia_consultas',1000,'api_requests',100000)),
 ('enterprise','Enterprise',899,8990,4, jsonb_build_object(
    'usuarios',-1,'empresas',-1,'dashboards',-1,'reportes',-1,'datasets',-1,'fuentes',-1,
    'storage_gb',-1,'pbi_reportes',-1,'etl_programados',-1,'ia_consultas',-1,'api_requests',-1))
on conflict (id) do update set
  nombre = excluded.nombre, precio_mes = excluded.precio_mes,
  precio_anio = excluded.precio_anio, limites = excluded.limites, orden = excluded.orden;

-- ============================================================================
-- Límites por plan
-- ============================================================================
-- Devuelve el límite del recurso para la organización (-1 = ilimitado).
create or replace function private.limite(p_org uuid, p_recurso text)
returns int
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce((p.limites ->> p_recurso)::int, -1)
  from public.suscripciones s
  join public.planes p on p.id = s.plan_id
  where s.org_id = p_org;
$fn$;

-- Trigger genérico: bloquea la creación cuando se alcanzó el límite del plan.
-- Uso: create trigger ... execute function private.exigir_limite('dashboards')
create or replace function private.exigir_limite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_recurso text := tg_argv[0];
  v_lim     int;
  v_actual  bigint;
begin
  v_lim := private.limite(new.org_id, v_recurso);
  if v_lim is null or v_lim < 0 then
    return new;                       -- sin suscripción o ilimitado
  end if;
  execute format('select count(*) from public.%I where org_id = $1', tg_table_name)
    into v_actual using new.org_id;
  if v_actual >= v_lim then
    raise exception
      'Alcanzaste el límite de tu plan (% de %). Actualiza el plan para agregar más.',
      v_actual, v_lim
      using errcode = 'P0001', hint = v_recurso;
  end if;
  return new;
end;
$fn$;

create trigger trg_limite_dashboards before insert on public.dashboards
  for each row execute function private.exigir_limite('dashboards');
create trigger trg_limite_datasets before insert on public.conjuntos_datos
  for each row execute function private.exigir_limite('datasets');
create trigger trg_limite_fuentes before insert on public.fuentes_datos
  for each row execute function private.exigir_limite('fuentes');
create trigger trg_limite_usuarios before insert on public.membresias
  for each row execute function private.exigir_limite('usuarios');
create trigger trg_limite_empresas before insert on public.empresas
  for each row execute function private.exigir_limite('empresas');

-- ============================================================================
-- Trial automático al crear una organización: 14 días de Professional.
-- ============================================================================
create or replace function private.crear_suscripcion_trial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  insert into public.suscripciones (org_id, plan_id, estado, trial_hasta)
  values (new.id, 'professional', 'trial', now() + interval '14 days')
  on conflict (org_id) do nothing;
  return new;
end;
$fn$;

create trigger trg_org_trial after insert on public.organizaciones
  for each row execute function private.crear_suscripcion_trial();

-- ============================================================================
-- RLS
-- ============================================================================
alter table public.planes        enable row level security;
alter table public.suscripciones enable row level security;
alter table public.facturas      enable row level security;
alter table public.pagos         enable row level security;
alter table public.uso_recursos  enable row level security;
alter table public.eventos_pago  enable row level security;  -- sin políticas: solo service_role

-- Catálogo público de planes (para la página de precios / upgrade).
create policy planes_select on public.planes
  for select to authenticated using (publico);

create policy susc_select on public.suscripciones
  for select to authenticated using (org_id = (select private.org_id()));
create policy facturas_select on public.facturas
  for select to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('facturacion.gestionar')));
create policy pagos_select on public.pagos
  for select to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('facturacion.gestionar')));
create policy uso_select on public.uso_recursos
  for select to authenticated using (org_id = (select private.org_id()));

-- ============================================================================
-- Consumo vs límites para los medidores de la UI
-- ============================================================================
create or replace function public.uso_y_limites()
returns table (recurso text, usado bigint, limite int)
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org uuid := private.org_id();
begin
  if v_org is null then
    raise exception 'Sin organización activa' using errcode = '42501';
  end if;
  return query
  select x.recurso, x.usado, private.limite(v_org, x.recurso)
  from (
    select 'usuarios'::text  as recurso, count(*)::bigint as usado from public.membresias      where org_id = v_org and estado = 'activa'
    union all
    select 'dashboards',  count(*)::bigint from public.dashboards      where org_id = v_org
    union all
    select 'datasets',   count(*)::bigint from public.conjuntos_datos where org_id = v_org
    union all
    select 'fuentes',     count(*)::bigint from public.fuentes_datos   where org_id = v_org
    union all
    select 'empresas',    count(*)::bigint from public.empresas        where org_id = v_org
    union all
    select 'pbi_reportes', count(*)::bigint from public.pbi_reportes   where org_id = v_org and publicado
  ) x;
end;
$fn$;

revoke execute on function public.uso_y_limites() from public, anon;
grant execute on function public.uso_y_limites() to authenticated;
