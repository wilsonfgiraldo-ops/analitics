-- ============================================================================
-- Migración 0000 — Fundaciones (Sprint 0)
-- Extensiones y esquemas base. Las tablas de identidad, datos y auditoría se
-- crean en sprints posteriores (ver docs/12-plan-implementacion-mvp.md).
-- ============================================================================

-- --- Extensiones -----------------------------------------------------------
-- Se instalan en el esquema `extensions` (convención Supabase) para no
-- contaminar `public`.
create extension if not exists pgcrypto with schema extensions;   -- gen_random_uuid, crypto
create extension if not exists pg_trgm  with schema extensions;   -- búsqueda por similitud
create extension if not exists unaccent with schema extensions;   -- búsqueda sin tildes
-- pgvector (búsqueda semántica de ayuda/IA) y pg_cron (programaciones) se
-- habilitan en los sprints que los introducen (V1/V2), no antes.

-- --- Esquemas de negocio ---------------------------------------------------
-- `datos`     : volumen de datos de los clientes (particionado). Se accede SOLO
--               vía funciones security-definer, nunca por PostgREST directo.
-- `auditoria` : bitácora inmutable (particionada por mes).
create schema if not exists datos;
create schema if not exists auditoria;

comment on schema datos is
  'Datos de negocio de los tenants. Acceso exclusivamente vía funciones seguras (security definer); no expuesto por PostgREST.';
comment on schema auditoria is
  'Bitácora inmutable de cambios/accesos. Solo escritura por trigger; lectura por RLS con permiso auditoria.ver.';

-- --- Aislamiento por defecto ------------------------------------------------
-- Los roles de PostgREST no deben poder tocar estos esquemas directamente.
-- El acceso se concede de forma granular (funciones/tablas) en cada sprint.
revoke all on schema datos     from anon, authenticated;
revoke all on schema auditoria from anon, authenticated;

-- El rol `authenticated` podrá EJECUTAR las funciones seguras que se creen más
-- adelante; por ahora solo se le permite resolver nombres dentro del esquema.
grant usage on schema datos     to authenticated;
grant usage on schema auditoria to authenticated;
