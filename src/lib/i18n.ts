import i18n from "i18next";
import { initReactI18next } from "react-i18next";

/**
 * Internacionalización es/en desde el MVP (doc 07 §F). Regla del proyecto:
 * ningún texto de UI se escribe hardcodeado; todo pasa por claves de traducción.
 *
 * En sprints posteriores los recursos se moverán a archivos por feature/namespace.
 * Aquí solo dejamos el mínimo funcional para el esqueleto.
 */
const recursos = {
  es: {
    common: {
      app_nombre: "SOLTEC Analytics",
      cargando: "Cargando…",
      error_generico: "Algo salió mal. Intenta de nuevo.",
      reintentar: "Reintentar",
    },
  },
  en: {
    common: {
      app_nombre: "SOLTEC Analytics",
      cargando: "Loading…",
      error_generico: "Something went wrong. Please try again.",
      reintentar: "Retry",
    },
  },
} as const;

void i18n.use(initReactI18next).init({
  resources: recursos,
  lng: "es",
  fallbackLng: "es",
  defaultNS: "common",
  interpolation: { escapeValue: false }, // React ya escapa
});

export default i18n;
