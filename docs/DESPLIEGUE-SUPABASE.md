# Despliegue en Supabase (nube)

Proyecto: **analitics** — ref `ovxxrihrzklnwtatrfem` · URL `https://ovxxrihrzklnwtatrfem.supabase.co`

> ⚠️ Estos pasos los ejecuta **el usuario** desde una terminal con el CLI de Supabase
> instalado y sesión iniciada. Claude Code no aplica migraciones a la nube: no tiene
> las credenciales del proyecto (token de acceso ni contraseña de la base).

## 1. Requisitos (una vez)

```bash
# Instalar el CLI de Supabase (nativo recomendado)
#   Windows (scoop):  scoop install supabase
#   o vía npm:        ya está como devDependency → usa `npx supabase ...`

supabase login            # abre el navegador y guarda tu token de acceso
```

## 2. Enlazar el repo con el proyecto de la nube (una vez)

```bash
npm run db:link           # supabase link --project-ref ovxxrihrzklnwtatrfem
# Pedirá la contraseña de la base de datos (Dashboard → Project Settings → Database).
```

## 3. Aplicar migraciones + seed a la nube

```bash
npm run db:push           # aplica supabase/migrations/* en orden
supabase db push --include-seed   # si además quieres correr seed.sql (roles/permisos)
```

Esto crea el esquema completo (Sprints 0–2): identidad, RLS, hook de token,
administración, auditoría.

## 4. Activar el Custom Access Token Hook en la nube

El hook está declarado en `supabase/config.toml`, pero en la nube debe habilitarse
también desde el Dashboard:

- **Authentication → Hooks → Custom Access Token** → habilitar → seleccionar
  `private.custom_access_token_hook`.

Sin esto, el JWT no llevará `org_id/rol/permisos` y las políticas RLS no verán la
organización activa.

## 5. Configurar Auth (OAuth + correos)

- **Authentication → URL Configuration**: Site URL = tu dominio de Vercel (y
  `http://localhost:5173` para desarrollo).
- **Authentication → Providers**: habilitar Google y Microsoft (Azure) con sus
  client id/secret.
- **Authentication → Emails**: dominio remitente (o usa Resend vía la Edge Function).

## 6. Desplegar Edge Functions y sus secretos

```bash
supabase secrets set RESEND_API_KEY=... RESEND_FROM="SOLTEC Analytics <no-reply@tu-dominio>"
npm run functions:deploy          # despliega health, enviar-email, etc.
```

## 7. Variables del frontend (Vercel / .env local)

```env
VITE_SUPABASE_URL=https://ovxxrihrzklnwtatrfem.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key del Dashboard → Project Settings → API>
VITE_APP_ENV=staging
```

## Autenticar el MCP de Supabase (opcional, para Claude Code)

En una terminal interactiva:

```bash
claude
/mcp        # seleccionar "supabase" → Authenticate
```

Mientras no se autentique, Claude Code no puede leer/operar el proyecto por MCP.
