-- ============================================================================
-- Migración 0012 — Power BI: administración y embedding (Sprint 5)
-- Ver docs/05-modulo-powerbi.md y docs/03-modelo-de-datos.md §6.
-- El client_secret de Azure AD se guarda CIFRADO en Supabase Vault; la tabla
-- solo conserva la referencia (uuid), inútil sin acceso al esquema vault.
-- ============================================================================

create table public.pbi_configuraciones (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null unique references public.organizaciones(id) on delete cascade,
  tenant_id_ad   text not null,
  client_id      text not null,
  secreto_ref    uuid,
  modo_auth      text not null default 'service_principal'
                 check (modo_auth in ('service_principal','master_user')),
  activa         boolean not null default true,
  ultima_sync    timestamptz,
  ultimo_error   text,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create trigger trg_pbi_config_touch before update on public.pbi_configuraciones
  for each row execute function private.touch_updated_at();

create table public.pbi_workspaces (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizaciones(id) on delete cascade,
  workspace_id   text not null,
  nombre         text not null,
  sincronizado_en timestamptz,
  unique (org_id, workspace_id)
);
create index pbi_workspaces_org_idx on public.pbi_workspaces (org_id);

create table public.pbi_reportes (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizaciones(id) on delete cascade,
  workspace_fk  uuid not null references public.pbi_workspaces(id) on delete cascade,
  report_id     text not null,
  dataset_id    text,
  nombre        text not null,
  embed_url     text not null,
  tipo          text not null default 'report' check (tipo in ('report','dashboard','tile')),
  configuracion jsonb not null default '{}',
  publicado     boolean not null default false,
  activo        boolean not null default true,
  unique (org_id, report_id)
);
create index pbi_reportes_org_idx on public.pbi_reportes (org_id);
create index pbi_reportes_ws_idx  on public.pbi_reportes (workspace_fk);

create table public.pbi_permisos (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizaciones(id) on delete cascade,
  reporte_fk       uuid not null references public.pbi_reportes(id) on delete cascade,
  tipo             text not null check (tipo in ('usuario','rol')),
  usuario_id       uuid references public.perfiles(id) on delete cascade,
  rol_id           uuid references public.roles(id) on delete cascade,
  rls_roles        text[] not null default '{}',
  rls_username_tpl text,
  creado_en        timestamptz not null default now()
);
create index pbi_permisos_reporte_idx on public.pbi_permisos (reporte_fk);
create index pbi_permisos_org_idx     on public.pbi_permisos (org_id);

create table public.pbi_tokens_log (
  id          bigint generated always as identity primary key,
  org_id      uuid not null references public.organizaciones(id) on delete cascade,
  reporte_fk  uuid references public.pbi_reportes(id) on delete set null,
  usuario_id  uuid,
  expira_en   timestamptz not null,
  generado_en timestamptz not null default now()
);
create index pbi_tokens_log_org_idx on public.pbi_tokens_log (org_id, generado_en desc);

-- ============================================================================
-- RLS — deny by default: sin permiso explícito nadie ve un reporte.
-- ============================================================================
alter table public.pbi_configuraciones enable row level security;
alter table public.pbi_workspaces      enable row level security;
alter table public.pbi_reportes        enable row level security;
alter table public.pbi_permisos        enable row level security;
alter table public.pbi_tokens_log      enable row level security;

-- Configuración: solo administradores de Power BI la ven (no contiene el secreto).
create policy pbi_config_select on public.pbi_configuraciones
  for select to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('pbi.administrar')));

-- Workspaces: lectura para administradores (la escritura la hace el sincronizador).
create policy pbi_ws_select on public.pbi_workspaces
  for select to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('pbi.administrar')));

-- Reportes: el administrador ve todos; el usuario final solo los que tenga
-- asignados por usuario o por rol, y que estén publicados y activos.
create policy pbi_reportes_select on public.pbi_reportes
  for select to authenticated
  using (
    org_id = (select private.org_id())
    and (
      (select private.has_permission('pbi.administrar'))
      or (
        publicado and activo
        and exists (
          select 1
          from public.pbi_permisos p
          left join public.roles r on r.id = p.rol_id
          where p.reporte_fk = pbi_reportes.id
            and (
              (p.tipo = 'usuario' and p.usuario_id = (select auth.uid()))
              or (p.tipo = 'rol' and r.clave = (select private.rol()))
            )
        )
      )
    )
  );

-- La configuración por reporte (publicar/ocultar) la hace el administrador.
create policy pbi_reportes_update on public.pbi_reportes
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('pbi.administrar')))
  with check (org_id = (select private.org_id()));

-- Permisos: administración completa por quien puede administrar Power BI.
create policy pbi_permisos_select on public.pbi_permisos
  for select to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('pbi.administrar')));
create policy pbi_permisos_write on public.pbi_permisos
  for all to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('pbi.administrar')))
  with check (org_id = (select private.org_id()) and (select private.has_permission('pbi.administrar')));

-- Bitácora de tokens: solo lectura para administradores.
create policy pbi_tokens_select on public.pbi_tokens_log
  for select to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('pbi.administrar')));

-- ============================================================================
-- RPC: guarda la configuración de Azure AD cifrando el secreto en Vault.
-- El secreto NUNCA se devuelve ni queda legible desde PostgREST.
-- ============================================================================
create or replace function public.guardar_config_pbi(
  p_tenant_id text,
  p_client_id text,
  p_secret    text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_org   uuid := private.org_id();
  v_ref   uuid;
  v_nom   text;
begin
  if v_org is null or not private.has_permission('pbi.administrar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select secreto_ref into v_ref from public.pbi_configuraciones where org_id = v_org;

  if p_secret is not null and length(trim(p_secret)) > 0 then
    v_nom := 'pbi_client_secret_' || v_org::text;
    if v_ref is null then
      v_ref := vault.create_secret(p_secret, v_nom, 'Client secret de Azure AD para Power BI');
    else
      perform vault.update_secret(v_ref, p_secret, v_nom, 'Client secret de Azure AD para Power BI');
    end if;
  end if;

  insert into public.pbi_configuraciones (org_id, tenant_id_ad, client_id, secreto_ref)
  values (v_org, trim(p_tenant_id), trim(p_client_id), v_ref)
  on conflict (org_id) do update set
    tenant_id_ad = excluded.tenant_id_ad,
    client_id    = excluded.client_id,
    secreto_ref  = coalesce(excluded.secreto_ref, public.pbi_configuraciones.secreto_ref);
end;
$fn$;

revoke execute on function public.guardar_config_pbi(text, text, text) from public, anon;
grant execute on function public.guardar_config_pbi(text, text, text) to authenticated;

-- ============================================================================
-- RPC interna: devuelve las credenciales descifradas para las Edge Functions.
-- SOLO service_role puede ejecutarla (nunca el navegador).
-- ============================================================================
create or replace function public.leer_config_pbi(p_org uuid)
returns table (tenant_id_ad text, client_id text, secreto text)
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  return query
  select c.tenant_id_ad, c.client_id, s.decrypted_secret
  from public.pbi_configuraciones c
  left join vault.decrypted_secrets s on s.id = c.secreto_ref
  where c.org_id = p_org and c.activa;
end;
$fn$;

revoke execute on function public.leer_config_pbi(uuid) from public, anon, authenticated;
grant execute on function public.leer_config_pbi(uuid) to service_role;
