# 09 — Seguridad

Modelo de defensa en profundidad: la base de datos (RLS) es la frontera de verdad; funciones y frontend son capas adicionales, nunca la única defensa.

## 1. OWASP Top 10 — cobertura explícita

| Riesgo | Mitigación en Analytics |
|---|---|
| A01 Broken Access Control | RLS en el 100 % de tablas `public` (test CI que falla si falta); deny-by-default en `pbi_permisos` y compartidos; guards de UI solo como UX |
| A02 Cryptographic Failures | TLS 1.2+ extremo a extremo (Vercel/Supabase); AES-256 at-rest (Supabase); secretos de clientes en Vault; hashes: API keys SHA-256, passwords Argon2 (Supabase Auth) |
| A03 Injection | Cero SQL concatenado: PostgREST + RPCs parametrizadas; el AST de consultas se valida contra el esquema (campos/datasets permitidos), jamás se interpola texto del usuario en SQL |
| A04 Insecure Design | Revisión de amenazas por módulo en cada spec (secciones "Riesgos"); límites y cuotas por diseño |
| A05 Security Misconfiguration | Infra como código (migraciones versionadas, config Vercel/Supabase en repo); `.env.example` como contrato; headers de seguridad (CSP, HSTS, X-Frame-Options excepto rutas de embed público, Referrer-Policy) vía `vercel.json` |
| A06 Vulnerable Components | Dependabot + `npm audit` en CI (falla en high/critical); lockfile obligatorio |
| A07 Auth Failures | Supabase Auth (rate limit de login, verificación de email); MFA TOTP; bloqueo tras intentos fallidos; sesiones revocables |
| A08 Integrity Failures | Webhooks firmados (entrantes verificados, salientes HMAC + timestamp anti-replay); CI con revisión obligatoria a `main`; artefactos de build inmutables |
| A09 Logging Failures | Auditoría inmutable (doc 07 D) + `api_logs` + Sentry; alertas de anomalías de acceso (logins imposibles, ráfagas de 403) |
| A10 SSRF | Conectores con URL de usuario (REST, webhooks): resolución DNS validada contra rangos privados (127.0.0.0/8, 10/8, 172.16/12, 192.168/16, 169.254/16, metadata endpoints), solo http/https, sin redirects cross-host |

## 2. Autenticación

- **Métodos:** email+password, Magic Link, OAuth Google, OAuth Microsoft (Azure AD multi-tenant). SSO forzado por dominio (Business+): si el dominio del email tiene política SSO, se ocultan los demás métodos.
- **MFA:** TOTP (apps estándar); códigos de recuperación de un solo uso; obligatoria para Propietario/Administrador en Business+ (configurable); challenge MFA para acciones sensibles (cambiar plan, revelar API key, eliminar dataset) aunque la sesión esté activa (step-up).
- **Sesiones y tokens:** access token JWT TTL 60 min; refresh token rotativo (rotación en cada uso + detección de reuso → revoca familia completa — estándar Supabase); logout global ("cerrar todas las sesiones") en el perfil; revocación server-side al suspender usuario o cambiar rol.
- **Magic links / invitaciones:** un solo uso, expiración 7 días, ligados al email destino.

## 3. Autorización (resumen operativo)

- Claims (`org_id`, `rol`, `permisos`) emitidos por el Custom Access Token Hook; máximo TTL 60 min acota la ventana de claims obsoletos; cambios críticos revocan sesiones.
- Matriz de permisos versionada en el repo (seed de `permisos`/`rol_permisos`); los tests RLS recorren la matriz completa (rol × acción × tabla) con datos de dos tenants.

## 4. Protección del frontend

- **XSS:** React escapa por defecto; `dangerouslySetInnerHTML` prohibido salvo Markdown del Centro de Ayuda (sanitizado con DOMPurify, allowlist estricta); CSP sin `unsafe-inline` para scripts; `branding.css_extra` (Enterprise) sanitizado server-side (solo propiedades visuales, sin `url()` externas ni `@import`).
- **CSRF:** la API usa `Authorization: Bearer` (no cookies de sesión) → CSRF clásico no aplica; los tokens de Supabase viven en `localStorage` con mitigación XSS por CSP; endpoints de webhooks entrantes validan firma, no origen.
- **Clickjacking:** `X-Frame-Options: DENY` global; excepción controlada con `frame-ancestors` por tenant para dashboards públicos embebibles (V2).

## 5. Datos y secretos

- Credenciales de fuentes de clientes y client secrets de PBI: **Supabase Vault** (encriptación autenticada), acceso solo desde Edge Functions con service_role, nunca serializados a logs (redacción automática en el logger: claves `password|secret|token|key`).
- Datos sensibles del negocio del cliente: cifrado at-rest global; opción de campos cifrados por aplicación (pgcrypto) para datasets marcados sensibles (V2, Enterprise).
- **Backups:** PITR (7 días Business de Supabase) + dump lógico semanal cifrado a bucket externo (retención 90 días) + **restore drill trimestral documentado** (un backup no probado no existe).
- Borrado de tenant: soft-delete 30 días (recuperable) → purga física + certificado de eliminación (requisito de ventas Enterprise).

## 6. Rate limiting y anti-abuso

- API pública: por plan (doc 08 §5). Auth: límites de Supabase (login, OTP, recuperación). Webhooks entrantes: 60 req/min por integración. Endpoints costosos (`/query`, exportes, IA): cuotas por plan en `uso_recursos` + colas con concurrencia acotada por tenant (un tenant no degrada a los demás — fairness).
- Enlaces públicos de dashboards: token 256 bits, expiración, revocación, rate limit por IP, sin indexación (`X-Robots-Tag: noindex`).

## 7. Cumplimiento y roadmap de certificaciones

- Día 1: política de privacidad y tratamiento de datos (leyes de protección de datos aplicables en los países objetivo, p. ej. Habeas Data Colombia / LFPDPPP México / GDPR si aplica), DPA plantilla para clientes, inventario de subprocesadores (Supabase, Vercel, Resend, Anthropic, pasarelas).
- $20K+ MRR: SOC 2 Type I → Type II (requisito de deals Enterprise); pentest anual externo desde Business tier relevante.

## 8. Respuesta a incidentes

Runbook en el repo: clasificación de severidad, responsable de guardia, plantilla de comunicación a clientes (transparencia con plazos), post-mortem sin culpas obligatorio para S1/S2. Los incidentes de seguridad con datos personales siguen los plazos legales de notificación del país del cliente.

## 9. Criterios de aceptación (gate de release de seguridad)

- Suite de tests RLS (aislamiento entre 2 tenants × matriz de roles) verde en cada PR.
- Escaneo de dependencias sin high/critical.
- Ningún secreto en el bundle del frontend (escaneo de build en CI).
- Headers de seguridad verificados post-deploy (check automatizado en `/post-deploy`).
- Step-up MFA verificado en las 4 acciones sensibles definidas.
