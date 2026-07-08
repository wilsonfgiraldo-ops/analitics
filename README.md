# SOLTEC Analytics

Plataforma SaaS multi-tenant de inteligencia de negocios, analítica y consolidación de información. Genérica y adaptable a cualquier industria.

- **Especificación de producto y arquitectura:** [`docs/`](docs/README.md) (empieza por el índice).
- **Plan de construcción:** [`docs/12-plan-implementacion-mvp.md`](docs/12-plan-implementacion-mvp.md).
- **Guía para trabajar en el repo (Claude Code):** [`CLAUDE.md`](CLAUDE.md).

## Stack

| Capa | Tecnología |
|------|-----------|
| Frontend | React 19 · TypeScript · Vite · TailAdmin Pro · Tailwind CSS v4 |
| Estado | TanStack Query (servidor) · Zustand (UI) |
| Backend | Supabase — PostgreSQL 15 · Auth · RLS · Storage · Realtime · Edge Functions (Deno) |
| Infra | Vercel · GitHub Actions · Resend · Docker (local) |
| Pagos | Capa multi-pasarela (Stripe en MVP; Wompi/Mercado Pago/PayPal/ePayco después) |

## Requisitos

- Node.js 20+ (recomendado 22)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (instalación nativa recomendada; también disponible como devDependency)
- Docker Desktop (para el stack Supabase local)

## Puesta en marcha local

```bash
# 1. Dependencias
npm install            # usa --legacy-peer-deps si hay errores de peer-deps

# 2. Backend local (PostgreSQL + Auth + Storage + Edge Functions en Docker)
npm run db:start       # imprime la API URL y la anon key

# 3. Variables de entorno
cp .env.example .env   # pega la URL y la anon key que imprimió db:start

# 4. Frontend
npm run dev            # http://localhost:5173
```

Supabase Studio local queda en http://localhost:54323 y el buzón de correo de prueba (Inbucket) en http://localhost:54324.

## Scripts

| Script | Qué hace |
|--------|----------|
| `npm run dev` | Servidor de desarrollo Vite |
| `npm run build` | `tsc -b && vite build` — **type-check** + bundle (no hay dev type-check) |
| `npm run lint` | ESLint |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run db:start` / `db:stop` | Levanta / detiene el stack Supabase local |
| `npm run db:reset` | Reaplica migraciones + `seed.sql` desde cero |
| `npm run db:diff` | Genera una migración a partir de cambios del esquema |
| `npm run db:lint` | Linter del esquema SQL |
| `npm run functions:serve` | Sirve las Edge Functions localmente |

## Estructura

```
src/
├── app/            # composición: providers (router y guards en Sprint 1)
├── features/       # módulos de negocio (ver src/features/README.md)
├── components/     # ui/ = design system TailAdmin; pages/ demo = catálogo de referencia
├── lib/            # supabaseClient, queryClient, i18n, env, result
├── context/        # ThemeContext, SidebarContext (+ TenantContext en Sprint 1)
├── layout/         # AppLayout, AppSidebar
supabase/
├── migrations/     # esquema versionado (única vía de cambios de BD)
├── functions/      # Edge Functions (Deno) + _shared/
└── seed.sql        # datos base idempotentes
tests/
├── rls/            # aislamiento multi-tenant (pgTAP) — Sprint 1
└── e2e/            # Playwright — Sprint 4
```

## Flujo de trabajo

- Cambios de base de datos **solo** por archivos en `supabase/migrations/` (nunca a mano en un entorno). Genera migraciones con `npm run db:diff`.
- Todo código nuevo nace en `src/features/`; las páginas demo de TailAdmin no se editan, se usan como referencia visual.
- Ramas por trabajo → PR contra `main`; CI (lint, build, test, migraciones) debe pasar en verde.
