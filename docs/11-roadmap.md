# 11 — Roadmap, Backlog y Gestión de Producto

## 1. Estrategia de fases

Cada fase termina en algo **vendible**. El MVP no es una demo: es el producto mínimo que un cliente paga.

```
MVP (M1–M3)          V1 (M4–M6)           V2 (M7–M9)            V3 (M10–M12+)
"Vendible"           "Retenible"          "Diferenciado"        "Enterprise"
────────────         ────────────         ─────────────         ─────────────
Auth + multi-tenant  Reportes programados IA: anomalías,        SSO/SCIM
Import CSV/Excel     ETL completo         predicción, asistente White-label total
Constructor (4       (homolog., cron)     API pública v1        Analytics Embedded
 widgets) + dash     PDF + versionado     + webhooks salientes  Multi-región
 ejecutivo           Power BI RLS +       Widget PBI, mapas,    SOC 2
Power BI embed       actividad            embudos               Marketplace
 básico + permisos   Alertas + objetivos  Enlaces públicos      conectores
Planes + 1 pasarela  Notif. Slack/Teams   Roles personalizados  Campos cifrados
 (Stripe) + límites  Branding básico      2ª/3ª pasarela        Recomendaciones IA
Centro ayuda mínimo  Insights IA + resumen  (Wompi/MercadoPago)
Auditoría base       Walkthroughs         Búsqueda semántica
i18n es/en           Medidores consumo     ayuda
```

**Criterio de salida del MVP (gate de lanzamiento):** 3 design partners activos con datos propios; time-to-value < 1 día verificado; suite RLS verde; checkout de pago e2e funcionando; los 5 flujos núcleo (registrarse → importar → construir → compartir → pagar) sin intervención de SOLTEC.

## 2. Priorización (RICE) — top del backlog

| # | Iniciativa | Reach | Impact | Confidence | Effort | RICE | Fase |
|---|-----------|-------|--------|------------|--------|------|------|
| 1 | Importador CSV/Excel + constructor básico | Todos | 3 | 90 % | 5 sem | 54 | MVP |
| 2 | Power BI embed + permisos | 60 % | 3 | 80 % | 4 sem | 36 | MVP |
| 3 | Billing multi-pasarela (Stripe primero) | Todos | 3 | 90 % | 3 sem | 90* | MVP |
| 4 | Reportes programados por email | 80 % | 3 | 90 % | 3 sem | 72 | V1 |
| 5 | Alertas + objetivos KPI | 70 % | 2 | 80 % | 2 sem | 56 | V1 |
| 6 | Insights IA + resumen ejecutivo | 70 % | 2 | 70 % | 3 sem | 33 | V1 |
| 7 | API pública + webhooks | 30 % | 3 | 80 % | 4 sem | 18 | V2 |
| 8 | Asistente conversacional | 60 % | 2 | 60 % | 5 sem | 14 | V2 |
| 9 | White-label + dominio propio | 20 % | 3 | 80 % | 3 sem | 16 | V3 |

*\*Billing puntúa alto por ser condición de ingreso, no por demanda de usuarios.*

## 3. Historias de usuario (muestra representativa por épica)

**Épica: Consolidación de datos**
- Como *gerente administrativo*, quiero subir mi Excel mensual y ver los errores fila por fila, para confiar en que el dashboard refleja mis cifras reales. *(AC: archivo de errores descargable; nada se carga si supera el umbral de errores.)*
- Como *analista*, quiero programar la sincronización diaria de una hoja de Google, para no volver a copiar datos a mano. *(AC: cron visible en lenguaje natural; notificación si falla.)*

**Épica: Visualización**
- Como *CEO*, quiero abrir la app y ver mis KPIs con la variación contra el mes pasado, para saber en 10 segundos cómo va el negocio. *(AC: carga < 2 s; comparativo correcto con meses de distinta longitud.)*
- Como *editor*, quiero crear un dashboard arrastrando componentes y compartirlo con el comité, para eliminar la presentación manual de los lunes. *(AC: creación e2e < 10 min sin docs; compartido respeta roles.)*

**Épica: Power BI**
- Como *líder de TI*, quiero publicar reportes de Power BI a usuarios sin licencia Pro con seguridad por fila, para dejar de exportar PDFs por correo. *(AC: dos usuarios de sucursales distintas ven cifras distintas del mismo reporte.)*

**Épica: Monetización**
- Como *propietario*, quiero cambiar de plan y ver el prorrateo antes de confirmar, para controlar el gasto. *(AC: preview del cobro exacto; factura generada; límites aplicados al instante.)*

**Épica: Confianza**
- Como *administrador*, quiero ver quién cambió qué y cuándo en cualquier configuración, para pasar auditorías internas. *(AC: diff antes/después; export CSV.)*

## 4. Casos de uso transversales (escenarios de aceptación del producto)

1. **Alta completa:** registro → wizard → carga de Excel → dashboard autogenerado → invitar colega → compartir. Sin tocar soporte.
2. **Lunes gerencial:** reporte programado llega 7:00 con resumen IA; CEO hace clic, entra al dashboard, hace drill-down a una cifra que no le gusta y comenta/crea alerta.
3. **Distribución PBI:** TI conecta Azure, publica 5 reportes a 30 usuarios con RLS; auditoría muestra quién vio qué.
4. **Escala del cliente:** empresa crece, alcanza límite de fuentes al 80 % → nudge → upgrade self-service a Business con prorrateo.
5. **Salida (anti-lock-in ético):** cliente cancela → exporta todos sus datasets a CSV y sus definiciones a JSON → soft-delete 30 días. (La facilidad de salida es argumento de venta B2B.)

## 5. Plan de pruebas (estrategia)

| Nivel | Herramienta | Alcance mínimo |
|---|---|---|
| Unitarias | Vitest | Validador de AST, adaptadores de pago, transformaciones ETL, cálculo de comparativos/prorrateos |
| Integración | Vitest + Supabase local (Docker) | RPCs, políticas RLS (matriz tenants×roles), triggers de auditoría, máquina de estados de suscripción |
| Contrato | Spec OpenAPI vs implementación | Toda la API pública |
| E2E | Playwright | Los 5 casos de uso del §4 (smoke en cada deploy; suite completa nightly) |
| Seguridad | Suite RLS + escaneo deps + headers | Gate de release (doc 09 §9) |
| Carga | k6 (V2) | `/query` y dashboards con dataset de 1M filas, 50 tenants concurrentes |

## 6. Riesgos del producto y mitigaciones

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Time-to-value lento mata la conversión del trial | Media | Alto | Importador Excel como primer flujo; dashboard autogenerado; onboarding asistido de 30 min |
| Complejidad Azure/PBI genera carga de soporte | Alta | Medio | Wizard con validación por paso + guías con capturas + errores accionables; es también barrera de entrada para competidores |
| Un solo desarrollador/equipo pequeño vs. alcance | Alta | Alto | Fases estrictas; nada fuera del gate de fase; módulos como plugins (widgets, conectores, pasarelas, canales) para paralelizar después |
| Costos de IA erosionan margen | Media | Medio | Cuotas por plan, cache, modelos económicos por tarea |
| Dependencia de Supabase | Baja | Alto | Postgres estándar + migraciones portables; RLS/PostgREST son open source; plan de salida documentado |
| Churn temprano por dashboards vacíos | Media | Alto | Health score + playbook CS + alertas internas de inactividad (dogfooding de las propias alertas) |
| Pasarelas locales con webhooks poco fiables | Media | Medio | Capa de normalización + log crudo `eventos_pago` + reconciliación diaria programada |

## 7. Dependencias externas

Azure AD / Power BI REST API y capacidad Embedded del cliente (A/F-SKU) · Supabase (Auth, RLS, Edge Functions, Vault, Realtime, pg_cron) · Vercel · Resend (dominio verificado) · Pasarelas (cuentas y aprobación de comercio por país) · Anthropic API · Google OAuth (verificación de app para scope Sheets).

## 8. Oportunidades propuestas proactivamente (añadidas al roadmap)

1. **Analytics Embedded (V3)** — los clientes incrustan dashboards de Analytics en *sus* productos con API keys de embed y theming: abre el mercado B2B2C y ARPUs de $1K+/mes. Palanca principal del salto a $50K–$100K MRR.
2. **Marketplace de plantillas y conectores (V3)** — plantillas de dashboards/reportes por función (finanzas, ventas, operaciones — siempre genéricas) creadas por partners con revenue share: contenido que vende solo y refuerza el canal.
3. **Modo Grupo Empresarial (V2)** — dashboard consolidado cross-empresa para holdings (suma sucursales/razones sociales con eliminaciones simples): el ICP latinoamericano está lleno de grupos familiares multi-empresa; justifica el plan Business por sí solo.
4. **Snapshots y "viaje en el tiempo" de KPIs (V2)** — foto diaria de KPIs clave para comparar "cómo se veía el mes el día 15 vs. hoy": único frente a BI tradicional, barato de construir (agregados diarios), alto valor para juntas directivas.
5. **Score de salud de datos (V1, barato)** — semáforo por dataset (frescura, completitud, errores ETL recientes) visible en dashboards: genera confianza (el #1 killer de productos BI es "no le creo a esa cifra") y reduce churn silencioso.
6. **Certificación de partners (comercial, V2)** — programa formal para consultoras (formación + badge + leads compartidos): multiplica la fuerza de ventas sin nómina.

## 9. Métricas de gestión del roadmap

Velocidad por fase revisada quincenalmente; cada feature liberada debe reportar a una métrica norte (activación, retención, expansión o margen) definida en su spec — si no mueve ninguna, no entra al sprint. Post-launch review a 30 días: uso real vs. hipótesis del RICE (recalibra la priorización siguiente).
