# 07 — Módulos de Plataforma

Administración, Centro de Ayuda, Notificaciones, Auditoría, Branding/Personalización y lineamientos UX/UI transversales.

---

## A. Administración (usuarios, roles, empresas, configuración)

### Objetivo de negocio
El admin del tenant debe poder autogestionarse (invitar, permisos, límites, facturación) sin tickets de soporte: a $49–$399/mes el soporte manual mata el margen.

### Objetivo funcional y alcance
- **Usuarios:** invitar por email (magic link de invitación), asignar rol y sucursales, suspender/reactivar, reenviar invitación, ver último acceso y sesiones activas (revocables).
- **Roles y permisos:** roles de sistema (Propietario, Administrador, Editor, Analista, Lector) no editables; roles personalizados (Business+) con matriz de permisos por módulo×acción.
- **Empresas y sucursales:** CRUD según plan; asignación de usuarios a sucursales (restringe datos vía filtros obligatorios y `membresias.sucursales`).
- **Configuraciones:** zona horaria, moneda, idioma, formato de fechas/números, primer día de semana, variables propias del tenant (`organizaciones.configuracion`) accesibles como `{{variable}}` en reportes y notificaciones.
- **Plan y facturación:** plan actual, medidores de consumo (`uso_recursos` vs límites, barras de progreso), historial de facturas con PDF, cambio de plan (upgrade inmediato prorrateado / downgrade al fin del ciclo), método de pago (delegado a la pasarela — nunca almacenamos tarjetas).
- **Seguridad:** política de MFA (opcional/obligatoria por rol), dominios permitidos para auto-join, expiración de sesión, visor de auditoría.

### Reglas de negocio clave
- Siempre debe existir ≥1 Propietario activo; el último no puede suspenderse ni bajar de rol.
- Invitaciones expiran a 7 días; usuario invitado cuenta contra el límite del plan al **aceptar**.
- Cambio de rol → revocación de sesiones del usuario (fuerza re-emisión de JWT con claims nuevos).
- Downgrade bloqueado si el uso excede el plan destino; la UI lista exactamente qué sobra.

### Flujo de usuario (invitación)
Admin → Usuarios → "Invitar" → email + rol + sucursales → email con magic link (branding del tenant) → invitado crea perfil (o entra con Google/Microsoft) → aterriza en onboarding del tenant.

### Interfaz
Sección `/administracion` con sub-navegación lateral (patrón AppSidebar anidado); tablas TailAdmin con acciones por fila; matriz de permisos con switches agrupados por módulo; medidores de consumo con `ProgressBar` + umbral 80 % en warning.

### Criterios de aceptación / pruebas
- Invitación completa e2e < 2 min; magic link expirado muestra reenvío.
- Test RLS: Editor no accede a `/administracion/usuarios` (guard UI) ni a los endpoints (RLS/permiso).
- Al suspender un usuario, sus sesiones mueren < 60 s (revocación + TTL corto de JWT).

### Impacto SaaS
Roles/permisos y multi-sucursal son requisitos de compra del segmento Business (deal-breakers). Los medidores de consumo son el vendedor silencioso del upgrade.

---

## B. Centro de Ayuda

### Objetivo de negocio
Deflectar soporte (margen) y acelerar activación (conversión trial→pago). La documentación es parte del producto, no un anexo.

### Alcance funcional
- **Base de conocimiento** en `/ayuda`: categorías jerárquicas con audiencias (usuario / administrador / desarrollador), artículos Markdown con capturas y video embebido, versionado de artículos, FAQs, guías paso a paso.
- **Búsqueda inteligente:** full-text español (`tsvector` ya en el modelo) + búsqueda semántica con embeddings (pgvector) en V2; resultados agrupados por tipo (artículo, FAQ, video, endpoint API).
- **Ayuda contextual:** botón "?" en cada pantalla abre panel lateral con artículos cuya `contexto_ruta` coincide con la ruta actual; tooltips en campos complejos (componente Tooltip TailAdmin).
- **Walkthroughs de primer uso:** tours guiados (biblioteca ligera tipo driver.js) disparados por evento (primer login, primera vez en el constructor, primera integración); reanudables y desactivables; checklist de activación persistente en el dashboard.
- **Documentación API para desarrolladores:** referencia generada desde OpenAPI (doc 08) con ejemplos por lenguaje, guía de autenticación y webhooks.
- **Documentación de administradores:** guías de Azure/Power BI, SSO, dominios de correo, seguridad.

### Arquitectura
Contenido en `ayuda_articulos` (editable por el equipo SOLTEC vía panel interno con rol de plataforma); render Markdown con sanitización; los mismos artículos alimentan al asistente IA (doc 10) como contexto RAG.

### Criterios de aceptación
- Búsqueda "importar excel" retorna la guía de ETL en top-3.
- El panel contextual del constructor muestra artículos del constructor, no genéricos.
- Un artículo despublicado deja de aparecer en búsqueda y contextos al instante.

### Impacto SaaS
Cada ticket deflectado ≈ $10–15 de margen recuperado; los walkthroughs suben activación (métrica norte: primer dashboard < 1 día).

---

## C. Notificaciones

### Objetivo funcional
Hub multicanal: **in-app** (campana + Realtime), **email** (Resend), **Slack/Teams** (webhooks de canal), **SMS** (Twilio, solo alertas críticas, Business+), **push web** (V2), **webhooks salientes** (doc 03 §7). Tipos: alertas de datos, reportes programados, ETL, facturación, sistema, invitaciones.

### Reglas de negocio
- Preferencias por usuario×tipo×canal (`notificacion_preferencias`); facturación y seguridad no son desactivables para Propietarios.
- Digest opcional: agrupar in-app/email en resumen diario (anti-fatiga).
- Todo envío queda en `notificaciones` con estado (`pendiente/enviada/fallida/leida`), reintentos ×3 con backoff; el servicio **nunca lanza** (convención Soltec: retorna `{ok}` y registra).
- Plantillas de email con branding del tenant (logo, color primario), en el idioma del receptor.

### Arquitectura
Productores insertan en `notificaciones` (estado `pendiente`) → `notificaciones-dispatcher` consume vía `trabajos_cola` → adaptadores por canal (mismo patrón puertos/adaptadores que pagos). In-app se entrega por Realtime al canal `usuario:{id}`.

### Criterios de aceptación
- Alerta disparada → in-app < 5 s, email < 60 s.
- Usuario que desactivó email de ETL no recibe correos de ETL, pero sí in-app.
- Fallo de Resend no afecta al request del usuario (fire-and-forget + reintentos en cola).

### Impacto SaaS
Las notificaciones son el canal de re-engagement (traen al usuario de vuelta). Slack/Teams y SMS son diferenciadores de plan.

---

## D. Auditoría

### Objetivo funcional
Bitácora inmutable de **cambios** (trigger genérico: antes/después por tabla), **accesos** (logins, visualizaciones de dashboards/reportes/PBI, exportes, generación de tokens) y **administración** (permisos, planes, configuración). Visor con filtros (usuario, módulo, acción, rango de fechas), detalle diff antes/después, y exportación CSV.

### Reglas de negocio
- Solo lectura absoluta: sin UPDATE/DELETE para ningún rol de aplicación (solo el job de retención elimina particiones vencidas).
- Retención por plan: 30 d / 90 d / 1 año / personalizada.
- Los eventos de acceso de lectura se registran por lote (buffer 30 s) para no penalizar navegación.
- El visor respeta permiso `auditoria.ver` (Administrador+).

### Interfaz
`/administracion/auditoria`: tabla con filtros combinables, diff viewer (JSON lado a lado con resaltado), export CSV asíncrono.

### Criterios de aceptación
- Editar un dashboard genera evento con `antes/despues` correctos.
- Un intento de acceso denegado (403) queda registrado con IP y ruta.
- Export de 100K eventos llega por notificación con enlace firmado.

### Impacto SaaS
Requisito de compra en Business/Enterprise (compliance) y costo de cambio (historial no exportable a competidores).

---

## E. Branding y personalización por cliente

### Alcance
Logo (claro/oscuro), favicon, color primario/secundario (inyectados como `--color-brand-*` sobre los tokens Tailwind del template), remitente de email propio (verificación de dominio en Resend guiada), **white-label** (Business+): dominio propio (`analytics.cliente.com` vía dominios custom de Vercel + tabla `branding.dominio_personalizado` para resolver tenant por host), ocultar marca SOLTEC (Enterprise).

### Reglas
- Colores validados por contraste WCAG AA contra fondos claro/oscuro; si falla, se sugiere el ajuste más cercano accesible.
- El branding aplica a: app, emails, reportes PDF exportados, enlaces públicos de dashboards.

### Impacto SaaS
White-label habilita el canal de partners/consultoras (revenden con su marca) — pieza clave del camino a $20K+ MRR.

---

## F. Lineamientos UX/UI transversales

- **Base:** design system TailAdmin (`components/ui`) + tokens de `src/index.css`; prohibido introducir colores/tamaños arbitrarios (se usan `brand-*`, `text-theme-*`).
- **Dark mode:** obligatorio en todo componente nuevo (variante `dark:` ya configurada); gráficos con paletas duales.
- **Responsive:** desktop-first para módulos de trabajo (constructor, ETL) con degradación funcional en móvil (consumo: dashboards, notificaciones, aprobaciones); breakpoints del template.
- **Accesibilidad:** WCAG 2.1 AA — foco visible, navegación por teclado en tablas y modales, `aria-*` en componentes interactivos, contraste validado (incluye branding del tenant).
- **Estados obligatorios por vista:** loading (skeletons, nunca spinner de página), vacío (ilustración + CTA de siguiente acción), error (mensaje accionable + reintentar), sin-permiso (403 ilustrado).
- **Microinteracciones:** transiciones 150–200 ms, toasts de confirmación, optimistic UI en acciones reversibles, focos animados en onboarding.
- **i18n:** es/en desde MVP; textos siempre por claves (nunca hardcodeados).
- **Rendimiento:** LCP < 2,5 s, code-splitting por feature, imágenes lazy, listas virtualizadas en tablas > 200 filas.
