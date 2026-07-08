# 03 — Modelo de Datos

PostgreSQL 15+ (Supabase). Nomenclatura `snake_case` en español. Todas las tablas de negocio llevan `org_id`, RLS activa, y auditoría por trigger.

## 1. Diagrama entidad-relación (visión general)

```
                        ┌──────────────┐
                        │ organizaciones│ (tenant)
                        └───┬───────┬──┘
          ┌─────────────────┤       ├──────────────────────┐
          ▼                 ▼       ▼                      ▼
     ┌─────────┐      ┌─────────┐ ┌────────────┐   ┌──────────────┐
     │ empresas │─┐   │membresias│ │suscripciones│──▶│    planes    │
     └─────────┘ │   └────┬────┘ └─────┬──────┘   └──────────────┘
          ▼      │        ▼            ▼
     ┌──────────┐│   ┌─────────┐  ┌─────────┐  ┌──────────────┐
     │sucursales││   │  roles  │  │ facturas │─▶│    pagos     │◀─ eventos_pago
     └──────────┘│   └────┬────┘  └─────────┘  └──────────────┘
                 │        ▼
                 │   ┌───────────┐
                 │   │rol_permisos│─▶ permisos
                 │   └───────────┘
   ┌─────────────┴───────────────────────────────────────────┐
   ▼                  ▼                  ▼                    ▼
┌────────────┐  ┌───────────┐  ┌──────────────┐  ┌────────────────┐
│fuentes_datos│─▶│etl_trabajos│  │  dashboards  │  │    reportes    │
└─────┬──────┘  └─────┬─────┘  └──────┬───────┘  └───────┬────────┘
      ▼               ▼               ▼                   ▼
┌──────────────┐ ┌────────────┐ ┌─────────┐   ┌─────────────────────┐
│conjuntos_datos│ │etl_ejecucio.│ │ widgets │   │reporte_programacion.│
└─────┬────────┘ └────────────┘ └─────────┘   │reporte_versiones    │
      ▼                                        │reporte_ejecuciones  │
┌────────────┐                                 └─────────────────────┘
│ datos_filas │ (esquema datos, particionada)
└────────────┘
   Power BI: pbi_configuraciones ─▶ pbi_workspaces ─▶ pbi_reportes / pbi_datasets ─▶ pbi_permisos, pbi_tokens_log
   Plataforma: notificaciones, alertas, objetivos_kpi, api_keys, webhooks_salientes, webhook_entregas,
               ayuda_categorias/articulos, branding, uso_recursos, trabajos_cola, ia_insights, ia_conversaciones
   Auditoría: auditoria.eventos_auditoria (particionada por mes)
```

## 2. Núcleo multi-tenant e identidad

```sql
-- Tenant raíz (quien contrata y paga)
create table organizaciones (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  slug          text not null unique,                  -- subdominio/URL amigable
  pais          char(2) not null default 'CO',
  moneda        char(3) not null default 'USD',
  zona_horaria  text not null default 'America/Bogota',
  estado        text not null default 'activa'
                check (estado in ('activa','suspendida','cancelada')),
  configuracion jsonb not null default '{}',           -- flags y ajustes por tenant
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

-- Razones sociales / unidades de negocio dentro del tenant
create table empresas (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizaciones(id) on delete cascade,
  nombre     text not null,
  nit        text,
  activa     boolean not null default true,
  creado_en  timestamptz not null default now()
);

create table sucursales (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizaciones(id) on delete cascade,
  empresa_id uuid not null references empresas(id) on delete cascade,
  nombre     text not null,
  ciudad     text,
  activa     boolean not null default true
);

-- Espejo de auth.users con datos de perfil (patrón estándar Supabase)
create table perfiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  nombre_completo text not null,
  avatar_url     text,
  idioma         text not null default 'es',
  ultimo_acceso  timestamptz,
  creado_en      timestamptz not null default now()
);

create table roles (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid references organizaciones(id) on delete cascade, -- null = rol de sistema
  clave       text not null,          -- 'propietario','administrador','editor','analista','lector'
  nombre      text not null,
  es_sistema  boolean not null default false,
  unique (org_id, clave)
);

create table permisos (
  id     serial primary key,
  clave  text not null unique,        -- 'dashboards.crear', 'reportes.exportar', 'pbi.administrar'…
  modulo text not null
);

create table rol_permisos (
  rol_id     uuid not null references roles(id) on delete cascade,
  permiso_id int  not null references permisos(id) on delete cascade,
  primary key (rol_id, permiso_id)
);

-- Usuario ↔ organización (un usuario puede pertenecer a varias)
create table membresias (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizaciones(id) on delete cascade,
  usuario_id   uuid not null references perfiles(id) on delete cascade,
  rol_id       uuid not null references roles(id),
  sucursales   uuid[] default null,   -- null = todas; restricción de datos por sucursal
  estado       text not null default 'activa' check (estado in ('invitada','activa','suspendida')),
  invitado_por uuid references perfiles(id),
  creado_en    timestamptz not null default now(),
  unique (org_id, usuario_id)
);
```

## 3. Planes, suscripciones y pagos (agnóstico de pasarela)

```sql
create table planes (
  id           text primary key,            -- 'starter','professional','business','enterprise'
  nombre       text not null,
  precio_mes   numeric(10,2) not null,
  precio_anio  numeric(10,2) not null,
  limites      jsonb not null,              -- {"usuarios":5,"dashboards":3,"fuentes":2,"storage_gb":1,...}
  publico      boolean not null default true,
  orden        int not null
);

create table suscripciones (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references organizaciones(id) on delete cascade,
  plan_id            text not null references planes(id),
  estado             text not null default 'trial'
     check (estado in ('trial','activa','morosa','suspendida','cancelada')),
  ciclo              text not null default 'mensual' check (ciclo in ('mensual','anual')),
  proveedor          text,                  -- 'stripe','mercadopago','wompi','paypal','epayco'
  id_externo         text,                  -- id de la suscripción en la pasarela
  trial_hasta        timestamptz,
  periodo_actual_fin timestamptz,
  cancelada_en       timestamptz,
  creado_en          timestamptz not null default now(),
  unique (org_id)                            -- una suscripción activa por tenant
);

create table facturas (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id),
  suscripcion_id uuid not null references suscripciones(id),
  numero      text not null unique,
  total       numeric(12,2) not null,
  moneda      char(3) not null,
  estado      text not null check (estado in ('pendiente','pagada','fallida','anulada')),
  periodo_ini date not null,
  periodo_fin date not null,
  pdf_url     text,
  creado_en   timestamptz not null default now()
);

create table pagos (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id),
  factura_id  uuid references facturas(id),
  proveedor   text not null,
  id_externo  text not null,
  monto       numeric(12,2) not null,
  moneda      char(3) not null,
  estado      text not null check (estado in ('aprobado','rechazado','pendiente','reembolsado')),
  creado_en   timestamptz not null default now(),
  unique (proveedor, id_externo)             -- idempotencia de webhooks
);

-- Log crudo de webhooks de pasarelas (debugging + reproceso)
create table eventos_pago (
  id          bigint generated always as identity primary key,
  proveedor   text not null,
  tipo_normalizado text,                     -- 'pago_aprobado','suscripcion_cancelada'…
  payload     jsonb not null,
  procesado   boolean not null default false,
  error       text,
  recibido_en timestamptz not null default now()
);

-- Medición de consumo (billing y límites)
create table uso_recursos (
  org_id     uuid not null references organizaciones(id) on delete cascade,
  periodo    date not null,                  -- primer día del mes
  recurso    text not null,                  -- 'usuarios','dashboards','storage_mb','api_requests','ia_consultas'…
  cantidad   bigint not null default 0,
  primary key (org_id, periodo, recurso)
);
```

## 4. Datos de clientes (fuentes, datasets, filas)

```sql
create table fuentes_datos (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organizaciones(id) on delete cascade,
  tipo          text not null check (tipo in
    ('csv','excel','json','xml','api_rest','google_sheets','postgres','mysql','ftp','sftp','webhook')),
  nombre        text not null,
  configuracion jsonb not null default '{}', -- config NO sensible (host, ruta, hoja…)
  secreto_ref   uuid,                        -- referencia a Supabase Vault (credenciales)
  estado        text not null default 'activa',
  ultima_sync   timestamptz,
  creado_en     timestamptz not null default now()
);

create table conjuntos_datos (              -- "dataset": tabla lógica del cliente
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizaciones(id) on delete cascade,
  fuente_id    uuid references fuentes_datos(id) on delete set null,
  nombre       text not null,
  descripcion  text,
  filas_count  bigint not null default 0,
  bytes_aprox  bigint not null default 0,
  creado_en    timestamptz not null default now(),
  unique (org_id, nombre)
);

create table campos_dataset (               -- esquema tipado del dataset
  id          uuid primary key default gen_random_uuid(),
  dataset_id  uuid not null references conjuntos_datos(id) on delete cascade,
  clave       text not null,                -- nombre del campo dentro del JSONB
  etiqueta    text not null,
  tipo        text not null check (tipo in ('texto','numero','moneda','fecha','booleano','porcentaje')),
  es_metrica  boolean not null default false,
  es_dimension boolean not null default false,
  formato     jsonb default '{}',
  unique (dataset_id, clave)
);

-- Esquema separado para el volumen
create schema if not exists datos;

create table datos.datos_filas (
  id          bigint generated always as identity,
  org_id      uuid not null,
  dataset_id  uuid not null,
  fila        jsonb not null,
  fecha_ref   date,                          -- extraída del campo fecha principal → filtros de tiempo
  hash_fila   text,                          -- deduplicación en cargas
  creado_en   timestamptz not null default now(),
  primary key (org_id, dataset_id, id)
) partition by hash (org_id);

-- 8 particiones hash desde el día 1 (rebalanceable después)
create table datos.datos_filas_p0 partition of datos.datos_filas
  for values with (modulus 8, remainder 0);
-- … p1..p7

create index on datos.datos_filas (dataset_id, fecha_ref);
create index on datos.datos_filas using gin (fila jsonb_path_ops);
create unique index datos_filas_dedup on datos.datos_filas (dataset_id, hash_fila);
```

## 5. Dashboards, widgets y reportes

```sql
create table dashboards (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizaciones(id) on delete cascade,
  nombre       text not null,
  descripcion  text,
  es_plantilla boolean not null default false,
  layout       jsonb not null default '[]',  -- grid: [{widget_id, x, y, w, h}]
  filtros_globales jsonb not null default '[]',
  creado_por   uuid references perfiles(id),
  publicado    boolean not null default false,
  creado_en    timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table widgets (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  dashboard_id uuid not null references dashboards(id) on delete cascade,
  tipo        text not null check (tipo in
    ('kpi','linea','barra','pastel','tabla','embudo','mapa','serie_tiempo','texto','powerbi')),
  titulo      text not null,
  consulta    jsonb not null,   -- AST: {dataset_id, metricas:[{campo,agg}], dimensiones:[], filtros:[], orden, limite}
  visual      jsonb not null default '{}',   -- colores, formato, metas, umbrales
  posicion    jsonb not null default '{}',
  creado_en   timestamptz not null default now()
);

create table dashboard_compartidos (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizaciones(id) on delete cascade,
  dashboard_id uuid not null references dashboards(id) on delete cascade,
  tipo         text not null check (tipo in ('usuario','rol','enlace_publico')),
  usuario_id   uuid references perfiles(id),
  rol_id       uuid references roles(id),
  token_publico text unique,                 -- para enlaces de solo lectura
  expira_en    timestamptz,
  solo_lectura boolean not null default true
);

create table reportes (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  nombre      text not null,
  definicion  jsonb not null,   -- columnas, agrupaciones, filtros, orden (mismo AST de consulta)
  version     int not null default 1,
  creado_por  uuid references perfiles(id),
  creado_en   timestamptz not null default now()
);

create table reporte_versiones (
  id         uuid primary key default gen_random_uuid(),
  reporte_id uuid not null references reportes(id) on delete cascade,
  version    int not null,
  definicion jsonb not null,
  creado_por uuid references perfiles(id),
  creado_en  timestamptz not null default now(),
  unique (reporte_id, version)
);

create table reporte_programaciones (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  reporte_id  uuid not null references reportes(id) on delete cascade,
  cron        text not null,                 -- '0 7 * * 1' (lunes 7am, tz del tenant)
  formato     text not null check (formato in ('excel','pdf','csv')),
  destinatarios jsonb not null,              -- {emails:[], usuarios:[], canales:[]}
  filtros     jsonb default '{}',
  activa      boolean not null default true,
  proxima_ejecucion timestamptz
);

create table reporte_ejecuciones (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null,
  reporte_id  uuid not null references reportes(id) on delete cascade,
  programacion_id uuid references reporte_programaciones(id) on delete set null,
  estado      text not null check (estado in ('en_cola','procesando','completado','fallido')),
  archivo_url text,
  error       text,
  filas       int,
  iniciado_en timestamptz not null default now(),
  terminado_en timestamptz
);
```

## 6. Power BI

```sql
create table pbi_configuraciones (           -- credenciales de Azure AD por tenant
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organizaciones(id) on delete cascade,
  tenant_id_ad  text not null,               -- Azure AD tenant
  client_id     text not null,
  secreto_ref   uuid not null,               -- client_secret en Vault
  modo_auth     text not null default 'service_principal'
                check (modo_auth in ('service_principal','master_user')),
  activa        boolean not null default true,
  unique (org_id)
);

create table pbi_workspaces (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizaciones(id) on delete cascade,
  workspace_id text not null,                -- GUID de Power BI
  nombre       text not null,
  sincronizado_en timestamptz,
  unique (org_id, workspace_id)
);

create table pbi_reportes (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizaciones(id) on delete cascade,
  workspace_fk uuid not null references pbi_workspaces(id) on delete cascade,
  report_id    text not null,
  dataset_id   text,
  nombre       text not null,
  embed_url    text not null,
  tipo         text not null default 'report' check (tipo in ('report','dashboard','tile')),
  configuracion jsonb not null default '{}', -- filtros fijos, página inicial, mostrar_paneles…
  activo       boolean not null default true,
  unique (org_id, report_id)
);

create table pbi_permisos (                  -- quién ve qué reporte, con qué identidad RLS
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  reporte_fk  uuid not null references pbi_reportes(id) on delete cascade,
  tipo        text not null check (tipo in ('usuario','rol')),
  usuario_id  uuid references perfiles(id),
  rol_id      uuid references roles(id),
  rls_roles   text[] default '{}',           -- roles RLS del dataset PBI
  rls_username_tpl text                       -- p.ej. '{{email}}' → EffectiveIdentity
);

create table pbi_tokens_log (
  id          bigint generated always as identity primary key,
  org_id      uuid not null,
  reporte_fk  uuid references pbi_reportes(id) on delete set null,
  usuario_id  uuid,
  expira_en   timestamptz not null,
  generado_en timestamptz not null default now()
);
```

## 7. ETL e integraciones

```sql
create table etl_trabajos (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizaciones(id) on delete cascade,
  fuente_id    uuid not null references fuentes_datos(id) on delete cascade,
  dataset_id   uuid not null references conjuntos_datos(id) on delete cascade,
  nombre       text not null,
  mapeo        jsonb not null,   -- [{origen:'Col A', destino:'ventas', tipo:'numero', transformacion:'…'}]
  validaciones jsonb not null default '[]',  -- reglas: requerido, rango, formato, catálogo
  homologaciones jsonb not null default '[]',-- [{campo, valor_origen, valor_destino}]
  modo         text not null default 'insertar' check (modo in ('insertar','upsert','reemplazar')),
  cron         text,                          -- null = manual
  activa       boolean not null default true,
  creado_en    timestamptz not null default now()
);

create table etl_ejecuciones (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null,
  trabajo_id   uuid not null references etl_trabajos(id) on delete cascade,
  estado       text not null default 'en_cola'
    check (estado in ('en_cola','extrayendo','validando','cargando','completado','completado_con_errores','fallido','cancelado')),
  filas_leidas int default 0, filas_validas int default 0,
  filas_error  int default 0, filas_cargadas int default 0,
  archivo_url  text,
  resumen      jsonb default '{}',
  iniciado_en  timestamptz not null default now(),
  terminado_en timestamptz
);

create table etl_errores (
  id           bigint generated always as identity primary key,
  ejecucion_id uuid not null references etl_ejecuciones(id) on delete cascade,
  numero_fila  int not null,
  campo        text,
  regla        text not null,
  valor        text,
  mensaje      text not null
);

create table api_keys (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  nombre      text not null,
  prefijo     text not null,                 -- 'sk_live_abc' visible
  hash_clave  text not null,                 -- SHA-256; la clave solo se muestra al crear
  permisos    text[] not null default '{lectura}',
  ultima_uso  timestamptz,
  expira_en   timestamptz,
  revocada_en timestamptz,
  creado_en   timestamptz not null default now()
);

create table webhooks_salientes (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  url         text not null,
  eventos     text[] not null,               -- 'etl.completado','alerta.disparada','reporte.generado'…
  secreto     text not null,                 -- firma HMAC-SHA256
  activo      boolean not null default true
);

create table webhook_entregas (
  id          bigint generated always as identity primary key,
  webhook_id  uuid not null references webhooks_salientes(id) on delete cascade,
  evento      text not null,
  payload     jsonb not null,
  intento     int not null default 1,
  status_http int,
  exitoso     boolean,
  proximo_reintento timestamptz,
  creado_en   timestamptz not null default now()
);
```

## 8. Plataforma: notificaciones, alertas, ayuda, branding, IA, cola

```sql
create table notificaciones (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  usuario_id  uuid references perfiles(id) on delete cascade,  -- null = toda la organización
  canal       text not null check (canal in ('in_app','email','sms','push','slack','teams','webhook')),
  tipo        text not null,                 -- 'alerta','reporte','sistema','facturacion','etl'
  titulo      text not null,
  cuerpo      text,
  datos       jsonb default '{}',
  estado      text not null default 'pendiente'
              check (estado in ('pendiente','enviada','fallida','leida')),
  error       text,
  creado_en   timestamptz not null default now(),
  leida_en    timestamptz
);

create table notificacion_preferencias (
  usuario_id uuid not null references perfiles(id) on delete cascade,
  org_id     uuid not null references organizaciones(id) on delete cascade,
  tipo       text not null,
  canales    text[] not null default '{in_app,email}',
  primary key (usuario_id, org_id, tipo)
);

create table alertas (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizaciones(id) on delete cascade,
  nombre      text not null,
  consulta    jsonb not null,                -- misma AST de widgets
  condicion   jsonb not null,                -- {operador:'<', umbral:1000, ventana:'dia'}
  frecuencia  text not null default '0 * * * *',
  canales     text[] not null default '{in_app,email}',
  destinatarios jsonb not null default '{}',
  activa      boolean not null default true,
  ultima_evaluacion timestamptz,
  ultima_disparada  timestamptz
);

create table objetivos_kpi (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizaciones(id) on delete cascade,
  nombre     text not null,
  consulta   jsonb not null,
  meta       numeric not null,
  periodo    text not null check (periodo in ('mensual','trimestral','anual')),
  responsable uuid references perfiles(id)
);

create table branding (
  org_id       uuid primary key references organizaciones(id) on delete cascade,
  logo_url     text,
  logo_oscuro_url text,
  favicon_url  text,
  color_primario  text default '#465fff',    -- se inyecta como --color-brand-500
  color_secundario text,
  dominio_personalizado text unique,         -- white-label (Business+)
  email_remitente text,                      -- para reportes programados
  css_extra    text                          -- solo Enterprise, sanitizado
);

create table ayuda_categorias (
  id     uuid primary key default gen_random_uuid(),
  padre_id uuid references ayuda_categorias(id),
  nombre text not null, slug text not null unique, orden int default 0,
  audiencia text not null default 'usuario' check (audiencia in ('usuario','administrador','desarrollador'))
);

create table ayuda_articulos (
  id           uuid primary key default gen_random_uuid(),
  categoria_id uuid not null references ayuda_categorias(id),
  titulo       text not null, slug text not null unique,
  contenido_md text not null,
  version      int not null default 1,
  publicado    boolean not null default false,
  contexto_ruta text,                        -- '/dashboards/constructor' → ayuda contextual
  video_url    text,
  busqueda     tsvector generated always as
               (to_tsvector('spanish', titulo || ' ' || contenido_md)) stored,
  actualizado_en timestamptz not null default now()
);
create index on ayuda_articulos using gin (busqueda);

create table ia_insights (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizaciones(id) on delete cascade,
  tipo       text not null check (tipo in ('resumen','anomalia','tendencia','prediccion','recomendacion')),
  origen     jsonb not null,                 -- {dashboard_id | dataset_id | alerta_id}
  contenido  text not null,
  datos      jsonb default '{}',
  utilidad   int,                            -- feedback 👍👎 del usuario
  creado_en  timestamptz not null default now()
);

create table ia_conversaciones (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizaciones(id) on delete cascade,
  usuario_id uuid not null references perfiles(id) on delete cascade,
  mensajes   jsonb not null default '[]',
  tokens_usados int not null default 0,
  creado_en  timestamptz not null default now()
);

-- Cola de trabajos genérica (exportes, notificaciones, ETL, IA batch)
create table trabajos_cola (
  id          bigint generated always as identity primary key,
  tipo        text not null,                 -- 'exportar_reporte','enviar_notificacion','etl','refrescar_mv'
  org_id      uuid,
  payload     jsonb not null,
  estado      text not null default 'pendiente'
              check (estado in ('pendiente','procesando','completado','fallido')),
  intentos    int not null default 0,
  max_intentos int not null default 3,
  disponible_en timestamptz not null default now(),
  procesado_en timestamptz
);
create index on trabajos_cola (estado, disponible_en) where estado = 'pendiente';
```

## 9. Auditoría

```sql
create schema if not exists auditoria;

create table auditoria.eventos_auditoria (
  id          bigint generated always as identity,
  org_id      uuid,
  usuario_id  uuid,
  accion      text not null,       -- 'crear','actualizar','eliminar','acceso','login','exportar','embed_pbi'
  tabla       text,
  registro_id text,
  antes       jsonb,
  despues     jsonb,
  ip          inet,
  user_agent  text,
  creado_en   timestamptz not null default now(),
  primary key (id, creado_en)
) partition by range (creado_en);
-- Particiones mensuales creadas por pg_cron; retención según plan (30d/90d/1a)

-- Trigger genérico aplicado a toda tabla de negocio
create or replace function auditoria.registrar() returns trigger
language plpgsql security definer as $$
begin
  insert into auditoria.eventos_auditoria
    (org_id, usuario_id, accion, tabla, registro_id, antes, despues, ip)
  values (
    coalesce(new.org_id, old.org_id),
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(new.id::text, old.id::text),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end,
    inet(current_setting('request.headers', true)::jsonb->>'x-forwarded-for')
  );
  return coalesce(new, old);
end $$;

-- Ejemplo de aplicación:
create trigger trg_auditoria after insert or update or delete
  on dashboards for each row execute function auditoria.registrar();
```

## 10. Políticas RLS (patrón)

```sql
-- Funciones auxiliares (estables, cacheadas por statement)
create or replace function auth.org_id() returns uuid
language sql stable as
$$ select nullif(auth.jwt()->>'org_id','')::uuid $$;

create or replace function auth.tiene_permiso(p text) returns boolean
language sql stable as
$$ select coalesce((auth.jwt()->'permisos') ? p, false) $$;

-- Patrón estándar para toda tabla de negocio:
alter table dashboards enable row level security;

create policy sel_dashboards on dashboards for select
  using (org_id = auth.org_id());

create policy ins_dashboards on dashboards for insert
  with check (org_id = auth.org_id() and auth.tiene_permiso('dashboards.crear'));

create policy upd_dashboards on dashboards for update
  using (org_id = auth.org_id() and auth.tiene_permiso('dashboards.editar'))
  with check (org_id = auth.org_id());

create policy del_dashboards on dashboards for delete
  using (org_id = auth.org_id() and auth.tiene_permiso('dashboards.eliminar'));

-- Tablas sensibles (pbi_configuraciones, api_keys, suscripciones):
-- sin política de INSERT/UPDATE para usuarios → solo service_role vía Edge Functions.
-- datos.datos_filas: sin acceso PostgREST directo; solo la función datos.consultar_dataset()
-- (security definer) que valida el AST y aplica org_id + límites + timeout.
```

**Reglas obligatorias:**
1. Toda tabla nueva nace con RLS habilitada y las 4 políticas; un test de CI (`tests/rls.spec.sql`) falla si existe tabla en `public` sin RLS.
2. `service_role` solo se usa en Edge Functions; jamás llega al navegador.
3. Los claims del JWT (`org_id`, `rol`, `permisos`) se emiten en el Custom Access Token Hook leyendo `membresias` + `rol_permisos`; al cambiar el rol se revocan las sesiones del usuario.

## 11. Índices, rendimiento y escalabilidad

- **Índice compuesto `(org_id, …)` en toda tabla de negocio**: RLS filtra siempre por `org_id`; sin ese prefijo, cada política escanea la tabla completa.
- `datos_filas`: GIN `jsonb_path_ops` para filtros ad-hoc + índices por expresión creados automáticamente cuando un campo se usa en >N widgets (job de optimización).
- **Vistas materializadas por widget caliente:** `mv_widget_{id}` generadas por el motor de consultas cuando un widget supera umbral de uso; refrescadas por pg_cron o al terminar una carga ETL del dataset fuente.
- `statement_timeout = 15s` para el rol de PostgREST; `work_mem` acotado.
- Contadores desnormalizados (`filas_count`, `bytes_aprox`) mantenidos por trigger para no contar en caliente.
- Retención automática: job mensual que elimina particiones de auditoría vencidas según plan y purga `webhook_entregas`/`eventos_pago` > 6 meses.
