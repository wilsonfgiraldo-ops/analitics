# 06 — Motor de Integraciones y ETL

Sin datos no hay producto: este módulo determina el *time-to-value* (< 1 día). El primer dato del cliente debe entrar en minutos (subir un Excel), y las fuentes avanzadas (API, BD, SFTP) llegan después sin cambiar el modelo.

---

## A. Motor de Integraciones (conectores)

### 1. Objetivo de negocio
Cada fuente conectada aumenta el costo de cambio y el valor percibido (consolidación = la promesa central). Los límites de fuentes por plan (2/5/15/∞) son palanca de upgrade.

### 2. Objetivo funcional
Catálogo de conectores para traer datos a datasets: archivos (CSV, Excel, JSON, XML), Google Sheets, APIs REST, bases de datos externas (PostgreSQL, MySQL — cubre la mayoría de ERPs/CRMs self-hosted), FTP/SFTP, webhooks entrantes y API pública push. GraphQL como conector REST especializado (V2). Power BI es integración de presentación (doc 05).

### 3. Flujo de usuario
1. `/integraciones` → catálogo de tarjetas por categoría (Archivos, Nube, Bases de datos, API) con buscador.
2. Elegir conector → formulario específico generado desde su JSON Schema (host, credenciales, hoja, ruta, headers…).
3. "Probar conexión" → vista previa de datos (primeras 50 filas) → elegir/crear dataset destino → configurar mapeo (módulo ETL).
4. Definir modo (manual / programado con cron builder amigable: "cada día a las 6:00").
5. La fuente queda en la lista con estado, última sync y acceso a su historial de ejecuciones.

### 4. Reglas de negocio
- Credenciales de fuentes **siempre** en Vault (`secreto_ref`); el frontend nunca las relee (solo re-escribe).
- "Probar conexión" es obligatorio antes de guardar; timeout 15 s.
- Conectores de BD externa: solo lectura (el formulario exige usuario read-only; se valida rechazando DML), allowlist de IP de salida documentada para que el cliente abra firewall.
- Webhooks entrantes: URL única por integración (`/functions/v1/ingesta/{token}`), firma HMAC opcional, rate limit 60 req/min, payloads a staging (nunca directo a `datos_filas`).
- Extracción incremental cuando la fuente lo permite (columna cursor/fecha configurable); si no, full con deduplicación por `hash_fila`.

### 5. Diseño de interfaz
Catálogo tipo marketplace (tarjetas con logo + badge del plan requerido); formularios con validación en vivo; preview en tabla TailAdmin; estado con badges (Activa / Error / Pausada) y último error legible en tooltip.

### 6. Arquitectura técnica
- Cada conector implementa el contrato: `probar() / extraer(cursor?) / esquema()` en `etl-runner` (Edge Function). Registro de conectores = tabla de despacho por `tipo`.
- Fuentes pull se ejecutan vía `trabajos_cola` (pg_cron encola según `cron` del trabajo ETL asociado).
- Google Sheets: OAuth de Google con scope readonly, refresh token en Vault.

### 7–8. Modelo de datos y APIs
`fuentes_datos`, `etl_trabajos` (doc 03 §4, §7). APIs: CRUD PostgREST + `POST /functions/v1/integraciones/probar` + `POST /api/v1/datasets/:id/rows` (push, API key) + `/functions/v1/ingesta/{token}` (webhook).

### 9. Estrategia de implementación
MVP: CSV/Excel (upload). V1: Google Sheets, API REST, webhook entrante, Postgres/MySQL. V2: SFTP/FTP, JSON/XML remotos, GraphQL, plantillas de conectores para ERPs/CRMs populares (config precargada, sigue siendo genérico).

### 10. Criterios de aceptación
- Conectar Google Sheets y ver datos en un dashboard toma < 10 min sin documentación.
- Una credencial inválida produce error accionable, nunca stack trace.
- Una fuente pausada no ejecuta programaciones ni consume cuota.

### 11. Casos de prueba
| Caso | Esperado |
|---|---|
| BD externa con usuario con permisos de escritura | Advertencia y bloqueo del guardado hasta usar usuario read-only |
| Webhook con firma inválida | 401, contado en rate limit, auditado |
| Sheet eliminado en Google | Ejecución `fallido` + notificación; fuente marcada en error |
| API externa devuelve 429 | Reintento con backoff; si persiste, error legible |

### 12. Riesgos
Superficie de soporte amplia (mitigar: pocos conectores excelentes > muchos mediocres; errores accionables; guías por conector en el Centro de Ayuda). Seguridad de credenciales (Vault + solo lectura + IP allowlist).

### 13. Impacto retención/monetización
Cada fuente adicional conectada reduce churn de forma medible (métrica de health score). Límite de fuentes = segunda palanca de upgrade tras Power BI.

---

## B. Motor ETL / Importación masiva

### 1. Objetivo de negocio
Reemplaza el "copiar-pegar-limpiar en Excel" — el dolor más universal del ICP. Es también la garantía de calidad de datos: dashboards confiables = renovación de suscripción.

### 2. Objetivo funcional
Pipeline configurable sin código: extracción (archivo/fuente) → **validaciones** (requerido, tipo, rango, formato, catálogo) → **transformaciones** (trim, mayúsculas, fecha, número, fórmulas simples, split/concat) → **homologaciones** (mapeo de valores origen→destino, p. ej. unificar nombres de sucursales) → carga (insertar/upsert/reemplazar) con historial, errores fila a fila, programación y notificaciones.

### 3. Flujo de usuario
1. Desde un dataset: "Importar datos" → subir archivo (drag & drop, `react-dropzone` ya en el stack) o elegir fuente conectada.
2. **Paso 1 — Vista previa:** detección automática de encabezados, tipos y delimitador; el usuario corrige si hace falta.
3. **Paso 2 — Mapeo:** columnas origen → campos del dataset (auto-match por nombre con score); crear campos nuevos inline.
4. **Paso 3 — Reglas:** validaciones por campo + transformaciones + homologaciones (editor tabla: valor origen → valor destino; sugerencias por valores encontrados).
5. **Paso 4 — Ejecución:** dry-run automático sobre una muestra (100 filas) con resumen de errores → confirmar → ejecución real en cola con barra de progreso (Realtime).
6. Resultado: resumen (leídas/válidas/cargadas/errores), descarga de **archivo de errores** (mismas columnas + columna motivo) para corregir y reintentar solo los fallidos.
7. El mapeo queda guardado como `etl_trabajo` reutilizable y programable.

### 4. Reglas de negocio
- Archivo máx.: 50 MB Starter, 200 MB Professional, 1 GB Business (validado antes de subir).
- Modo `reemplazar` exige confirmación tipada del nombre del dataset (destructivo) y crea snapshot lógico previo (recuperable 7 días).
- Umbral de aborto: si > 50 % de filas inválidas, la ejecución se marca `fallido` sin cargar nada (evita medio-cargas basura); configurable.
- `upsert` requiere campo(s) clave definidos en el mapeo; duplicados dentro del archivo → gana la última fila y se reporta.
- Homologaciones son del tenant (reutilizables entre trabajos); las validaciones viven en el trabajo.
- Toda ejecución queda en `etl_ejecuciones` + auditoría; los errores fila a fila en `etl_errores` (retención 90 días).

### 5. Diseño de interfaz
Wizard de 4 pasos con stepper; tabla de preview con celdas inválidas resaltadas en rojo y tooltip del motivo; editor de homologaciones tipo hoja de cálculo; progreso con streaming de contadores; estado final con tarjetas de resumen (patrón métricas TailAdmin).

### 6. Arquitectura técnica
- Upload directo a Storage (URL firmada) → `trabajos_cola` → `etl-runner`: parse en streaming (CSV: `csv-parse`; Excel: SheetJS; JSON/XML: parsers nativos/`fast-xml-parser`), procesamiento por lotes de 1.000 filas, `COPY`/insert batch a staging → validación SQL set-based → merge a `datos.datos_filas`.
- Progreso publicado vía Realtime (`org:{id}:etl:{ejecucion_id}`).
- Idempotencia: ejecución ligada a hash del archivo; re-subir el mismo archivo advierte duplicado.

### 7–8. Modelo de datos y APIs
`etl_trabajos`, `etl_ejecuciones`, `etl_errores`, staging (doc 03 §7). APIs: RPC `iniciar_etl(trabajo_id, archivo?)`; `GET etl_ejecuciones` (PostgREST); `GET /api/v1/etl/ejecuciones/:id` (pública); webhook saliente `etl.completado` / `etl.fallido`.

### 9. Estrategia de implementación
MVP: CSV/Excel manual con mapeo + validaciones básicas + errores descargables. V1: homologaciones, transformaciones, upsert, programaciones, dry-run. V2: JSON/XML, fuentes remotas programadas, snapshots/rollback, plantillas de mapeo compartidas.

### 10. Criterios de aceptación
- Un archivo de 100K filas se procesa en < 3 min con progreso visible.
- El archivo de errores permite corregir y recargar solo las filas fallidas sin duplicar las buenas (dedup por hash).
- Un `reemplazar` cancelado a mitad no deja el dataset en estado intermedio (transaccional por dataset).
- La programación diaria ejecuta, notifica el resumen y actualiza los dashboards dependientes (refresh de MVs).

### 11. Casos de prueba
| Caso | Esperado |
|---|---|
| Excel con fórmulas y celdas combinadas | Se importan valores calculados; combinadas → valor en primera celda + advertencia |
| Fechas ambiguas (01/02/2025) | Formato configurable en el paso 1; default por locale del tenant; preview muestra interpretación |
| Archivo con 60 % filas inválidas | Aborto por umbral; nada cargado; resumen claro |
| Carga concurrente al mismo dataset | Serializada por lock de dataset; la segunda espera en cola |
| Storage lleno (límite del plan) | Bloqueo antes de subir + nudge de upgrade |

### 12. Riesgos
Memoria en archivos grandes (streaming + lotes, límite duro por plan); calidad de detección de tipos (siempre editable por el usuario); expectativas de "ETL enterprise" (posicionar como importador inteligente, no Informatica).

### 13. Impacto retención/monetización
Es la puerta de entrada de datos del onboarding (time-to-value). Programaciones ETL = hábito operativo del cliente = retención. Límites de tamaño/trabajos programados diferencian planes.
