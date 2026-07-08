# 08 — APIs

Dos superficies: **interna** (SPA → PostgREST + Edge Functions, JWT de Supabase Auth) y **pública** (`/api/v1`, API keys, para integraciones de clientes — Professional+). Este documento especifica la pública; la interna sigue las mismas convenciones.

## 1. Principios

- **REST + JSON**, versionado por ruta (`/api/v1`); cambios breaking → `/api/v2` con 12 meses de convivencia. Cambios aditivos no versionan.
- **OpenAPI 3.1 como contrato primero:** el spec vive en el repo (`api/openapi.yaml`), genera la documentación (Centro de Ayuda → desarrolladores), los tipos TS compartidos y los tests de contrato en CI.
- Implementada en la Edge Function `api-v1` (router Hono), que traduce a las mismas RPCs/tablas que usa la SPA — una sola lógica de negocio.

## 2. Autenticación y autorización

| Mecanismo | Uso |
|---|---|
| **API Key** (`Authorization: Bearer sk_live_…`) | Servidor-a-servidor. Hash SHA-256 en `api_keys`; scopes (`lectura`, `escritura`, `etl`, `webhooks`); expiración y revocación; `ultima_uso` para higiene |
| **JWT Supabase** | La SPA y usuarios finales; claims `org_id`/`rol`/`permisos` (doc 03 §10) |
| **OAuth 2.0 client_credentials** | Enterprise/partners que integran a escala (V2) |

La API key resuelve `org_id` server-side; **todas** las consultas corren con RLS activa (la Edge Function usa un rol Postgres restringido con `request.jwt.claims` inyectados, no `service_role`).

## 3. Endpoints (núcleo v1)

```
GET    /api/v1/ping                        # salud simple
GET    /api/v1/health                      # DB, storage, colas, proveedores

# Datasets y datos
GET    /api/v1/datasets                    # lista (paginada)
POST   /api/v1/datasets                    # crear
GET    /api/v1/datasets/:id
GET    /api/v1/datasets/:id/rows           # filtros + paginación por cursor
POST   /api/v1/datasets/:id/rows           # push de datos (lotes ≤ 1.000 filas)
DELETE /api/v1/datasets/:id/rows           # por filtro (requiere scope escritura)

# Consultas (mismo AST del constructor)
POST   /api/v1/query                       # {dataset_id, metricas, dimensiones, filtros…}

# Dashboards y reportes
GET    /api/v1/dashboards
GET    /api/v1/dashboards/:id/widgets/:wid/data
GET    /api/v1/reportes
POST   /api/v1/reportes/:id/export         # 202 {ejecucion_id}
GET    /api/v1/ejecuciones/:id             # estado + archivo_url firmada

# ETL
POST   /api/v1/etl/trabajos/:id/ejecutar   # 202
GET    /api/v1/etl/ejecuciones/:id

# Administración (scope admin)
GET    /api/v1/usuarios
POST   /api/v1/usuarios/invitar
GET    /api/v1/auditoria                   # filtros: usuario, accion, desde, hasta

# Webhooks salientes (gestión)
GET/POST/DELETE /api/v1/webhooks
POST   /api/v1/webhooks/:id/test
```

## 4. Convenciones de request/response

**Paginación por cursor** (estable ante inserciones):
```
GET /api/v1/datasets/:id/rows?limit=100&cursor=eyJpZCI6MTAwfQ
→ { "data": [...], "pagination": { "next_cursor": "…", "has_more": true } }
```

**Filtros y ordenamiento:**
```
?filter[campo]=valor            # igualdad
?filter[fecha][gte]=2026-01-01  # operadores: eq, neq, gt, gte, lt, lte, like, in
?sort=-fecha,cliente            # '-' = descendente, múltiples campos
```

**Errores — RFC 9457 (Problem Details), código estable + mensaje humano:**
```json
{
  "type": "https://docs.soltec-analytics.com/errores/limite-plan",
  "title": "Límite del plan alcanzado",
  "status": 403,
  "code": "plan_limit_reached",
  "detail": "Tu plan Professional permite 5 fuentes de datos; tienes 5.",
  "instance": "/api/v1/datasets",
  "request_id": "req_8f3a…"
}
```
Catálogo de códigos: `unauthorized`, `forbidden`, `not_found`, `validation_error` (con array `errors[]` por campo), `plan_limit_reached`, `rate_limited`, `conflict`, `internal_error`. Todo response lleva `X-Request-Id` (correlación con logs).

## 5. Rate limiting

| Plan | Límite sostenido | Ráfaga |
|---|---|---|
| Professional | 10K req/mes, 60 req/min | 120 |
| Business | 100K req/mes, 300 req/min | 600 |
| Enterprise | Contractual | — |

Token bucket por API key (contadores en Postgres `unlogged table`; Upstash Redis si el volumen lo pide). Headers estándar: `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`; exceso → `429` + `Retry-After`. El consumo mensual alimenta `uso_recursos` (visible en el panel de plan).

## 6. Webhooks salientes

- Eventos: `etl.completado`, `etl.fallido`, `reporte.generado`, `alerta.disparada`, `dataset.actualizado`, `suscripcion.cambiada`.
- Entrega: POST JSON con firma `X-Analytics-Signature: t=<ts>,v1=HMAC-SHA256(secreto, ts + '.' + body)` (anti-replay: rechazar |ts−now| > 5 min).
- Reintentos: 5 intentos con backoff exponencial (1 m → 16 m); log completo en `webhook_entregas`; endpoint con >90 % fallos 24 h → auto-pausa + notificación.
- `POST /webhooks/:id/test` envía evento de prueba.

## 7. Logs y observabilidad de API

Cada request: `request_id`, api_key (prefijo), org, ruta, status, latencia → tabla `api_logs` (particionada, retención 30 d) + métricas agregadas a `uso_recursos`. Panel interno de errores 5xx por endpoint; alerta a SOLTEC si error rate > 2 % en 5 min.

## 8. Criterios de aceptación y pruebas

- El spec OpenAPI valida contra la implementación en CI (test de contrato); drift = build rojo.
- API key revocada → 401 en < 5 s (sin caché de auth).
- Test de aislamiento: key del tenant A con `?filter[org_id]=B` → los datos de B jamás aparecen (RLS, no filtros de aplicación).
- 429 respeta `Retry-After`; tras la ventana, el request pasa.
- Paginación estable: insertar filas entre páginas no duplica ni omite resultados.

## 9. Riesgos

Abuso de `POST /query` con consultas caras (mitigar: mismo validador de AST + timeout 15 s + costo estimado antes de ejecutar); claves filtradas en repos de clientes (prefijos detectables `sk_live_`, escaneo con GitHub secret scanning partner program en roadmap; rotación en un clic).

## 10. Impacto SaaS

La API convierte a Analytics en infraestructura del cliente (churn ≈ 0 en cuentas con API activa) y habilita el tier Business (límites de requests como palanca). La documentación pública de API es además un canal SEO para desarrolladores.
