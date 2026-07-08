-- ============================================================================
-- Seed — datos base que deben existir en todo entorno (local, staging, prod).
-- Se aplica con `supabase db reset`. IDEMPOTENTE (on conflict do nothing).
-- ============================================================================

-- --- Roles de sistema (org_id NULL) ----------------------------------------
insert into public.roles (clave, nombre, es_sistema) values
  ('propietario',   'Propietario',   true),
  ('administrador', 'Administrador', true),
  ('editor',        'Editor',        true),
  ('analista',      'Analista',      true),
  ('lector',        'Lector',        true)
on conflict (clave) where org_id is null do nothing;

-- --- Catálogo de permisos ---------------------------------------------------
insert into public.permisos (clave, modulo, descripcion) values
  ('organizacion.editar',   'administracion', 'Editar datos y configuración de la organización'),
  ('usuarios.gestionar',    'administracion', 'Crear, editar y suspender usuarios'),
  ('usuarios.invitar',      'administracion', 'Invitar usuarios a la organización'),
  ('roles.gestionar',       'administracion', 'Administrar roles y permisos'),
  ('empresas.gestionar',    'administracion', 'Administrar empresas y sucursales'),
  ('auditoria.ver',         'administracion', 'Ver la bitácora de auditoría'),
  ('facturacion.gestionar', 'administracion', 'Gestionar plan, pagos y facturación'),
  ('datos.ver',             'datos',          'Consultar datasets'),
  ('datos.importar',        'datos',          'Importar datos (ETL / carga masiva)'),
  ('fuentes.gestionar',     'datos',          'Administrar fuentes de datos'),
  ('integraciones.gestionar','datos',         'Administrar integraciones'),
  ('dashboards.ver',        'dashboards',     'Ver dashboards'),
  ('dashboards.crear',      'dashboards',     'Crear dashboards'),
  ('dashboards.editar',     'dashboards',     'Editar dashboards'),
  ('dashboards.eliminar',   'dashboards',     'Eliminar dashboards'),
  ('dashboards.compartir',  'dashboards',     'Compartir dashboards'),
  ('reportes.ver',          'reportes',       'Ver reportes'),
  ('reportes.crear',        'reportes',       'Crear reportes'),
  ('reportes.editar',       'reportes',       'Editar reportes'),
  ('reportes.eliminar',     'reportes',       'Eliminar reportes'),
  ('reportes.exportar',     'reportes',       'Exportar reportes (Excel/PDF/CSV)'),
  ('reportes.programar',    'reportes',       'Programar envíos automáticos de reportes'),
  ('pbi.ver',               'powerbi',        'Ver reportes de Power BI embebidos'),
  ('pbi.administrar',       'powerbi',        'Administrar la conexión y publicación de Power BI'),
  ('alertas.gestionar',     'alertas',        'Crear y administrar alertas'),
  ('ia.usar',               'ia',             'Usar funciones de inteligencia artificial')
on conflict (clave) do nothing;

-- --- Matriz rol → permisos --------------------------------------------------
-- Propietario: todos los permisos.
insert into public.rol_permisos (rol_id, permiso_id)
select r.id, p.id
from public.roles r cross join public.permisos p
where r.es_sistema and r.clave = 'propietario'
on conflict do nothing;

-- Administrador: todo excepto facturación.
insert into public.rol_permisos (rol_id, permiso_id)
select r.id, p.id
from public.roles r cross join public.permisos p
where r.es_sistema and r.clave = 'administrador'
  and p.clave <> 'facturacion.gestionar'
on conflict do nothing;

-- Editor / Analista / Lector: listas explícitas.
insert into public.rol_permisos (rol_id, permiso_id)
select r.id, p.id
from (values
  -- Editor
  ('editor','datos.ver'),('editor','datos.importar'),('editor','fuentes.gestionar'),
  ('editor','integraciones.gestionar'),
  ('editor','dashboards.ver'),('editor','dashboards.crear'),('editor','dashboards.editar'),
  ('editor','dashboards.eliminar'),('editor','dashboards.compartir'),
  ('editor','reportes.ver'),('editor','reportes.crear'),('editor','reportes.editar'),
  ('editor','reportes.eliminar'),('editor','reportes.exportar'),('editor','reportes.programar'),
  ('editor','pbi.ver'),('editor','alertas.gestionar'),('editor','ia.usar'),
  -- Analista
  ('analista','datos.ver'),
  ('analista','dashboards.ver'),('analista','dashboards.crear'),('analista','dashboards.editar'),
  ('analista','dashboards.compartir'),
  ('analista','reportes.ver'),('analista','reportes.crear'),('analista','reportes.editar'),
  ('analista','reportes.exportar'),('analista','reportes.programar'),
  ('analista','pbi.ver'),('analista','alertas.gestionar'),('analista','ia.usar'),
  -- Lector
  ('lector','datos.ver'),('lector','dashboards.ver'),('lector','reportes.ver'),
  ('lector','reportes.exportar'),('lector','pbi.ver'),('lector','ia.usar')
) as m(rol_clave, permiso_clave)
join public.roles r    on r.es_sistema and r.clave = m.rol_clave
join public.permisos p on p.clave = m.permiso_clave
on conflict do nothing;

do $$
begin
  raise notice 'Seed SOLTEC Analytics aplicado: % roles, % permisos.',
    (select count(*) from public.roles where es_sistema),
    (select count(*) from public.permisos);
end $$;
