-- ============================================================================
-- Migración 0009 — Datos: RLS, Storage y RPCs de importación (Sprint 3)
-- ============================================================================

alter table public.fuentes_datos   enable row level security;
alter table public.conjuntos_datos enable row level security;
alter table public.campos_dataset  enable row level security;
alter table public.etl_ejecuciones enable row level security;
alter table public.etl_errores     enable row level security;
alter table datos.datos_filas       enable row level security; -- sin políticas: solo service_role/definer

-- fuentes_datos
create policy fuentes_select on public.fuentes_datos
  for select to authenticated using (org_id = (select private.org_id()));
create policy fuentes_insert on public.fuentes_datos
  for insert to authenticated
  with check (org_id = (select private.org_id()) and (select private.has_permission('fuentes.gestionar')));
create policy fuentes_update on public.fuentes_datos
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('fuentes.gestionar')))
  with check (org_id = (select private.org_id()));
create policy fuentes_delete on public.fuentes_datos
  for delete to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('fuentes.gestionar')));

-- conjuntos_datos: lectura para todo el tenant; escritura con datos.importar; borrado con fuentes.gestionar.
create policy datasets_select on public.conjuntos_datos
  for select to authenticated using (org_id = (select private.org_id()));
create policy datasets_insert on public.conjuntos_datos
  for insert to authenticated
  with check (org_id = (select private.org_id()) and (select private.has_permission('datos.importar')));
create policy datasets_update on public.conjuntos_datos
  for update to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('datos.importar')))
  with check (org_id = (select private.org_id()));
create policy datasets_delete on public.conjuntos_datos
  for delete to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('fuentes.gestionar')));

-- campos_dataset
create policy campos_select on public.campos_dataset
  for select to authenticated using (org_id = (select private.org_id()));
create policy campos_write on public.campos_dataset
  for all to authenticated
  using (org_id = (select private.org_id()) and (select private.has_permission('datos.importar')))
  with check (org_id = (select private.org_id()) and (select private.has_permission('datos.importar')));

-- etl_ejecuciones / etl_errores: solo lectura del tenant (escritura vía RPC/servicio).
create policy etl_ejec_select on public.etl_ejecuciones
  for select to authenticated using (org_id = (select private.org_id()));
create policy etl_err_select on public.etl_errores
  for select to authenticated using (org_id = (select private.org_id()));

-- ============================================================================
-- Storage: bucket privado de importaciones, carpetas por organización.
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('importaciones', 'importaciones', false, 209715200)  -- 200 MB
on conflict (id) do nothing;

create policy importaciones_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'importaciones'
    and (storage.foldername(name))[1] = (select private.org_id())::text
    and (select private.has_permission('datos.importar'))
  );
create policy importaciones_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'importaciones'
    and (storage.foldername(name))[1] = (select private.org_id())::text
  );
create policy importaciones_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'importaciones'
    and (storage.foldername(name))[1] = (select private.org_id())::text
    and (select private.has_permission('datos.importar'))
  );

-- ============================================================================
-- RPCs
-- ============================================================================

-- Crea un dataset vacío.
create or replace function public.crear_dataset(p_nombre text, p_descripcion text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
  v_id  uuid;
begin
  if v_org is null or not private.has_permission('datos.importar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  insert into public.conjuntos_datos (org_id, nombre, descripcion)
  values (v_org, trim(p_nombre), p_descripcion)
  returning id into v_id;
  return v_id;
end;
$$;

-- Registra una importación (crea/actualiza campos desde el mapeo) y la deja en cola.
create or replace function public.iniciar_importacion(
  p_dataset uuid,
  p_path    text,
  p_nombre  text,
  p_modo    text,
  p_mapeo   jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.org_id();
  v_ejec  uuid;
  v_campo jsonb;
begin
  if v_org is null or not private.has_permission('datos.importar') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not exists (select 1 from public.conjuntos_datos where id = p_dataset and org_id = v_org) then
    raise exception 'Dataset inexistente' using errcode = '22023';
  end if;

  for v_campo in select * from jsonb_array_elements(p_mapeo) loop
    if coalesce(v_campo->>'clave','') <> '' then
      insert into public.campos_dataset
        (org_id, dataset_id, clave, etiqueta, tipo, es_metrica, es_dimension, orden)
      values (
        v_org, p_dataset, v_campo->>'clave',
        coalesce(nullif(v_campo->>'etiqueta',''), v_campo->>'clave'),
        coalesce(nullif(v_campo->>'tipo',''), 'texto'),
        coalesce((v_campo->>'es_metrica')::boolean, false),
        coalesce((v_campo->>'es_dimension')::boolean, false),
        coalesce((v_campo->>'orden')::int, 0)
      )
      on conflict (dataset_id, clave) do update set
        etiqueta = excluded.etiqueta, tipo = excluded.tipo,
        es_metrica = excluded.es_metrica, es_dimension = excluded.es_dimension;
    end if;
  end loop;

  insert into public.etl_ejecuciones (org_id, dataset_id, archivo_path, archivo_nombre, modo, mapeo)
  values (v_org, p_dataset, p_path, p_nombre, coalesce(nullif(p_modo,''), 'insertar'), p_mapeo)
  returning id into v_ejec;
  return v_ejec;
end;
$$;

-- Muestra filas de un dataset (para la vista de detalle).
create or replace function public.muestra_dataset(p_dataset uuid, p_limite int default 50)
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
begin
  if v_org is null or not private.has_permission('datos.ver') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
    select f.fila from datos.datos_filas f
    where f.dataset_id = p_dataset and f.org_id = v_org
    order by f.id desc
    limit least(greatest(p_limite, 1), 500);
end;
$$;

revoke execute on function public.crear_dataset(text, text) from public, anon;
revoke execute on function public.iniciar_importacion(uuid, text, text, text, jsonb) from public, anon;
revoke execute on function public.muestra_dataset(uuid, int) from public, anon;
grant execute on function public.crear_dataset(text, text) to authenticated;
grant execute on function public.iniciar_importacion(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.muestra_dataset(uuid, int) to authenticated;

-- ============================================================================
-- RPCs internas del etl-runner (solo service_role). El esquema `datos` no se
-- expone por PostgREST, así que la carga pasa por estas funciones definer.
-- ============================================================================
create or replace function public.cargar_filas(p_filas jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare v_n int;
begin
  insert into datos.datos_filas (org_id, dataset_id, fila, fecha_ref, hash_fila)
  select (x->>'org_id')::uuid, (x->>'dataset_id')::uuid, x->'fila',
         nullif(x->>'fecha_ref','')::date, x->>'hash_fila'
  from jsonb_array_elements(p_filas) as x
  on conflict (org_id, dataset_id, hash_fila) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

create or replace function public.recontar_dataset(p_dataset uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v_n bigint;
begin
  select count(*) into v_n from datos.datos_filas where dataset_id = p_dataset;
  update public.conjuntos_datos set filas_count = v_n where id = p_dataset;
  return v_n;
end;
$$;

revoke execute on function public.cargar_filas(jsonb) from public, anon, authenticated;
revoke execute on function public.recontar_dataset(uuid) from public, anon, authenticated;
grant execute on function public.cargar_filas(jsonb) to service_role;
grant execute on function public.recontar_dataset(uuid) to service_role;
