# 05 — Módulo Power BI (Administración + Visualizador Embedded)

Diferenciador estratégico del producto: muchas empresas del ICP ya invirtieron en Power BI pero no tienen cómo **distribuirlo con control** (usuarios de negocio sin licencia Pro, clientes externos, seguridad por fila, auditoría). Analytics resuelve la última milla.

---

## A. Administración de Power BI

### 1. Objetivo de negocio
Capturar a las empresas con inversión previa en Power BI (mercado enorme y desatendido en LATAM) y anclar el plan Professional/Business: el embedding es la funcionalidad "pagable" más clara del producto.

### 2. Objetivo funcional
Consola donde el administrador del tenant: configura la conexión Azure AD, sincroniza workspaces/reportes/dashboards/datasets, decide qué se publica dentro de Analytics, asigna permisos por usuario/rol, define identidades RLS, y consulta actividad e historial.

### 3. Flujo de usuario
1. `/powerbi/configuracion` → wizard de conexión: Tenant ID + Client ID + Client Secret (service principal) → botón "Probar conexión" → guía paso a paso enlazada (crear app en Azure, permisos `Power BI Service`, habilitar service principal en el portal de administración de PBI).
2. Conexión válida → "Sincronizar" → lista workspaces accesibles; el admin selecciona cuáles administrar.
3. Por workspace: tabla de reportes/dashboards/datasets sincronizados (nombre, tipo, dataset, última sync).
4. Por reporte: activar/desactivar publicación, configurar (página inicial, panel de filtros visible, filtros fijos), asignar permisos (usuarios/roles) y — si el dataset PBI tiene RLS — mapear roles RLS y plantilla de identidad (`{{email}}`, `{{org_slug}}`, atributo personalizado).
5. Pestaña "Actividad": log de visualizaciones, tokens generados, exportes (desde `pbi_tokens_log` + auditoría).
6. Historial/versionado: cada cambio de configuración queda auditado con antes/después; restaurable.

### 4. Reglas de negocio
- Una configuración Azure AD por organización (ampliable a varias en Enterprise).
- El client secret se guarda **solo** en Supabase Vault (`secreto_ref`); nunca viaja al frontend ni aparece en logs. En UI se muestra `••••` + fecha de expiración con alerta 30 días antes.
- Sin permiso explícito (`pbi_permisos`) un usuario no ve el reporte — deny by default.
- Número de reportes publicables limitado por plan (3 / 20 / ilimitado).
- Sincronización manual + automática diaria; reportes eliminados en PBI se marcan inactivos (nunca se borran registros con historial).
- El modo `master_user` (usuario maestro con licencia Pro) se soporta como alternativa documentada, pero el wizard recomienda service principal.

### 5. Diseño de interfaz
- Wizard de conexión: pasos numerados con capturas (patrón Centro de Ayuda contextual), validación en vivo por paso.
- Listas maestras con `DataTable` TailAdmin: workspaces → drill a reportes; badges de estado (Publicado / Oculto / Sin permisos / Dataset con RLS).
- Configurador de permisos: modal con dos tabs (Usuarios | Roles), buscador, multi-select con chips.
- Panel de actividad: tabla filtrable + mini-gráfico de vistas por día (ApexCharts sparkline).

### 6. Arquitectura técnica
```
Frontend admin ──▶ Edge Function pbi-admin ──▶ Azure AD (client_credentials)
                                            ──▶ Power BI REST API
                     │  GET /groups (workspaces), /reports, /datasets, /dashboards
                     ▼
              tablas pbi_* (metadatos sincronizados, cache local)
```
- `pbi-admin` (Edge Function): única pieza con acceso al secret (lee Vault con service_role). Expone: `probar-conexion`, `sincronizar`, `listar-*`. Aplica caché de token AAD (55 min) por organización.
- La sincronización es **upsert** por GUID; se registra `sincronizado_en`.
- Rate limiting hacia la API de Power BI (max 200 req/hora por tenant) para no agotar los límites de Microsoft.

### 7. Modelo de datos
`pbi_configuraciones`, `pbi_workspaces`, `pbi_reportes`, `pbi_permisos`, `pbi_tokens_log` (doc 03 §6). RLS: solo rol con permiso `pbi.administrar` lee/escribe configuración; `pbi_configuraciones` sin acceso PostgREST de escritura (solo Edge Function).

### 8. APIs
- `POST /functions/v1/pbi-admin/probar-conexion`
- `POST /functions/v1/pbi-admin/sincronizar` → `{workspaces: n, reportes: n, datasets: n}`
- CRUD PostgREST sobre `pbi_reportes.configuracion`, `pbi_permisos` (RLS `pbi.administrar`).

### 9. Estrategia de implementación
MVP: conexión service principal + sync + publicar/ocultar + permisos por usuario. V1: permisos por rol, RLS identities, log de actividad. V2: multi-configuración AAD, alerta de expiración de secret, modo master user.

### 10. Criterios de aceptación
- Con credenciales válidas, "Probar conexión" responde éxito y lista ≥1 workspace en < 10 s.
- Un secret inválido/expirado produce mensaje accionable ("El secreto expiró; genera uno nuevo en Azure Portal → …"), nunca un error crudo.
- Un usuario sin `pbi_permisos` no ve el reporte ni en el menú ni por URL directa (403).
- Cada generación de token queda en `pbi_tokens_log` con usuario y reporte.

### 11. Casos de prueba
| Caso | Entrada | Esperado |
|---|---|---|
| Secret rotado en Azure | Sync con secret viejo | Estado "conexión fallida" + notificación al admin; reportes ya embebidos siguen hasta expirar token |
| Workspace revocado al service principal | Sync | Workspace marcado inaccesible; reportes inactivos; aviso |
| Permiso por rol + usuario suspendido | Usuario con membresía suspendida abre reporte | 403; auditado |
| Límite de plan | Professional publica el 4º reporte | Bloqueo suave + nudge upgrade |

### 12. Riesgos
Dependencia de Azure AD/PBI API (mitigar: mensajes de error accionables + guía paso a paso — el 80 % del soporte será de configuración Azure); cambios de la API de Microsoft (encapsulados en `pbi-admin`); costos de capacidad Embedded del cliente (documentar que la capacidad A-SKU/F-SKU es del cliente, no de Analytics).

### 13. Impacto retención/monetización
Ancla del pricing: quien embebe Power BI para su operación no cancela (los reportes viven en Analytics). Los límites por plan (3/20/∞) generan la ruta de upgrade más clara del producto.

---

## B. Visualizador Embedded

### 1. Objetivo de negocio
Que el usuario final consuma Power BI **dentro** de Analytics con la seguridad, branding y auditoría de la plataforma — sin licencias Pro por usuario ni acceso al portal de Microsoft.

### 2. Objetivo funcional
Renderizar reportes/dashboards de PBI embebidos con: token embedded auto-renovado, filtros dinámicos (por usuario/empresa/sucursal), RLS de dataset, pantalla completa, exportación, eventos y refresh — configurables por reporte.

### 3. Flujo de usuario
1. Usuario abre `/powerbi` → grilla de tarjetas con los reportes a los que tiene permiso (miniatura, nombre, workspace).
2. Clic → `/powerbi/ver/:id` → el visor solicita token → renderiza el reporte con la configuración del admin (página inicial, panel de filtros, filtros fijos + filtros dinámicos del contexto del usuario).
3. Barra de acciones: pantalla completa, refrescar datos, exportar (PDF/PPTX si el admin lo habilitó), restablecer filtros.
4. El token se renueva solo, sin parpadeo, antes de expirar; la sesión de visualización se audita (inicio, duración, exportes).
5. Un reporte PBI también puede vivir como **widget** dentro de un dashboard de Analytics (tipo `powerbi` del constructor).

### 4. Reglas de negocio
- Tokens embedded: TTL 60 min, renovación proactiva al 80 % de vida; máximo alcance = 1 reporte + identidad efectiva del usuario (nunca tokens multi-reporte para usuarios finales).
- Filtros dinámicos inyectados server-side en la generación del token cuando son de seguridad (RLS identity); los filtros de conveniencia (fecha, sucursal) se aplican client-side vía SDK y son visibles/modificables solo si el admin lo permite.
- Identidad efectiva: `username` = plantilla resuelta (`{{email}}` → email del usuario), `roles` = `rls_roles` del permiso, `datasets` = dataset del reporte.
- Exportación deshabilitada por defecto; al habilitarla queda auditada por usuario.
- Si el tenant no tiene capacidad Embedded activa, el visor muestra el estado y guía (no un error críptico).

### 5. Diseño de interfaz
- Galería de tarjetas (patrón `cards` TailAdmin) con búsqueda y filtro por workspace.
- Visor: contenedor 16:9 fluido, toolbar propia de Analytics (no la de PBI) para mantener el design system; loading con skeleton + logo del tenant; pantalla completa con API Fullscreen del navegador.
- Estados: sin permiso (403 ilustrado), token fallido (reintentar), capacidad pausada (aviso con doc), reporte eliminado en PBI (aviso al admin).
- Modo oscuro: si el reporte tiene tema oscuro definido en `configuracion`, se aplica `theme` del SDK.

### 6. Arquitectura técnica
```
Visor (powerbi-client-react)
   │ 1. POST /functions/v1/pbi-token-service {reporte_id}
   ▼
pbi-token-service (Edge Function)
   1. Valida JWT del usuario + pbi_permisos (deny by default)
   2. Token AAD (client_credentials, cache 55 min por org)
   3. POST /GenerateToken con EffectiveIdentity (username, roles, dataset)
   4. Registra en pbi_tokens_log
   5. → {embed_token, embed_url, expira_en}
```
- El SDK (`powerbi-client-react`) maneja eventos: `loaded`, `rendered`, `error`, `dataSelected` → se reportan a auditoría/analytics de producto.
- Renovación: `setAccessToken()` con el token nuevo antes de expirar (sin re-render).
- Widget `powerbi` del constructor reutiliza el mismo servicio con `h`/`w` del grid.

### 7. Modelo de datos
`pbi_reportes.configuracion` (por reporte: página inicial, panel filtros, exportar, tema), `pbi_permisos` (rls_roles, plantilla identidad), `pbi_tokens_log`.

### 8. APIs
- `POST /functions/v1/pbi-token-service` → token embedded (única API; todo lo demás es SDK client-side).
- Webhook interno opcional `pbi.token_error` → notificación al admin cuando fallan >N tokens/hora.

### 9. Estrategia de implementación
MVP: visor con token service + permisos + pantalla completa. V1: RLS identities, filtros dinámicos, renovación proactiva, exportación. V2: widget en constructor, temas, eventos avanzados (`dataSelected` → drill a datasets de Analytics).

### 10. Criterios de aceptación
- Un usuario con permiso ve el reporte en < 5 s (p95, capacidad activa).
- Con RLS mapeado, dos usuarios de distinta sucursal ven cifras distintas del mismo reporte (test con dataset de prueba).
- Tras 60+ min con el visor abierto, el reporte sigue operativo sin recarga manual.
- Al revocar el permiso, el siguiente request de token devuelve 403 (≤ 60 s de gracia por token vigente).

### 11. Casos de prueba
| Caso | Entrada | Esperado |
|---|---|---|
| Token expirado a mitad de sesión | Reloj avanzado 61 min | Renovación silenciosa; sin parpadeo ni pérdida de filtros |
| Identidad RLS sin rol en dataset | `rls_roles` vacío en dataset con RLS obligatorio | Error claro al admin ("el dataset exige rol RLS"); usuario ve estado amigable |
| Embed por URL directa sin permiso | GET /powerbi/ver/:id ajeno | 403 + auditoría de intento |
| Capacidad pausada | Admin pausó A-SKU en Azure | Estado "capacidad pausada" con enlace a guía |

### 12. Riesgos
Costo de capacidad Embedded (del cliente; calculadora en el Centro de Ayuda para dimensionar A-SKU); límites de generación de tokens de Microsoft (cache AAD + renovación proactiva, no polling); confusión RLS de PBI vs RLS de Analytics (nomenclatura cuidadosa en UI y docs).

### 13. Impacto retención/monetización
El visor convierte a Analytics en **el portal de BI de la empresa** (todos los usuarios entran a diario). Es la funcionalidad con mayor disposición a pagar del ICP y el argumento central del outbound ("distribuye tu Power BI sin licencias Pro por usuario").
