# SOLTEC Analytics — Documentación de Producto

Plataforma SaaS de inteligencia de negocios, analítica empresarial y consolidación de información. Genérica y adaptable a cualquier industria.

**Objetivo comercial:** alcanzar USD $5.000 MRR con modelo de suscripción, con arquitectura preparada para escalar a $20K / $50K / $100K MRR.

## Índice de documentos

| # | Documento | Contenido |
|---|-----------|-----------|
| 01 | [Visión y Modelo Comercial](01-vision-y-modelo-comercial.md) | Visión, ICP, buyer persona, competencia, propuesta de valor, planes y precios, go-to-market, retención, camino a $5K MRR |
| 02 | [Arquitectura](02-arquitectura.md) | Arquitectura general, frontend, backend, datos, multi-tenant, seguridad, integraciones, escalabilidad, cloud — con justificación de cada decisión |
| 03 | [Modelo de Datos](03-modelo-de-datos.md) | Modelo entidad-relación, DDL, índices, triggers, políticas RLS, auditoría, particionamiento |
| 04 | [Dashboards y Reportes](04-modulo-dashboards-y-reportes.md) | Dashboard ejecutivo, constructor de dashboards, módulo de reportes — especificación completa |
| 05 | [Power BI](05-modulo-powerbi.md) | Administración de Power BI y visualizador embedded — especificación completa |
| 06 | [Integraciones y ETL](06-modulo-integraciones-etl.md) | Motor de integraciones, motor ETL, importación masiva |
| 07 | [Módulos de Plataforma](07-modulos-plataforma.md) | Administración, centro de ayuda, notificaciones, auditoría, branding |
| 08 | [APIs](08-apis.md) | REST API, versionado, autenticación, rate limiting, OpenAPI, errores, paginación |
| 09 | [Seguridad](09-seguridad.md) | OWASP Top 10, RLS, JWT, MFA, encriptación, backups, CSRF/XSS, rotación de tokens |
| 10 | [Inteligencia Artificial](10-ia.md) | Insights automáticos, resúmenes ejecutivos, anomalías, predicciones, asistente conversacional |
| 11 | [Roadmap](11-roadmap.md) | MVP, V1, V2, V3, backlog priorizado, historias de usuario, casos de prueba, riesgos, dependencias |
| 12 | [Plan de Implementación MVP](12-plan-implementacion-mvp.md) | Sprint 0–6 sobre este repo: estructura, migraciones, orden de construcción, DoD por sprint, riesgos de ejecución |

## Convenciones

- Toda funcionalidad se documenta con la plantilla: objetivo de negocio, objetivo funcional, flujo de usuario, reglas de negocio, diseño de interfaz, arquitectura técnica, modelo de datos, APIs, estrategia de implementación, criterios de aceptación, casos de prueba, riesgos, e impacto en retención/monetización.
- El producto es **genérico**: ninguna funcionalidad puede asumir una industria específica. Los términos de negocio (KPI, dimensión, métrica) son configurables por cada empresa cliente.
- Idioma de la UI: español e inglés desde el MVP (i18n).
- Nomenclatura de base de datos: `snake_case` en español (consistente con proyectos Soltec).

## Stack (resumen)

- **Frontend:** React 19 + TypeScript + Vite + TailAdmin Pro + Tailwind CSS v4 (este repositorio es la base).
- **Backend:** Supabase (PostgreSQL 15+, Auth, Storage, Realtime, Edge Functions en Deno).
- **Infra:** Vercel (frontend), GitHub + GitHub Actions (CI/CD), Resend (email), Docker (`supabase start` local).
- **Pagos:** capa de abstracción multi-proveedor (Stripe, Mercado Pago, Wompi, PayPal, ePayco).
