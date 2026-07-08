# 04 — Dashboards y Reportes

Los tres módulos de este documento comparten el mismo motor: el **AST de consulta** (`consulta` JSONB: dataset + métricas + dimensiones + filtros) que se valida y ejecuta en `datos.consultar_dataset()`. Un widget, un reporte y una alerta son la misma consulta con distinta presentación.

---

## A. Dashboard Ejecutivo

### 1. Objetivo de negocio
Es el "momento aha" del producto y la pantalla que el decisor (CEO/gerente) abre a diario: sostiene la conversión del trial y la retención. Si la gerencia mira el dashboard cada lunes, la suscripción no se cancela.

### 2. Objetivo funcional
Vista consolidada del negocio: KPIs con comparativos, gráficos de tendencia, alertas activas y ranking de dimensiones clave; con filtros globales (fecha, empresa, sucursal) y drill-down.

### 3. Flujo de usuario
1. Usuario entra a `/` → carga el dashboard marcado como predeterminado para su rol.
2. Ve KPIs (valor actual, variación vs. período anterior, mini-sparkline), gráficos y alertas.
3. Ajusta filtros globales (rango de fechas con presets, empresa, sucursal) → todos los widgets se recalculan.
4. Clic en un KPI o barra → **drill-down**: modal con la tabla de detalle filtrada; desde ahí puede exportar o abrir el reporte asociado.
5. Puede alternar comparativo: período anterior / mismo período año anterior / meta.

### 4. Reglas de negocio
- Filtros de sucursal respetan `membresias.sucursales` (el usuario solo ve sus sucursales asignadas).
- Comparativos: variación = `(actual - anterior) / anterior`; división por cero muestra "—" (nunca ∞ ni error).
- Zona horaria y moneda del tenant aplican a todo cálculo de fechas y formato.
- Un dashboard "publicado" es visible según `dashboard_compartidos`; los borradores solo para su creador y administradores.
- Caché de resultados por widget: 5 min (configurable por tenant); botón de refresh manual lo invalida.

### 5. Diseño de interfaz (base TailAdmin)
- Reutiliza los patrones existentes del template: tarjetas de métricas (`EcommerceMetrics`), gráfico de líneas con selector de rango (`StatisticsChart` ya trae date-range picker), tablas (`components/ui/table`), dropdowns y `ChartTab`.
- Layout: fila de 4 KPI cards → fila de 2 gráficos (tendencia + composición) → tabla top-N → panel lateral de alertas.
- Estados: skeleton por widget (nunca spinner de página completa), estado vacío con CTA ("Conecta una fuente de datos"), estado de error por widget con botón reintentar (un widget caído no tumba el dashboard).
- Responsive: KPIs 2×2 en móvil, gráficos apilados; dark mode heredado del ThemeContext.

### 6. Arquitectura técnica
- `useDashboard(id)` (TanStack Query) carga definición; cada widget lanza su propia query `useWidgetData(widget)` → RPC `datos.consultar_dataset(consulta, filtros_globales)`.
- Suscripción Realtime al canal `org:{id}:alertas` para pintar alertas nuevas sin recargar.
- Resultados cacheados en tabla `widget_cache` (hash de consulta+filtros → resultado, TTL) para abaratar dashboards muy vistos.

### 7. Modelo de datos
`dashboards`, `widgets`, `dashboard_compartidos`, `alertas`, `objetivos_kpi` (doc 03 §5, §8).

### 8. APIs
- `GET /dashboards/:id` (PostgREST) · RPC `consultar_dataset` · `GET /api/v1/dashboards/:id/widgets/:wid/data` (API pública, Business+).

### 9. Estrategia de implementación
MVP: KPIs + línea + barra + tabla, filtros de fecha, comparativo período anterior. V1: drill-down, alertas en panel, metas. V2: comparativo YoY, caché distribuida.

### 10. Criterios de aceptación
- Dado un tenant con datos, el dashboard predeterminado carga en < 2 s (p95) con todos los widgets.
- Al cambiar el filtro de fechas, todos los widgets se actualizan y muestran el mismo período.
- Un usuario restringido a la sucursal X nunca ve cifras de la sucursal Y (verificado por test RLS).
- Si un widget falla, los demás renderizan y el fallido muestra reintentar.

### 11. Casos de prueba
| Caso | Entrada | Esperado |
|---|---|---|
| Comparativo con período anterior sin datos | Mes actual con ventas, mes anterior vacío | Variación "—", sin error |
| Filtro cruzado de sucursal | Usuario con `sucursales=[A]` pide sucursal B vía API | 403 / resultado vacío |
| Dataset de 1M filas | KPI de suma con filtro de fecha | Responde < 3 s usando MV o índice `fecha_ref` |
| Timezone | Tenant en GMT-5, filtro "hoy" a las 23:30 local | Incluye ventas del día local, no UTC |

### 12. Riesgos
Consultas lentas en datasets grandes (mitigación: MVs + timeout + límites por plan); sobrecarga visual (mitigación: máx. 12 widgets por dashboard en Starter/Pro).

### 13. Impacto retención/monetización
Es el driver #1 de uso diario (retención). Los límites de dashboards por plan y el drill-down a reportes exportables empujan upgrade Starter→Professional.

---

## B. Constructor de Dashboards

### 1. Objetivo de negocio
Convierte al cliente de consumidor a **creador**: los dashboards que el propio cliente construye son el mayor costo de cambio del producto (lock-in legítimo). Diferenciador frente a reportes estáticos de consultoras.

### 2. Objetivo funcional
Editor visual drag-and-drop donde un usuario sin conocimientos técnicos crea dashboards con: gráficas (línea, barra, pastel), tarjetas KPI, tablas, indicadores con meta, embudos, mapas y series de tiempo — sobre cualquier dataset conectado.

### 3. Flujo de usuario
1. `/dashboards` → "Nuevo dashboard" → nombre + plantilla opcional (galería: Ventas, Finanzas, Operaciones, En blanco — genéricas, se adaptan a los campos del dataset).
2. Editor: canvas de grid (12 columnas) + panel lateral de componentes + panel de propiedades.
3. Arrastra un componente → se abre configurador en 3 pasos: **Datos** (dataset → métrica + agregación → dimensión) → **Filtros** → **Estilo** (colores del branding por defecto, formato, metas/umbrales).
4. Vista previa en vivo con datos reales en cada cambio (debounce 500 ms).
5. Redimensiona/reordena en el grid; deshacer/rehacer (historial local de 50 pasos).
6. "Guardar" (borrador) → "Publicar" → diálogo de compartir (usuarios, roles, enlace público de solo lectura con expiración).

### 4. Reglas de negocio
- Solo campos marcados `es_metrica` aceptan agregaciones (sum, avg, min, max, count, count distinct); solo `es_dimension` agrupan.
- El AST generado se valida server-side (Zod + validación SQL): dataset pertenece al tenant, campos existen, límite ≤ 10.000 filas por consulta, máx. 2 dimensiones por widget.
- Límite de dashboards según plan; al alcanzarlo, el botón "Nuevo" muestra el nudge de upgrade (no desaparece).
- Widget tipo `powerbi` disponible según plan (embebe un reporte del doc 05 como un widget más).
- Enlaces públicos: solo lectura, token aleatorio de 32 bytes, expiración máxima 90 días, revocables, auditados.

### 5. Diseño de interfaz
- Grid con `react-grid-layout` (drag/resize); estética de tarjetas TailAdmin (`ComponentCard`).
- Panel de componentes con iconos y previews en miniatura; buscador.
- Configurador como slide-over derecho (patrón modal existente en TailAdmin), pasos con tabs (`components/ui/tabs`).
- Microinteracciones: snap del grid con guías, sombra al arrastrar, toast al guardar, badge "Borrador"/"Publicado".
- Estado vacío del canvas: ilustración + "Arrastra tu primer componente".

### 6. Arquitectura técnica
- Estado del editor en Zustand (layout, widget seleccionado, historial undo/redo); persistencia optimista con autosave cada 30 s a `dashboards.layout`.
- Cada tipo de widget es un plugin frontend: `{ tipo, icono, ConfigForm, Render, defaults }` — añadir un tipo nuevo no toca el editor.
- Render de gráficos: ApexCharts (ya en el stack); mapas: jVectorMap (ya en el stack, `CountryMap` como referencia).
- La vista previa usa la misma RPC `consultar_dataset` que el dashboard final (sin divergencia editor/runtime).

### 7. Modelo de datos
`dashboards.layout`, `widgets.consulta/visual/posicion`, `dashboard_compartidos`.

### 8. APIs
CRUD PostgREST sobre `dashboards`/`widgets` (RLS con permiso `dashboards.crear/editar`); RPC `duplicar_dashboard(id)`; `GET /publico/dashboards/:token` (Edge Function sin auth, valida token+expiración, respuestas solo lectura).

### 9. Estrategia de implementación
MVP: KPI, línea, barra, tabla + grid + compartir por usuario. V1: pastel, embudo, serie de tiempo, metas, plantillas, enlace público. V2: mapas, widget Power BI, undo/redo completo, autosave colaborativo.

### 10. Criterios de aceptación
- Un usuario Editor crea un dashboard con 4 widgets de tipos distintos en < 10 minutos sin documentación.
- El AST inválido (campo inexistente, dataset ajeno) es rechazado por el servidor con error claro; la UI nunca lo genera.
- El enlace público muestra el dashboard sin sesión y deja de funcionar al revocarlo o expirar.
- Undo/redo restaura exactamente el estado anterior del layout.

### 11. Casos de prueba
| Caso | Entrada | Esperado |
|---|---|---|
| AST manipulado | POST widget con `dataset_id` de otro tenant | 403 por RLS; auditado |
| Límite de plan | Starter con 3 dashboards intenta crear el 4º | Bloqueo suave + nudge de upgrade |
| Autosave con conflicto | Dos editores en el mismo dashboard | Última escritura gana + aviso "X está editando" (Realtime presence) |
| Enlace expirado | GET con token vencido | 410 con página de "enlace expirado" |

### 12. Riesgos
Complejidad del editor (mitigar: plugins + MVP de 4 widgets); rendimiento de preview en vivo (debounce + cache); expectativa de "SQL libre" de usuarios técnicos (mitigar: AST expresivo + API pública para casos avanzados).

### 13. Impacto retención/monetización
Máximo lock-in del producto. Los límites de dashboards/widgets y los tipos premium (mapa, Power BI) son palancas directas de upgrade.

---

## C. Módulo de Reportes

### 1. Objetivo de negocio
Los reportes programados hacen que el producto "aparezca" en la bandeja de la gerencia sin abrir la app → retención estructural. La exportación reemplaza el trabajo manual en Excel → ROI tangible que justifica la suscripción.

### 2. Objetivo funcional
Reportes tabulares configurables (columnas, agrupaciones, subtotales, filtros, orden), con exportación Excel/PDF/CSV, programación automática de envíos, compartir interno y versionado de definiciones.

### 3. Flujo de usuario
1. `/reportes` → lista con búsqueda, etiquetas, última ejecución → "Nuevo reporte".
2. Constructor: elegir dataset → seleccionar columnas (drag para ordenar) → agrupaciones y subtotales → filtros (fijos o "preguntar al ejecutar") → orden → vista previa paginada.
3. Guardar (crea versión 1). Cada guardado posterior incrementa versión; historial consultable y restaurable.
4. **Ejecutar:** en pantalla (tabla paginada) o exportar → trabajo en cola → notificación in-app + descarga desde Storage (URL firmada, 7 días).
5. **Programar:** frecuencia (diaria/semanal/mensual/cron), formato, destinatarios (usuarios, emails externos, canal Slack/Teams), filtros predefinidos → los envíos quedan en `reporte_ejecuciones`.
6. **Compartir:** con usuarios/roles (ven y ejecutan, no editan salvo permiso).

### 4. Reglas de negocio
- Los filtros "preguntar al ejecutar" se solicitan en un modal antes de ejecutar; las programaciones deben tenerlos resueltos.
- Exportes > 50.000 filas solo CSV (Excel/PDF limitados por memoria); > 500.000 filas requiere plan Business.
- Destinatarios externos reciben el archivo adjunto si pesa < 10 MB; si no, enlace firmado. El email sale con remitente del branding del tenant (si está verificado en Resend) o del dominio de la plataforma.
- Versionado: se conservan todas las versiones; restaurar crea una versión nueva (nunca sobrescribe historia).
- Programaciones fallidas 3 veces seguidas → se pausan y se notifica al dueño (evita spam de errores).

### 5. Diseño de interfaz
- Lista con `DataTable` de TailAdmin (búsqueda, orden, paginación — patrones de `components/tables/DataTables`).
- Constructor en layout de 2 paneles: configuración izquierda, preview derecha.
- Modal de programación con resumen legible ("Cada lunes a las 7:00, Excel, a 3 destinatarios").
- Historial de ejecuciones con estados de color (badge success/error/warning de TailAdmin).

### 6. Arquitectura técnica
- Preview: misma RPC `consultar_dataset` con paginación por cursor.
- Exporte: `trabajos_cola` → Edge Function `report-exporter` (streaming a Storage; Excel con `exceljs`, PDF con render HTML→PDF, CSV nativo).
- Programación: `report-scheduler` (pg_cron cada 5 min) calcula `proxima_ejecucion` con la zona horaria del tenant y encola.
- Envío: `notificaciones-dispatcher` (Resend adjunto/enlace; Slack/Teams vía webhook del canal).

### 7. Modelo de datos
`reportes`, `reporte_versiones`, `reporte_programaciones`, `reporte_ejecuciones` (doc 03 §5).

### 8. APIs
CRUD PostgREST + RPC `ejecutar_reporte(id, filtros)` → `ejecucion_id`; `GET /api/v1/reportes/:id/export?formato=csv` (API pública, respuesta 202 + polling o webhook `reporte.generado`).

### 9. Estrategia de implementación
MVP: constructor básico + export Excel/CSV + ejecución manual. V1: PDF, programaciones, destinatarios externos, versionado. V2: filtros "preguntar al ejecutar", Slack/Teams, plantillas de reporte.

### 10. Criterios de aceptación
- Un reporte de 100K filas exporta a CSV en < 60 s y notifica al usuario al terminar.
- La programación "lunes 7:00 America/Bogota" ejecuta a las 12:00 UTC (7:00 local) ±5 min.
- Restaurar la versión 2 de un reporte con versión actual 5 crea la versión 6 idéntica a la 2.
- Un destinatario externo recibe el email con el branding del tenant.

### 11. Casos de prueba
| Caso | Entrada | Esperado |
|---|---|---|
| Exporte gigante | 600K filas en plan Professional | Rechazo con mensaje de límite + CTA upgrade |
| Programación con filtro sin resolver | Guardar programación con filtro "preguntar" | Validación bloquea con mensaje |
| Fallo de envío | Resend cae durante envío | Estado `fallida`, reintento ×3 backoff, luego pausa+aviso |
| Cambio de horario (DST) | Tenant en zona con DST | Ejecución sigue la hora local correcta |

### 12. Riesgos
Costo de generación PDF (mitigar: límites por plan + cola con concurrencia acotada); deliverability de email (dominio verificado, SPF/DKIM vía Resend).

### 13. Impacto retención/monetización
Los reportes programados son el mecanismo anti-churn más fuerte (valor recurrente pasivo). Límites de programaciones y tamaño de exporte diferencian planes.
