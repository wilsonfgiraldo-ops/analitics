# `src/features/` — Módulos de negocio

Cada carpeta aquí es un **módulo de producto** (feature) autocontenido. Es la unidad de organización del frontend a partir del MVP (ver [docs/02-arquitectura.md](../../docs/02-arquitectura.md) §2).

## Regla de oro

> Todo código nuevo nace en `features/`. Las páginas demo de TailAdmin bajo `src/pages/` son un **catálogo visual de referencia**, no una base editable: se copia el patrón, no se muta la demo. Al cerrar el MVP, `src/pages/` demo se retira del router.

## Estructura de un feature

```
features/<nombre>/
├── components/     # UI específica del feature
├── hooks/          # hooks de datos: useDashboards(), useCrearWidget()…
├── api.ts          # llamadas a supabase-js / Edge Functions
├── types.ts        # tipos del dominio
└── index.ts        # API pública del feature (lo único que otros importan)
```

## Reglas

- Un feature **no** importa archivos internos de otro feature; solo su `index.ts`.
- La UI genérica y reutilizable vive en `src/components/ui/` (design system TailAdmin), no en un feature.
- El estado de servidor se maneja con TanStack Query (`src/lib/queryClient.ts`); el estado de UI global y efímero con Zustand.
- Toda cadena visible pasa por i18n (`src/lib/i18n.ts`); nada hardcodeado.

## Features previstos (se crean cuando su sprint los aborda)

`auth` · `administracion` · `datos` (fuentes/datasets/ETL) · `dashboards` (ejecutivo + constructor) · `reportes` · `powerbi` · `integraciones` · `facturacion` · `notificaciones` · `ayuda` · `ia`

Ver el orden de construcción en [docs/12-plan-implementacion-mvp.md](../../docs/12-plan-implementacion-mvp.md).
