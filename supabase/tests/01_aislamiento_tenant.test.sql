-- Prueba de aislamiento multi-tenant sobre `organizaciones`.
-- Verifica que las políticas RLS filtran por el claim org_id del JWT: un usuario
-- de un tenant nunca ve filas de otro. Ver docs/03-modelo-de-datos.md §10.
begin;
select plan(3);

-- Semilla: dos organizaciones (insertadas por el rol de test => bypass RLS).
insert into public.organizaciones (id, nombre, slug) values
  ('11111111-1111-1111-1111-111111111111', 'Org A', 'org-a'),
  ('22222222-2222-2222-2222-222222222222', 'Org B', 'org-b');

-- --- Contexto: usuario autenticado del tenant A ----------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","org_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select is(
  (select count(*)::int from public.organizaciones),
  1,
  'El usuario del tenant A solo ve una organización'
);

select is(
  (select slug from public.organizaciones),
  'org-a',
  'La organización visible es la del tenant A (no la B)'
);

-- --- Contexto: usuario autenticado del tenant B ----------------------------
set local "request.jwt.claims" =
  '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","org_id":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select is(
  (select slug from public.organizaciones),
  'org-b',
  'Al cambiar de contexto, el usuario del tenant B ve solo la suya'
);

reset role;
select * from finish();
rollback;
