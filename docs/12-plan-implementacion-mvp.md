# 12 — Plan de Implementación del MVP

Traduce la fase MVP del [roadmap](11-roadmap.md) a trabajo ejecutable sobre **este repositorio** (TailAdmin Pro como base frontend). Horizonte: 12 semanas (6 sprints de 2), asumiendo 1–2 desarrolladores full-stack.

**Recordatorio del gate de salida del MVP:** los 5 flujos núcleo (registrarse → importar → construir → compartir → pagar) funcionan sin intervención de SOLTEC; suite RLS verde; 3 design partners activos; time-to-value < 1 día.

---

## Sprint 0 — Fundaciones (semana 0, puede solaparse con el diseño de detalle)

Objetivo: repositorio, entornos y esqueleto listos para que todo sprint posterior entregue features, no plomería.

### 0.1 Repositorio y estructura

> ⚠️ Este directorio **aún no es un repositorio git**. Primer paso: `git init` + repo en GitHub (`soltec/analytics`).

```
analitics/
├── src/                      # Frontend (reorganización gradual: ver 0.4)
├── supabase/
│   ├── config.toml           # supabase init
│   ├── migrations/           # SQL versionado (única vía de cambios de esquema)
│   ├── functions/            # Edge Functions (una carpeta por función)
│   │   └── _shared/          # tipos y utilidades compartidas (Result, pagos, auth)
│   └── seed.sql              # roles sistema, permisos, planes
├── tests/
│   ├── rls/                  # suite de aislamiento multi-tenant (pgTAP o Vitest+cliente)
│   └── e2e/                  # Playwright
├── .github/workflows/ci.yml
├── .env.example              # contrato de variables (convención Soltec)
└── docs/                     # esta documentación
```

### 0.2 Comandos de arranque

```bash
git init && gh repo create soltec/analytics --private
npx supabase init
npx supabase start                    # stack local en Docker
npm install @supabase/supabase-js @tanstack/react-query zustand react-i18next zod
```

### 0.3 CI/CD mínimo viable (GitHub Actions)

- **PR:** `npm run lint` → `npm run build` (typecheck) → `vitest` → `supabase db lint` + arranque de Postgres efímero aplicando todas las migraciones (valida que el esquema siempre migra desde cero).
- **main:** lo anterior + deploy a staging (proyecto Supabase de staging + Vercel preview promovido) + smoke test `/ping`/`/health`.
- Producción: promoción manual (workflow_dispatch) — sin excepciones en MVP.

### 0.4 Reorganización del frontend (incremental, no big-bang)

Se crea `src/features/` y `src/app/` según [doc 02 §2](02-arquitectura.md); las páginas demo de TailAdmin **se conservan** en `src/pages/` como catálogo de referencia visual y se retiran del router al final del MVP. Regla: todo código nuevo nace en `features/`; nunca se edita una página demo para convertirla en feature (se copia el patrón).

**Entregable Sprint 0:** repo en GitHub con CI verde, `supabase start` funcional, `.env.example` completo, `README` de desarrollo local.

---

## Sprint 1 — Identidad y multi-tenant (semanas 1–2)

El cimiento de seguridad; nada de UI vistosa todavía.

| Tarea | Detalle | Ref |
|---|---|---|
| Migración 001–004 | `organizaciones`, `perfiles`, `roles`, `permisos`, `rol_permisos`, `membresias` + seed de roles sistema y matriz de permisos | doc 03 §2 |
| Trigger de perfil | `auth.users` → insert en `perfiles` (patrón Supabase) | |
| Custom Access Token Hook | Edge Function `auth-hooks`: inyecta `org_id`, `rol`, `permisos` al JWT | doc 03 §10 |
| Funciones RLS | `auth.org_id()`, `auth.tiene_permiso()` + patrón de 4 políticas | doc 03 §10 |
| **Suite RLS en CI** | 2 tenants sembrados × matriz de roles; falla si tabla `public` sin RLS. **Se escribe ahora, no al final** | doc 09 §9 |
| Auth UI | Adaptar `SignInForm`/`SignUpForm` existentes a Supabase Auth: email+password, Magic Link, OAuth Google y Microsoft | doc 07 A |
| Registro con tenant | Signup → crea organización + membresía Propietario + wizard (nombre, país, zona horaria, moneda) | |
| Guards | `RequireAuth`, `RequirePermission`; `TenantContext` con selector si hay >1 membresía | doc 02 §2 |

**DoD:** un usuario se registra, crea su organización, invita… nada aún — pero dos tenants sembrados no pueden verse entre sí (test automatizado), y OAuth Google/Microsoft funcionan en staging.

---

## Sprint 2 — Administración y esqueleto de la app (semanas 3–4)

| Tarea | Detalle | Ref |
|---|---|---|
| Migraciones | `empresas`, `sucursales`, `branding`, `auditoria.eventos_auditoria` + trigger genérico | doc 03 §2, §9 |
| Invitaciones | Flujo completo: invitar por email (Resend) → aceptar → membresía activa. Servicio de email con convención `{ok}` + endpoint `test-email` | doc 07 A |
| Gestión de usuarios | Lista, cambiar rol (revoca sesiones), suspender, reenviar invitación | doc 07 A |
| Empresas/sucursales | CRUD + asignación de sucursales a membresías | |
| Layout definitivo | `AppSidebar` con navegación real del producto (Dashboards, Reportes*, Power BI, Datos, Administración, Ayuda — *deshabilitados con badge "próximamente" los post-MVP) | |
| Branding básico | Logo + color primario inyectado como `--color-brand-*` | doc 07 E |
| i18n | `react-i18next` es/en; todo texto nuevo por claves desde ya | doc 07 F |
| Auditoría base | Trigger aplicado a tablas existentes + visor mínimo (tabla filtrable) | doc 07 D |

**DoD:** el flujo "invitar a un colega" funciona e2e con email real; el visor de auditoría muestra el cambio de rol con antes/después.

---

## Sprint 3 — Datos: datasets e importador CSV/Excel (semanas 5–6)

El corazón del time-to-value.

| Tarea | Detalle | Ref |
|---|---|---|
| Migraciones | `fuentes_datos`, `conjuntos_datos`, `campos_dataset`, `datos.datos_filas` particionada, staging, `etl_trabajos`, `etl_ejecuciones`, `etl_errores`, `trabajos_cola` | doc 03 §4, §7–8 |
| Upload | Bucket Storage por tenant + políticas; drag & drop con `react-dropzone` | doc 06 B |
| Edge Function `etl-runner` | Parse streaming CSV (`csv-parse`) y Excel (SheetJS), detección de tipos, lotes de 1.000, dedup por `hash_fila` | doc 06 B §6 |
| Wizard de importación | 4 pasos: preview → mapeo (auto-match) → validaciones básicas (requerido, tipo) → ejecución con progreso Realtime | doc 06 B §3 |
| Archivo de errores | Descargable con columna de motivo; umbral de aborto 50 % | doc 06 B §4 |
| Cola | `pg_cron` (1 min) → invoca `etl-runner` sobre `trabajos_cola` con `FOR UPDATE SKIP LOCKED` | doc 02 §1 |
| Gestión de datasets | Lista, detalle con esquema editable (`es_metrica`/`es_dimension`), eliminar con confirmación tipada | |

**DoD:** un Excel de 100K filas se importa en < 3 min con progreso visible y errores descargables; el caso de prueba "fechas ambiguas" del doc 06 pasa.

---

## Sprint 4 — Motor de consultas, constructor y dashboard ejecutivo (semanas 7–8)

| Tarea | Detalle | Ref |
|---|---|---|
| Validador de AST | Zod en `_shared/`: dataset del tenant, campos existentes, agregaciones sobre métricas, límites (≤10K filas, ≤2 dimensiones) — **unit tests exhaustivos, es la pieza más crítica** | doc 04 B §4 |
| RPC `consultar_dataset` | Security definer, aplica `org_id`, timeout 15 s, filtros de sucursal de la membresía | doc 03 §10 |
| Migraciones | `dashboards`, `widgets`, `dashboard_compartidos` | doc 03 §5 |
| Plugins de widget | Contrato `{tipo, icono, ConfigForm, Render, defaults}`; MVP: **kpi, línea, barra, tabla** (ApexCharts ya en el stack) | doc 04 B §6 |
| Constructor | Grid `react-grid-layout`, configurador de 3 pasos, preview en vivo (debounce 500 ms), guardar/publicar | doc 04 B §3 |
| Dashboard ejecutivo | Render del dashboard predeterminado: filtros globales (fecha con presets, empresa, sucursal), comparativo período anterior, skeletons por widget, error aislado por widget | doc 04 A |
| Compartir | Por usuario/rol (enlaces públicos quedan para V1) | |
| Dashboard autogenerado | Al terminar la primera importación: heurística sobre `campos_dataset` (1 KPI por métrica, línea por fecha+métrica, tabla top-N) — el "momento aha" del onboarding | doc 01 §5 |

**DoD:** caso de uso e2e (Playwright): importar CSV → dashboard autogenerado visible → editar en constructor → compartir con segundo usuario que lo ve según su rol. Dashboard carga < 2 s con dataset de 100K filas.

---

## Sprint 5 — Power BI embedded (semanas 9–10)

| Tarea | Detalle | Ref |
|---|---|---|
| Migraciones | `pbi_configuraciones`, `pbi_workspaces`, `pbi_reportes`, `pbi_permisos`, `pbi_tokens_log`; secretos en Vault | doc 03 §6 |
| Edge Function `pbi-admin` | `probar-conexion`, `sincronizar` (upsert por GUID), cache token AAD 55 min | doc 05 A §6 |
| Wizard de conexión | Tenant ID + Client ID + Secret con validación por paso + guía enlazada (la guía Azure se escribe este sprint: será el 80 % del soporte) | doc 05 A §3 |
| Admin de reportes | Publicar/ocultar, permisos usuario/rol, configuración por reporte | doc 05 A |
| Edge Function `pbi-token-service` | Valida permiso → GenerateToken (identidad efectiva si el permiso define RLS) → log | doc 05 B §6 |
| Visor | `powerbi-client-react`: galería + visor con pantalla completa, renovación proactiva del token al 80 % de vida | doc 05 B |

**DoD:** con un tenant de prueba Azure real: sincronizar, publicar un reporte a un usuario Lector, verlo embebido, token renovado tras 60 min sin recarga; usuario sin permiso → 403 auditado.

---

## Sprint 6 — Monetización, ayuda y endurecimiento (semanas 11–12)

| Tarea | Detalle | Ref |
|---|---|---|
| Migraciones | `planes` (seed 4 planes), `suscripciones`, `facturas`, `pagos`, `eventos_pago`, `uso_recursos` | doc 03 §3 |
| Capa de pagos | Interfaz `PaymentProvider` + **adaptador Stripe** (Checkout + Customer Portal); `pagos-webhooks` normaliza eventos; máquina de estados de suscripción en Postgres | doc 02 §3 |
| Límites de plan | Función `verificar_limite(recurso)` usada por RPCs + medidores de consumo en `/administracion/plan` + nudge al 80 % | doc 01 §3 |
| Trial | 14 días Professional sin tarjeta → lectura 7 días → suspensión (job pg_cron) | doc 01 §3 |
| Centro de ayuda mínimo | `ayuda_categorias`/`ayuda_articulos` + búsqueda full-text + panel contextual "?"; se escriben los 10 artículos críticos (importar, constructor, Azure/PBI ×3, invitaciones, planes, seguridad, FAQ) | doc 07 B |
| Onboarding | Checklist de activación (conectar datos, crear dashboard, invitar, programar*) + walkthrough del primer login | doc 01 §5 |
| Hardening | Headers de seguridad, escaneo de secretos en bundle, revisión OWASP checklist, `statement_timeout`, rate limits de auth | doc 09 |
| Gate de lanzamiento | Checklist doc 09 §9 + los 5 flujos núcleo en Playwright + carga de 50 tenants sintéticos | doc 11 §1 |

**DoD:** un desconocido se registra, paga con tarjeta real (modo test → prod), y su límite de plan se aplica. Post-deploy checklist automatizado verde.

---

## Decisiones operativas del plan

1. **La suite RLS se escribe en el Sprint 1**, no al final — cada migración posterior corre contra ella. Es la inversión con mejor retorno de todo el plan.
2. **Orden Power BI después del constructor** (Sprint 5, no antes): el constructor valida el motor de consultas que todo lo demás reutiliza; Power BI es independiente y puede recortarse a "V1 temprana" si el sprint 4 se desborda, sin bloquear el lanzamiento de pago.
3. **Solo Stripe en MVP.** La abstracción `PaymentProvider` se construye desde el día 1 (barata ahora, carísima después), pero el segundo adaptador (Wompi o Mercado Pago, según el país de los primeros clientes) espera a V1.
4. **Páginas demo de TailAdmin como catálogo**, no como base editable: se copia el patrón visual a `features/`, y `src/pages/` demo se elimina del bundle al cerrar el MVP.
5. **Design partners entran en el Sprint 4** (con importador + constructor funcionales), no al final: 8 semanas de feedback real antes del lanzamiento comercial.

## Riesgos específicos de ejecución

| Riesgo | Señal temprana | Respuesta |
|---|---|---|
| Sprint 4 (motor + constructor) se desborda | Validador de AST no cerrado al día 3 | Recortar a 3 widgets (kpi, línea, tabla); barra pasa a V1 |
| Configuración Azure bloquea el Sprint 5 | Sin tenant Azure de prueba al inicio del sprint | Crear el tenant de desarrollo Azure/PBI en el Sprint 0 (acción: registrarlo ya) |
| Webhooks de Stripe en local | — | `stripe listen --forward-to` documentado en README de desarrollo |
| Un solo dev en rutas críticas | PRs sin revisar >24 h | Revisión asíncrona con Claude Code (`/code-review`) como segundo revisor obligatorio |
