# 01 — Visión y Modelo Comercial

## 1. Visión del producto

**SOLTEC Analytics** es la plataforma que permite a empresas medianas consolidar información dispersa (ERP, CRM, hojas de cálculo, bases de datos, Power BI) en un solo lugar, y convertirla en decisiones: dashboards ejecutivos, reportes automáticos, alertas inteligentes e insights generados por IA — sin necesidad de un equipo de datos.

**Posicionamiento en una frase:** *"Tu área de Business Intelligence, lista en una semana, por una fracción del costo de contratar un analista."*

### Problema que resuelve

| Dolor del cliente | Cómo lo resuelve Analytics |
|---|---|
| La información vive en 5+ sistemas que no se hablan | Motor de integraciones + ETL que consolida todo en un modelo unificado |
| Los reportes se arman a mano en Excel cada semana | Reportes configurables con programación automática y envío por correo |
| Ya invirtieron en Power BI pero no saben distribuirlo ni controlarlo | Módulo de administración y embedding de Power BI con seguridad por fila |
| La gerencia no tiene visibilidad en tiempo real | Dashboard ejecutivo con KPIs, alertas y comparativos |
| No hay quién interprete los datos | IA: resúmenes ejecutivos, anomalías, predicciones, asistente conversacional |

## 2. Mercado objetivo y segmentación

### ICP (Ideal Customer Profile)

- **Tamaño:** empresas de 20 a 500 empleados, facturación USD $1M–$50M/año.
- **Geografía inicial:** Latinoamérica hispanohablante (Colombia, México, Perú, Chile, Ecuador) — menor competencia directa, precio en USD competitivo frente a soluciones enterprise. Expansión posterior a mercado hispano de EE.UU. y España.
- **Perfil tecnológico:** ya usan un ERP o CRM (SAP B1, Siigo, Odoo, HubSpot, Salesforce, sistemas propios) y sufren para consolidar; muchos tienen licencias Power BI subutilizadas.
- **Sin equipo de datos dedicado** (o con 1 persona sobrecargada).

### Buyer personas

| Persona | Rol | Motivación | Objeción típica |
|---|---|---|---|
| **Gerente General / CEO** (decisor económico) | Compra | Visibilidad del negocio sin depender de nadie; "quiero abrir el celular y ver cómo va la empresa" | "¿Otro software más?" → ROI: reemplaza horas de armado manual de reportes |
| **Gerente Financiero / Administrativo** (champion) | Impulsa | Cierra el mes más rápido, reportes confiables, una sola fuente de verdad | "¿Qué tan difícil es conectar mis fuentes?" → onboarding asistido |
| **Líder de TI / Analista** (usuario técnico) | Valida | No quiere mantener scripts ni servidores; quiere administrar Power BI sin fricción | "¿Seguridad de mis datos?" → RLS, encriptación, auditoría, SOC2 en roadmap |

### Competencia y diferenciadores

| Competidor | Debilidad que explotamos |
|---|---|
| Power BI "a pelo" | Sin portal multi-empresa, sin gestión de usuarios de negocio, licenciamiento confuso. Analytics lo **complementa** (embedding + administración), no compite contra él |
| Tableau / Qlik / Looker | Precio enterprise, en inglés, requieren consultores. Analytics es self-service, en español, desde $49/mes |
| Metabase / Superset (open source) | Requieren infraestructura y equipo técnico propio. Analytics es SaaS llave en mano |
| Consultoras BI locales | Cobran por proyecto, sin producto recurrente. Analytics puede ser **su plataforma** (canal de partners) |

**Diferenciadores clave:** (1) administración + embedding de Power BI como ciudadano de primera clase, (2) ETL/importación masiva sin código, (3) IA en español sobre los datos del cliente, (4) multi-empresa real con branding por cliente (apto para grupos empresariales y partners), (5) precio y soporte para LATAM.

### Propuesta de valor

> Consolida los datos de todos tus sistemas, crea dashboards y reportes automáticos en días (no meses), y deja que la IA te diga qué está pasando en tu negocio — con la seguridad y el control de una plataforma empresarial.

## 3. Planes y precios

Precios en USD, facturación mensual o anual (2 meses gratis en anual). Diseñados para que el upgrade sea la ruta natural al crecer el uso.

| | **Starter** | **Professional** | **Business** | **Enterprise** |
|---|---|---|---|---|
| **Precio/mes** | $49 | $149 | $399 | desde $899 (cotizado) |
| **Usuarios** | 5 | 15 | 40 | Ilimitados |
| **Empresas/sucursales** | 1 empresa | 1 empresa + 3 sucursales | 3 empresas + sucursales ilimitadas | Ilimitadas |
| **Dashboards** | 3 | 15 | Ilimitados | Ilimitados |
| **Reportes configurables** | 10 | 50 | Ilimitados | Ilimitados |
| **Reportes programados** | — | 10 | 50 | Ilimitados |
| **Fuentes de datos / integraciones** | 2 | 5 | 15 | Ilimitadas |
| **Almacenamiento de datos** | 1 GB | 10 GB | 50 GB | Personalizado |
| **Power BI Embedded** | — | 3 reportes | 20 reportes | Ilimitado |
| **Trabajos ETL programados** | — | 5 | 25 | Ilimitados |
| **IA (insights, asistente)** | — | 100 consultas/mes | 1.000 consultas/mes | Personalizado |
| **API pública** | — | 10K req/mes | 100K req/mes | Personalizado |
| **Webhooks salientes** | — | 5 | 25 | Ilimitados |
| **Branding (logo, colores)** | — | Básico | White-label completo | White-label + dominio propio |
| **SSO (Google/Microsoft)** | OAuth estándar | OAuth estándar | SSO forzado por dominio | SSO + SCIM |
| **Soporte** | Email (48h) | Email prioritario (24h) | Chat 8×5 (8h) | CSM dedicado, 24×7 |
| **SLA** | — | — | 99,5 % | 99,9 % |
| **Retención de auditoría** | 30 días | 90 días | 1 año | Personalizada |

**Reglas de límites (enforcement):**
- Los límites se definen en la tabla `planes` (JSON de límites) y se validan en Edge Functions + RLS; nunca hardcodeados en frontend.
- Al alcanzar el 80 % de un límite → notificación in-app + email al admin ("nudge" de upgrade).
- Al alcanzar el 100 % → bloqueo suave (no se puede crear el recurso; lo existente sigue funcionando). Nunca se borra información del cliente.
- Downgrade: se permite solo si el uso actual cabe en el plan destino; si no, el sistema lista qué debe reducirse.
- Trial: 14 días de plan Professional sin tarjeta. Al vencer → modo lectura 7 días → suspensión.

## 4. Camino a $5.000 MRR (y más allá)

### Mix objetivo (mes 12–15)

| Plan | Clientes | MRR |
|---|---|---|
| Starter ($49) | 25 | $1.225 |
| Professional ($149) | 15 | $2.235 |
| Business ($399) | 4 | $1.596 |
| **Total** | **44** | **$5.056** |

Supuestos: ticket promedio ~$115, churn mensual ≤ 3 %, ~4 clientes nuevos netos/mes a partir del mes 4. Con conversión trial→pago del 20 %, se requieren ~20 trials/mes → ~200 visitas cualificadas/mes con conversión visita→trial del 10 %. Son números alcanzables con el canal de partners + outbound descrito abajo.

### Escalamiento posterior

| Hito | Palancas |
|---|---|
| $20K MRR | Canal de partners/consultoras BI (revenue share 20 %), plan Business como centro de gravedad, expansión México/Perú/Chile |
| $50K MRR | Enterprise + white-label para grupos empresariales, marketplace de conectores, add-ons de IA cobrados por consumo |
| $100K MRR | Analytics Embedded (los clientes revenden dashboards a *sus* clientes), mercado hispano EE.UU./España, certificaciones (SOC 2) para deals grandes |

## 5. Estrategia Go-To-Market

### Fase 1 — Fundación (meses 1–3, en paralelo al MVP)
- **Landing + SEO técnico:** sitio en Vercel, blog con contenido pilar: "cómo consolidar datos de tu ERP", "Power BI embedded sin dolor", "KPIs para gerencia". Keywords long-tail en español (baja competencia).
- **Lead magnets:** plantilla de KPIs gerenciales (Excel/Notion), calculadora de "costo de reportería manual", guía de Power BI Embedded.
- **Design partners:** 3–5 empresas usan el producto gratis 3 meses a cambio de feedback y testimonio. Salen del network de SOLTEC.

### Fase 2 — Tracción (meses 4–9)
- **Outbound quirúrgico:** LinkedIn + cold email a gerentes financieros/TI de empresas del ICP. Secuencias de 4 toques, personalizadas por industria del prospecto (el producto es genérico; el mensaje no debe serlo). Herramientas: Apollo/LinkedIn Sales Navigator.
- **Partners:** consultoras BI y contadores/outsourcing financiero como canal (20 % recurrente). Ellos implementan; Analytics es la plataforma.
- **Webinars mensuales:** "De Excel a dashboard en 30 minutos" — demo en vivo, CTA a trial.
- **Prueba gratuita de 14 días** con onboarding asistido (llamada de 30 min incluida — a este volumen, el toque humano dispara la conversión).

### Fase 3 — Escala (meses 10+)
- **Referidos:** 1 mes gratis por cliente referido que pague.
- **Marketplace/directorios:** AppSumo-like regionales, directorios de software LATAM (Capterra, GetApp, ComparaSoftware).
- **Publicidad de intención:** Google Ads sobre keywords "dashboard gerencial", "power bi embedded", "consolidar información empresa".
- **Automatización del funnel:** scoring de leads, secuencias de activación por email (Resend), playbooks de Customer Success.

### Funnel de activación y retención

- **Onboarding (primeros 30 min):** wizard de primer uso → conectar 1 fuente (o cargar un Excel) → dashboard de ejemplo generado automáticamente → invitar a 1 colega. *Momento "aha": ver SUS datos en un dashboard.*
- **Activación (semana 1):** checklist gamificado (conectar fuente, crear dashboard, programar reporte, invitar equipo). Email día 1/3/7 con casos de uso.
- **Retención estructural (anti-churn):** reportes programados que llegan al correo de la gerencia cada lunes (el producto "aparece" sin que lo abran), alertas inteligentes, objetivos/KPIs con seguimiento, paneles compartidos entre áreas, historial y auditoría (costo de cambio), integraciones (cuantas más fuentes conectadas, más difícil irse).
- **Expansión (upsell/cross-sell):** límites por plan + nudges al 80 %, add-on de consultas IA, add-on de reportes Power BI adicionales, usuarios adicionales.
- **Customer Success:** health score por tenant (logins, dashboards vistos, reportes enviados); NPS trimestral in-app; playbook de rescate cuando el health score cae 2 semanas seguidas.

## 6. Métricas norte del negocio

| Métrica | Objetivo año 1 |
|---|---|
| MRR | $5.000 |
| Churn mensual (logo) | < 3 % |
| NRR (net revenue retention) | > 105 % |
| Conversión trial→pago | > 20 % |
| Time-to-value (registro → primer dashboard con datos propios) | < 1 día |
| CAC payback | < 6 meses |
| NPS | > 40 |
