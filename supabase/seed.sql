-- ============================================================================
-- Seed — datos base que deben existir en todo entorno (local, staging, prod).
-- Se aplica con `supabase db reset`. Debe ser IDEMPOTENTE.
--
-- Los catálogos reales (roles de sistema, permisos, matriz rol×permiso, planes)
-- se llenan en los sprints que crean sus tablas (Sprint 1 y Sprint 6). Este
-- archivo queda como punto único de siembra y se irá completando.
-- ============================================================================

-- (Sprint 1) insert into roles ... -- Propietario, Administrador, Editor, Analista, Lector
-- (Sprint 1) insert into permisos ... -- dashboards.crear, reportes.exportar, pbi.administrar, ...
-- (Sprint 6) insert into planes ...   -- starter, professional, business, enterprise

-- Placeholder verificable: confirma que el seed corre sin error.
do $$
begin
  raise notice 'Seed SOLTEC Analytics aplicado (fundaciones).';
end $$;
