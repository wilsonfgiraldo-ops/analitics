-- ============================================================================
-- Migración 0011 — Motor de consultas: consultar_dataset (Sprint 4)
-- Recibe un AST estructurado (no SQL) y construye una consulta de agregación
-- SEGURA sobre datos.datos_filas: cada campo se valida contra el esquema del
-- dataset (whitelist) y los valores se escapan con format()/quote_literal.
-- NUNCA se ejecuta SQL provisto por el usuario. Ver docs/04 §B y docs/09 §A03.
-- ============================================================================

-- Cast numérico seguro: devuelve numeric o null si el texto no es numérico.
create or replace function private.a_numero(t text)
returns numeric language sql immutable set search_path = '' as $$
  select case when t ~ '^-?[0-9]+(\.[0-9]+)?$' then t::numeric end;
$$;

-- Cast de fecha seguro (ISO yyyy-mm-dd).
create or replace function private.a_fecha(t text)
returns date language sql immutable set search_path = '' as $$
  select case when t ~ '^\d{4}-\d{2}-\d{2}' then substring(t for 10)::date end;
$$;

create or replace function public.consultar_dataset(p_consulta jsonb)
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org      uuid := private.org_id();
  v_dataset  uuid := (p_consulta->>'dataset_id')::uuid;
  v_campos   jsonb;                    -- { clave: tipo }
  v_item     jsonb;
  v_clave    text;
  v_tipo     text;
  v_agg      text;
  v_alias    text;
  v_op       text;
  v_valor    text;
  v_sym      text;
  v_expr     text;
  v_sel      text[] := '{}';
  v_grp      text[] := '{}';
  v_out      text[] := '{}';           -- nombres de columnas de salida (para validar orden)
  v_where    text := '';
  v_order    text := '';
  v_ndim     int := 0;
  v_nmet     int := 0;
  v_limit    int := least(greatest(coalesce((p_consulta->>'limite')::int, 1000), 1), 10000);
  v_sql      text;
begin
  if v_org is null or not private.has_permission('datos.ver') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not exists (select 1 from public.conjuntos_datos where id = v_dataset and org_id = v_org) then
    raise exception 'Dataset inexistente' using errcode = '22023';
  end if;
  perform set_config('statement_timeout', '15000', true);  -- 15s por consulta

  select coalesce(jsonb_object_agg(clave, tipo), '{}'::jsonb) into v_campos
  from public.campos_dataset where dataset_id = v_dataset;

  -- Dimensiones (máx. 2)
  for v_clave in
    select value from jsonb_array_elements_text(coalesce(p_consulta->'dimensiones', '[]'::jsonb))
  loop
    if not (v_campos ? v_clave) then
      raise exception 'Campo desconocido: %', v_clave using errcode = '22023';
    end if;
    v_ndim := v_ndim + 1;
    if v_ndim > 2 then raise exception 'Máximo 2 dimensiones' using errcode = '22023'; end if;
    v_sel := v_sel || format('(fila->>%L) as %I', v_clave, v_clave);
    v_grp := v_grp || format('(fila->>%L)', v_clave);
    v_out := v_out || v_clave;
  end loop;

  -- Métricas (al menos 1)
  for v_item in
    select value from jsonb_array_elements(coalesce(p_consulta->'metricas', '[]'::jsonb))
  loop
    v_clave := v_item->>'campo';
    v_agg   := lower(coalesce(v_item->>'agg', 'sum'));
    v_alias := coalesce(nullif(v_item->>'alias', ''), v_agg || '_' || coalesce(v_clave, 'x'));
    if v_agg <> 'count' and not (v_campos ? coalesce(v_clave, '')) then
      raise exception 'Campo desconocido: %', v_clave using errcode = '22023';
    end if;
    if v_agg = 'count' then
      v_expr := 'count(*)';
    elsif v_agg = 'count_distinct' then
      v_expr := format('count(distinct (fila->>%L))', v_clave);
    elsif v_agg in ('sum', 'avg', 'min', 'max') then
      v_expr := format('%s(private.a_numero(fila->>%L))', v_agg, v_clave);
    else
      raise exception 'Agregación inválida: %', v_agg using errcode = '22023';
    end if;
    v_sel := v_sel || format('%s as %I', v_expr, v_alias);
    v_out := v_out || v_alias;
    v_nmet := v_nmet + 1;
  end loop;

  if v_nmet = 0 then
    raise exception 'La consulta requiere al menos una métrica' using errcode = '22023';
  end if;

  -- Filtros
  for v_item in
    select value from jsonb_array_elements(coalesce(p_consulta->'filtros', '[]'::jsonb))
  loop
    v_clave := v_item->>'campo';
    v_op    := lower(coalesce(v_item->>'op', 'eq'));
    v_valor := v_item->>'valor';
    if not (v_campos ? coalesce(v_clave, '')) then
      raise exception 'Campo desconocido: %', v_clave using errcode = '22023';
    end if;
    v_tipo := v_campos->>v_clave;
    if v_op = 'eq' then
      v_expr := format('(fila->>%L) = %L', v_clave, v_valor);
    elsif v_op = 'neq' then
      v_expr := format('(fila->>%L) is distinct from %L', v_clave, v_valor);
    elsif v_op = 'contiene' then
      v_expr := format('(fila->>%L) ilike %L', v_clave, '%' || coalesce(v_valor, '') || '%');
    elsif v_op in ('gt', 'gte', 'lt', 'lte') then
      v_sym := case v_op when 'gt' then '>' when 'gte' then '>=' when 'lt' then '<' else '<=' end;
      if v_tipo in ('numero', 'moneda', 'porcentaje') then
        v_expr := format('private.a_numero(fila->>%L) %s %L::numeric', v_clave, v_sym, v_valor);
      elsif v_tipo = 'fecha' then
        v_expr := format('private.a_fecha(fila->>%L) %s %L::date', v_clave, v_sym, v_valor);
      else
        v_expr := format('(fila->>%L) %s %L', v_clave, v_sym, v_valor);
      end if;
    else
      raise exception 'Operador inválido: %', v_op using errcode = '22023';
    end if;
    v_where := v_where || ' and ' || v_expr;
  end loop;

  -- Orden (solo por una columna de salida)
  if jsonb_typeof(p_consulta->'orden') = 'object' then
    v_clave := p_consulta->'orden'->>'campo';
    if v_clave = any (v_out) then
      v_order := format(' order by %I %s', v_clave,
        case when lower(coalesce(p_consulta->'orden'->>'dir', 'asc')) = 'desc' then 'desc' else 'asc' end);
    end if;
  end if;

  v_sql := 'select to_jsonb(t) from (select ' || array_to_string(v_sel, ', ') ||
           ' from datos.datos_filas where org_id = ' || quote_literal(v_org::text) ||
           ' and dataset_id = ' || quote_literal(v_dataset::text) ||
           v_where ||
           case when v_ndim > 0 then ' group by ' || array_to_string(v_grp, ', ') else '' end ||
           v_order ||
           ' limit ' || v_limit::text || ') t';

  return query execute v_sql;
end;
$$;

revoke execute on function public.consultar_dataset(jsonb) from public, anon;
grant execute on function public.consultar_dataset(jsonb) to authenticated;
