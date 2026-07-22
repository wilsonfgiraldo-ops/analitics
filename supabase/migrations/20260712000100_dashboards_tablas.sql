-- ============================================================================
-- Migración 0010 — Dashboards, widgets y compartidos (Sprint 4)
-- Ver docs/03-modelo-de-datos.md §5 y docs/04-modulo-dashboards-y-reportes.md.
-- ============================================================================

create table public.dashboards (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizaciones(id) on delete cascade,
  nombre           text not null check (length(trim(nombre)) > 0),
  descripcion      text,
  es_plantilla     boolean not null default false,
  es_predeterminado boolean not null default false,
  layout           jsonb not null default '[]',       -- [{widget_id, x, y, w, h}]
  filtros_globales jsonb not null default '[]',
  creado_por       uuid references public.perfiles(id),
  publicado        boolean not null default false,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);
create index dashboards_org_idx on public.dashboards (org_id);
create trigger trg_dashboards_touch before update on public.dashboards
  for each row execute function private.touch_updated_at();
create trigger trg_dashboards_aud after insert or update or delete on public.dashboards
  for each row execute function private.registrar_auditoria();

create table public.widgets (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizaciones(id) on delete cascade,
  dashboard_id uuid not null references public.dashboards(id) on delete cascade,
  tipo         text not null check (tipo in ('kpi','linea','barra','pastel','tabla','texto')),
  titulo       text not null default '',
  consulta     jsonb not null default '{}',           -- AST: {dataset_id, metricas, dimensiones, filtros, orden, limite}
  visual       jsonb not null default '{}',
  posicion     jsonb not null default '{}',
  orden        int not null default 0,
  creado_en    timestamptz not null default now()
);
create index widgets_dashboard_idx on public.widgets (dashboard_id);
create index widgets_org_idx on public.widgets (org_id);

create table public.dashboard_compartidos (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizaciones(id) on delete cascade,
  dashboard_id  uuid not null references public.dashboards(id) on delete cascade,
  tipo          text not null check (tipo in ('usuario','rol')),
  usuario_id    uuid references public.perfiles(id) on delete cascade,
  rol_id        uuid references public.roles(id) on delete cascade,
  solo_lectura  boolean not null default true,
  creado_en     timestamptz not null default now()
);
create index dashboard_compartidos_dash_idx on public.dashboard_compartidos (dashboard_id);

-- ============================================================================
-- RLS
-- ============================================================================
alter table public.dashboards            enable row level security;
alter table public.widgets               enable row level security;
alter table public.dashboard_compartidos enable row level security;

-- dashboards
create policy dashboards_select on public.dashboards
  for select to authenticated using (org_id = (select private.org_id()));
create policy dashboards_insert on public.dashboards
  for insert to authenticated
  with check (org_id = (select private.org_id()) and (select private.has_permission('dashboards.crear')));
create policy dashboards_update on public.dashboards
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('dashboards.editar')))
  with check (org_id = (select private.org_id()));
create policy dashboards_delete on public.dashboards
  for delete to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('dashboards.eliminar')));

-- widgets (la escritura sigue el permiso de edición de dashboards)
create policy widgets_select on public.widgets
  for select to authenticated using (org_id = (select private.org_id()));
create policy widgets_insert on public.widgets
  for insert to authenticated
  with check (org_id = (select private.org_id()) and (select private.has_permission('dashboards.crear')));
create policy widgets_update on public.widgets
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('dashboards.editar')))
  with check (org_id = (select private.org_id()));
create policy widgets_delete on public.widgets
  for delete to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('dashboards.editar')));

-- dashboard_compartidos
create policy compartidos_select on public.dashboard_compartidos
  for select to authenticated using (org_id = (select private.org_id()));
create policy compartidos_write on public.dashboard_compartidos
  for all to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('dashboards.compartir')))
  with check (org_id = (select private.org_id()) and (select private.has_permission('dashboards.compartir')));
