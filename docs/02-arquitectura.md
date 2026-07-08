# 02 — Arquitectura

## 1. Arquitectura general

```
┌─────────────────────────────────────────────────────────────────────┐
│                            USUARIOS                                  │
│   Navegador (SPA React/TailAdmin) · API pública · Webhooks entrantes │
└──────────────┬────────────────────────────┬─────────────────────────┘
               │ HTTPS                      │ HTTPS
┌──────────────▼──────────────┐  ┌──────────▼──────────────────────────┐
│           VERCEL            │  │              SUPABASE                │
│  - SPA estática (Vite)      │  │  - PostgreSQL 15 (+ RLS multi-tenant)│
│  - Edge Network / CDN       │  │  - Auth (OAuth, Magic Link, MFA)     │
│  - Preview deployments      │  │  - PostgREST (API CRUD auto)         │
└─────────────────────────────┘  │  - Edge Functions (Deno):            │
                                 │      api-v1 (API pública)            │
┌─────────────────────────────┐  │      pagos-webhooks (multi-gateway)  │
│      SERVICIOS EXTERNOS      │  │      pbi-token-service               │
│  - Pasarelas (Stripe, MP,   │◄─┤      etl-runner                      │
│    Wompi, PayPal, ePayco)   │  │      report-scheduler / exporter     │
│  - Power BI (Azure AD)      │◄─┤      ia-service                      │
│  - Resend (email)           │◄─┤      notificaciones-dispatcher       │
│  - Claude API (IA)          │◄─┤  - Storage (archivos, exportes)      │
│  - Slack / Teams / SMS      │◄─┤  - Realtime (notificaciones in-app)  │
└─────────────────────────────┘  │  - pg_cron (programaciones)          │
                                 └──────────────────────────────────────┘
```

**Decisiones y su justificación:**

| Decisión | Justificación |
|---|---|
| SPA en Vercel + Supabase como backend completo | Cero servidores que administrar; el equipo SOLTEC es pequeño y el costo fijo debe ser mínimo hasta $5K MRR (~$45/mes: Supabase Pro $25 + Vercel Pro $20). El costo escala con el ingreso, no antes |
| PostgREST para CRUD + Edge Functions para lógica de negocio | El 70 % de las operaciones son CRUD protegido por RLS (gratis con PostgREST). Las Edge Functions se reservan para lo que requiere secretos o lógica no expresable en SQL (tokens Power BI, pagos, IA, ETL) |
| RLS como frontera de seguridad principal | La seguridad multi-tenant vive en la base de datos, no en el código de aplicación: un bug en el frontend o en una función nunca puede filtrar datos de otro tenant |
| pg_cron + tabla de trabajos para asincronía | Evita introducir Redis/colas externas en el MVP. `pg_cron` dispara Edge Functions que consumen una tabla-cola (`trabajos_cola`) con `FOR UPDATE SKIP LOCKED`. Migrable a colas dedicadas si el volumen lo exige |
| Deno/TypeScript en Edge Functions | Mismo lenguaje que el frontend; tipos compartidos en un paquete `shared/` |

## 2. Arquitectura frontend

Base: **este repositorio** (TailAdmin Pro v2.2.2, React 19 + TS + Vite + Tailwind v4). Se reorganiza a estructura por features manteniendo `components/ui` como design system.

```
src/
├── app/                    # Composición: router, providers, guards
│   ├── router.tsx          # Rutas por módulo, lazy loading por ruta
│   ├── providers.tsx       # QueryClient, Theme, Auth, Tenant, i18n
│   └── guards/             # RequireAuth, RequirePermission, RequirePlan
├── features/               # Un directorio por módulo de negocio
│   ├── auth/               # signin, signup, MFA, magic link, OAuth
│   ├── dashboards/         # dashboard ejecutivo + constructor
│   ├── reportes/
│   ├── powerbi/            # admin + visor embedded
│   ├── integraciones/
│   ├── etl/
│   ├── administracion/     # usuarios, roles, empresas, sucursales
│   ├── facturacion/        # planes, suscripción, pagos, consumo
│   ├── notificaciones/
│   ├── ayuda/
│   └── ia/                 # asistente, insights
│   └── <feature>/
│       ├── components/     # UI del feature
│       ├── hooks/          # useDashboards(), useCrearWidget()…
│       ├── api.ts          # Llamadas supabase-js / Edge Functions
│       ├── types.ts
│       └── index.ts        # API pública del feature
├── components/ui/          # Design system TailAdmin (ya existe)
├── lib/                    # supabaseClient, queryClient, i18n, utils
├── layout/                 # AppLayout, AppSidebar (ya existen)
└── context/                # ThemeContext (existe) + TenantContext
```

**Decisiones:**

| Decisión | Justificación |
|---|---|
| **TanStack Query** para estado de servidor | Cache, invalidación, reintentos y estados loading/error consistentes. Elimina el 90 % del estado global |
| **Zustand** solo para estado de UI global (sidebar del constructor, filtros activos) | Mínimo, sin boilerplate; los contextos existentes (Theme/Sidebar) se conservan |
| **supabase-js** directo para CRUD, `fetch` a Edge Functions para operaciones de negocio | RLS protege el CRUD; las Edge Functions exponen operaciones con secretos |
| Lazy loading por ruta + code splitting por feature | El constructor de dashboards y el visor Power BI son pesados (ApexCharts, powerbi-client); no deben cargar en el login |
| Design system sobre `components/ui` de TailAdmin | Ya trae 40+ componentes con dark mode y accesibilidad; solo se extiende (tokens de branding por tenant vía CSS variables) |
| Branding por tenant con CSS variables | Al cargar el tenant se inyectan `--color-brand-*` desde la tabla `branding`; Tailwind v4 ya resuelve colores desde variables (ver `src/index.css`) |
| i18n con `react-i18next` (es/en) | Mercado LATAM primero, expansión después |
| Gráficos con ApexCharts (ya incluido) + `powerbi-client-react` para embedding | Reutiliza lo que TailAdmin ya trae; Power BI usa su SDK oficial |

## 3. Arquitectura backend

**Módulos de Edge Functions** (cada una desplegada independiente, versionadas en el monorepo):

| Función | Responsabilidad | Disparador |
|---|---|---|
| `api-v1` | API pública REST (para clientes con API key) | HTTPS |
| `pagos-webhooks` | Recibe webhooks de todas las pasarelas, normaliza eventos | HTTPS (una ruta por proveedor) |
| `pagos-checkout` | Crea sesiones de pago/suscripción vía el adaptador del proveedor activo | HTTPS (autenticado) |
| `pbi-token-service` | Genera/renueva embed tokens de Power BI (service principal) | HTTPS (autenticado) |
| `etl-runner` | Ejecuta trabajos ETL de la cola (parse, validación, transformación, carga) | pg_cron → HTTP |
| `report-exporter` | Genera Excel/PDF/CSV de reportes y los sube a Storage | Cola de trabajos |
| `report-scheduler` | Evalúa programaciones y encola exportes + envíos | pg_cron (cada 5 min) |
| `ia-service` | Insights, resúmenes, anomalías, asistente NL (proxy a Claude API) | HTTPS (autenticado) |
| `notificaciones-dispatcher` | Envía email (Resend), Slack, Teams, SMS, webhooks salientes | Cola de trabajos |
| `auth-hooks` | Custom Access Token Hook: inyecta `org_id`, `rol`, `permisos` al JWT | Supabase Auth hook |

**Convenciones Soltec que se conservan:**
- Los servicios de efectos externos (email, Slack, SMS) **nunca lanzan**: retornan `{ ok: true, id? } | { ok: false, error }` y se registran en `notificaciones` con su estado.
- Envío de notificaciones fire-and-forget respecto al request del usuario; endpoint de diagnóstico `test-email` protegido para verificar configuración.
- `.env.example` documenta el 100 % de las variables; ninguna variable se lee sin `.trim()`.
- Endpoints de salud: `/api/v1/ping`, `/api/v1/health` (verifica DB, Storage, proveedor de pago activo, Resend).

### Capa de pagos (puertos y adaptadores)

```ts
// shared/pagos/PaymentProvider.ts — el puerto
export interface PaymentProvider {
  readonly nombre: 'stripe' | 'mercadopago' | 'wompi' | 'paypal' | 'epayco';
  crearCheckout(input: CheckoutInput): Promise<Result<CheckoutSession>>;
  crearSuscripcion(input: SuscripcionInput): Promise<Result<SuscripcionExterna>>;
  cancelarSuscripcion(idExterno: string): Promise<Result<void>>;
  verificarFirmaWebhook(req: Request): Promise<Result<EventoCrudo>>;
  normalizarEvento(crudo: EventoCrudo): EventoPagoNormalizado; // → pago_aprobado, pago_fallido, suscripcion_cancelada…
}
```

- El resto del sistema **solo** conoce `EventoPagoNormalizado` y las tablas `suscripciones`/`pagos`; jamás un objeto de Stripe.
- Cada tenant/región puede tener un proveedor distinto (tabla `pasarelas_config`): Stripe para USD, Wompi/Mercado Pago para moneda local.
- La máquina de estados de suscripción (`trial → activa → morosa → suspendida → cancelada`) vive en Postgres (trigger + función), alimentada solo por eventos normalizados. Cambiar de pasarela = escribir un adaptador.

## 4. Arquitectura de datos

Tres capas dentro del mismo PostgreSQL (esquemas separados):

| Esquema | Contenido | Acceso |
|---|---|---|
| `public` | Núcleo SaaS: tenants, usuarios, planes, dashboards, reportes, configuración | PostgREST + RLS |
| `datos` | Datos de negocio de los clientes: `conjuntos_datos` (metadatos) + `datos_filas` (filas en JSONB, particionada por tenant hash) | Solo vía funciones SQL seguras (`consultar_dataset`) |
| `auditoria` | `eventos_auditoria` particionada por mes | Solo escritura vía trigger; lectura por RLS |

**Decisiones:**

| Decisión | Justificación |
|---|---|
| Datos del cliente en JSONB + metadatos tipados (`campos_dataset`) | Cada cliente tiene esquemas distintos; JSONB da flexibilidad sin DDL dinámico (peligroso en multi-tenant). Índices GIN + índices por expresión sobre los campos usados en filtros |
| Agregaciones vía funciones SQL parametrizadas, no SQL libre del cliente | El constructor de dashboards genera un AST de consulta (métrica, dimensión, filtros) que una función valida y ejecuta. Nunca se ejecuta SQL construido por el usuario |
| Vistas materializadas por widget "caliente" | Dashboards ejecutivos consultan agregados precalculados; refresco programado o al cerrar carga ETL |
| Particionamiento de `datos_filas` y `eventos_auditoria` | Las dos tablas de crecimiento ilimitado; particionar desde el día 1 evita migraciones dolorosas |

## 5. Arquitectura multi-tenant

**Modelo: pool compartido (una base, un esquema, columna `org_id` + RLS).**

| Alternativa | Por qué se descartó |
|---|---|
| Base por tenant | Costo y operación inviables a $49/cliente; migraciones ×N |
| Esquema por tenant | Complejidad de migraciones y del pooler; PostgREST no lo maneja bien |
| **Pool compartido + RLS** ✅ | Costo marginal ~0 por tenant, una sola migración, seguridad verificable en un solo lugar. Es el patrón canónico de Supabase |

**Jerarquía:** `organizacion` (tenant, entidad que paga) → `empresas` (razones sociales del grupo) → `sucursales`. Los límites de plan se aplican a nivel organización.

**Resolución de tenant:**
1. Login → membresías del usuario (`membresias`: usuario ↔ organización + rol).
2. Selector de organización si tiene varias (persistido en `localStorage` + claim).
3. El **Custom Access Token Hook** inyecta `org_id` y `rol` en el JWT. Todas las políticas RLS comparan contra `(auth.jwt()->>'org_id')::uuid`.
4. Cambio de organización = re-emisión de token (refresh forzado).

**Aislamiento adicional:** Storage con carpetas por tenant y políticas RLS de Storage; Realtime con canales `org:{id}` autorizados por RLS; rate limits y cuotas por `org_id`.

## 6. Arquitectura de seguridad (resumen — detalle en doc 09)

- **Autenticación:** Supabase Auth — email+password, Magic Link, OAuth Google y Microsoft (Azure AD), MFA TOTP (obligatoria para roles admin en Business+).
- **Autorización:** RBAC — roles del sistema (Propietario, Administrador, Editor, Analista, Lector) + roles personalizados (Business+). Permisos granulares por módulo/acción materializados en el JWT y verificados por RLS y por guards de UI (los guards de UI son UX, no seguridad).
- **Defensa en profundidad:** RLS (capa 1) → validación en Edge Functions con Zod (capa 2) → guards de frontend (capa 3).
- **Secretos:** Supabase Vault para credenciales de fuentes de datos de clientes (encriptadas at-rest); secretos de plataforma en variables de entorno de Vercel/Supabase; nunca en el repo.
- **Auditoría:** trigger genérico en todas las tablas de negocio → `auditoria.eventos_auditoria` (quién, qué, antes/después, IP, user agent).

## 7. Arquitectura de integraciones

**Patrón: conectores como plugins sobre un contrato común.**

```
Fuentes → [Conector] → [Staging (etl_filas_staging)] → [Validación/Transformación/Homologación] → [datos.datos_filas] → Dashboards/Reportes
```

- **Conectores pull:** REST genérico (auth configurable), Google Sheets, bases de datos externas (Postgres/MySQL vía Edge Function con IP fija), FTP/SFTP, archivos (CSV/Excel/JSON/XML desde Storage).
- **Conectores push:** API pública (`POST /api/v1/datasets/:id/rows`), webhooks entrantes con firma HMAC por integración.
- **Power BI:** integración de *presentación* (embedding + administración), no de datos — doc 05.
- **Salida:** webhooks salientes con reintentos exponenciales y log de entregas (`webhook_entregas`), exportes a Storage con URLs firmadas.
- Cada conector declara: esquema de configuración (JSON Schema), método de prueba de conexión, método de extracción incremental (cursor/fecha), y mapeo de tipos. Añadir un conector nuevo no toca el núcleo.

## 8. Arquitectura de escalabilidad

| Etapa | Carga | Acciones |
|---|---|---|
| 0–50 tenants (→$5K MRR) | Baja | Supabase Pro. Vistas materializadas para dashboards. Índices correctos. Nada más — no sobre-ingeniería |
| 50–200 tenants (→$20K) | Media | Read replica para consultas analíticas; `report-exporter` a background workers dedicados (Supabase compute add-on); cache HTTP en Vercel edge para catálogos |
| 200–1000 tenants (→$100K) | Alta | Particionamiento activo por tenant grande; colas dedicadas (pgmq → SQS si hace falta); tenants Enterprise con proyecto Supabase dedicado (el modelo de datos lo permite: `org_id` viaja en todo) |

Principios: todo lo pesado es asíncrono (exportes, ETL, IA) con feedback de progreso vía Realtime; toda consulta de dashboard tiene `LIMIT` y timeout de sentencia; presupuestos de consumo por tenant (`uso_recursos`) desde el día 1 — sirven para billing y para throttling.

## 9. Arquitectura cloud y CI/CD

**Entornos:** `local` (Docker: `supabase start` + Vite) → `staging` (proyecto Supabase + Vercel preview) → `producción`.

**Pipeline GitHub Actions:**

```yaml
PR:    lint → typecheck → tests (Vitest) → build → supabase db diff (valida migraciones) → Vercel preview
main:  todo lo anterior → supabase db push (staging) → tests e2e (Playwright smoke) → aprobación manual
       → supabase db push (prod) → deploy Edge Functions → Vercel prod → smoke tests post-deploy (/ping, /health)
```

- Migraciones **solo** vía archivos versionados en `supabase/migrations/` (nunca cambios manuales en prod).
- Variables de entorno por entorno en Vercel/Supabase; `.env.example` como contrato.
- Backups: PITR de Supabase (Business tier) + export lógico semanal a bucket externo.
- Observabilidad: Sentry (frontend + Edge Functions), logs de Supabase, dashboard interno de salud (reutiliza el propio producto: dogfooding).
- Post-deploy checklist automatizado (herencia de `/post-deploy` de Soltec): ping, health, db-info, test-email, test-pago-sandbox.
