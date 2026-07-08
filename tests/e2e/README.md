# Pruebas end-to-end (Playwright)

Se introducen a partir del **Sprint 4** (cuando existe un flujo completo que probar)
y cubren los **5 casos de uso núcleo** del producto (docs/11-roadmap.md §4):

1. Alta completa: registro → importar Excel → dashboard autogenerado → invitar → compartir.
2. Lunes gerencial: reporte programado + resumen → drill-down.
3. Distribución Power BI con RLS.
4. Upgrade self-service al alcanzar un límite de plan.
5. Exportación/salida de datos (anti-lock-in).

## Estrategia

- **Smoke** (subconjunto crítico) en cada deploy a staging/prod.
- **Suite completa** en ejecución nocturna (nightly).

El gate de lanzamiento del MVP exige estos 5 flujos verdes sin intervención manual
(docs/12-plan-implementacion-mvp.md, Sprint 6).
