-- Prueba estructural: NINGUNA tabla del esquema public puede existir sin RLS.
-- Es el guardián que hace fallar cualquier PR que añada una tabla de negocio
-- sin política de aislamiento. Ver docs/09-seguridad.md §9.
begin;
select plan(1);

select is(
  (
    select count(*)::int
    from pg_tables t
    where t.schemaname = 'public'
      and not exists (
        select 1
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = t.tablename
          and c.relrowsecurity
      )
  ),
  0,
  'Toda tabla del esquema public tiene RLS habilitada'
);

select * from finish();
rollback;
