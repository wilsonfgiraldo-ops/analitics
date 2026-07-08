-- ============================================================================
-- Migración 0008 — Datos: fuentes, datasets, campos, filas, ETL (Sprint 3)
-- Ver docs/03-modelo-de-datos.md §4, §7 y docs/06-modulo-integraciones-etl.md.
-- ============================================================================

-- --- fuentes_datos ----------------------------------------------------------
create table public.fuentes_datos (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizaciones(id) on delete cascade,
  tipo          text not null check (tipo in ('csv','excel','json','xml','api_rest','google_sheets','postgres','mysql','ftp','sftp','webhook')),
  nombre        text not null,
  configuracion jsonb not null default '{}',
  secreto_ref   uuid,
  estado        text not null default 'activa' check (estado in ('activa','pausada','error')),
  ultima_sync   timestamptz,
  creado_en     timestamptz not null default now()
);
create index fuentes_datos_org_idx on public.fuentes_datos (org_id);

-- --- conjuntos_datos (dataset) ---------------------------------------------
create table public.conjuntos_datos (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizaciones(id) on delete cascade,
  fuente_id    uuid references public.fuentes_datos(id) on delete set null,
  nombre       text not null check (length(trim(nombre)) > 0),
  descripcion  text,
  filas_count  bigint not null default 0,
  bytes_aprox  bigint not null default 0,
  creado_en    timestamptz not null default now(),
  unique (org_id, nombre)
);
create index conjuntos_datos_org_idx on public.conjuntos_datos (org_id);

-- --- campos_dataset (esquema tipado) ---------------------------------------
create table public.campos_dataset (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizaciones(id) on delete cascade,
  dataset_id   uuid not null references public.conjuntos_datos(id) on delete cascade,
  clave        text not null,
  etiqueta     text not null,
  tipo         text not null check (tipo in ('texto','numero','moneda','fecha','booleano','porcentaje')),
  es_metrica   boolean not null default false,
  es_dimension boolean not null default false,
  formato      jsonb not null default '{}',
  orden        int not null default 0,
  unique (dataset_id, clave)
);
create index campos_dataset_dataset_idx on public.campos_dataset (dataset_id);

-- --- datos.datos_filas (volumen, particionada por hash del org) ------------
create table datos.datos_filas (
  id          bigint generated always as identity,
  org_id      uuid not null,
  dataset_id  uuid not null,
  fila        jsonb not null,
  fecha_ref   date,
  hash_fila   text not null,
  creado_en   timestamptz not null default now(),
  primary key (org_id, dataset_id, id)
) partition by hash (org_id);

create table datos.datos_filas_p0 partition of datos.datos_filas for values with (modulus 8, remainder 0);
create table datos.datos_filas_p1 partition of datos.datos_filas for values with (modulus 8, remainder 1);
create table datos.datos_filas_p2 partition of datos.datos_filas for values with (modulus 8, remainder 2);
create table datos.datos_filas_p3 partition of datos.datos_filas for values with (modulus 8, remainder 3);
create table datos.datos_filas_p4 partition of datos.datos_filas for values with (modulus 8, remainder 4);
create table datos.datos_filas_p5 partition of datos.datos_filas for values with (modulus 8, remainder 5);
create table datos.datos_filas_p6 partition of datos.datos_filas for values with (modulus 8, remainder 6);
create table datos.datos_filas_p7 partition of datos.datos_filas for values with (modulus 8, remainder 7);

create index datos_filas_dataset_idx on datos.datos_filas (dataset_id, fecha_ref);
-- El índice único en una tabla particionada debe incluir la columna de
-- partición (org_id). dataset_id ya implica org_id, así que la deduplicación
-- por (dataset_id, hash_fila) se mantiene en la práctica.
create unique index datos_filas_dedup on datos.datos_filas (org_id, dataset_id, hash_fila);

-- --- ETL --------------------------------------------------------------------
create table public.etl_ejecuciones (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizaciones(id) on delete cascade,
  dataset_id     uuid not null references public.conjuntos_datos(id) on delete cascade,
  archivo_path   text not null,
  archivo_nombre text not null,
  modo           text not null default 'insertar' check (modo in ('insertar','upsert','reemplazar')),
  mapeo          jsonb not null default '[]',
  estado         text not null default 'en_cola'
                 check (estado in ('en_cola','procesando','completado','completado_con_errores','fallido','cancelado')),
  filas_leidas   int not null default 0,
  filas_validas  int not null default 0,
  filas_error    int not null default 0,
  filas_cargadas int not null default 0,
  resumen        jsonb not null default '{}',
  error          text,
  iniciado_en    timestamptz not null default now(),
  terminado_en   timestamptz
);
create index etl_ejecuciones_org_idx     on public.etl_ejecuciones (org_id);
create index etl_ejecuciones_dataset_idx on public.etl_ejecuciones (dataset_id);

create table public.etl_errores (
  id           bigint generated always as identity primary key,
  org_id       uuid not null references public.organizaciones(id) on delete cascade,
  ejecucion_id uuid not null references public.etl_ejecuciones(id) on delete cascade,
  numero_fila  int not null,
  campo        text,
  regla        text not null,
  valor        text,
  mensaje      text not null
);
create index etl_errores_ejecucion_idx on public.etl_errores (ejecucion_id);

-- Contador desnormalizado de filas del dataset (mantenido por el runner vía RPC).

-- --- Realtime: progreso de importación en vivo -----------------------------
alter publication supabase_realtime add table public.etl_ejecuciones;

-- --- Acceso del service_role al esquema datos (para el etl-runner) ----------
grant usage on schema datos to service_role;
grant select, insert, update, delete on all tables in schema datos to service_role;
alter default privileges in schema datos grant all on tables to service_role;
