import i18n from "i18next";
import { initReactI18next } from "react-i18next";

/**
 * Internacionalización es/en desde el MVP (doc 07 §F). Regla del proyecto:
 * ningún texto de UI se escribe hardcodeado; todo pasa por claves de traducción.
 * En sprints posteriores los recursos se moverán a archivos por feature/namespace.
 */
const es = {
  common: {
    app_nombre: "SOLTEC Analytics",
    cargando: "Cargando…",
    error_generico: "Algo salió mal. Intenta de nuevo.",
    reintentar: "Reintentar",
  },
  auth: {
    cerrar_sesion: "Cerrar sesión",
    o: "o",
    continuar_google: "Continuar con Google",
    continuar_microsoft: "Continuar con Microsoft",
    email_label: "Correo",
    password_label: "Contraseña",
    magic_link_enviar: "Enviar enlace de acceso al correo",
    magic_link_enviado: "Te enviamos un enlace de acceso. Revisa tu correo.",
    procesando: "Procesando…",
  },
  signin: {
    titulo: "Iniciar sesión",
    subtitulo: "Ingresa tu correo y contraseña para continuar.",
    password_placeholder: "Tu contraseña",
    recordarme: "Mantener sesión iniciada",
    olvido_password: "¿Olvidaste tu contraseña?",
    boton: "Iniciar sesión",
    sin_cuenta: "¿No tienes cuenta?",
    registrate: "Regístrate",
    volver: "Volver al inicio",
  },
  signup: {
    titulo: "Crear cuenta",
    subtitulo: "Regístrate para empezar a consolidar tus datos.",
    nombre_label: "Nombre completo",
    nombre_placeholder: "Tu nombre",
    boton: "Crear cuenta",
    con_cuenta: "¿Ya tienes cuenta?",
    inicia_sesion: "Inicia sesión",
    revisa_correo: "Cuenta creada. Revisa tu correo para confirmarla.",
    acepto: "Al crear una cuenta aceptas los Términos y la Política de Privacidad.",
    acepta_terminos: "Debes aceptar los términos para continuar.",
  },
  onboarding: {
    titulo: "Crea tu organización",
    subtitulo: "Es el espacio de tu empresa. Podrás invitar a tu equipo después.",
    nombre_label: "Nombre de la organización",
    nombre_placeholder: "Mi Empresa S.A.S.",
    slug_label: "Identificador",
    slug_hint: "Se usa en URLs. Solo minúsculas, números y guiones.",
    slug_invalido: "El identificador debe tener al menos 3 caracteres.",
    crear: "Crear organización",
    creando: "Creando…",
  },
} as const;

const en = {
  common: {
    app_nombre: "SOLTEC Analytics",
    cargando: "Loading…",
    error_generico: "Something went wrong. Please try again.",
    reintentar: "Retry",
  },
  auth: {
    cerrar_sesion: "Sign out",
    o: "or",
    continuar_google: "Continue with Google",
    continuar_microsoft: "Continue with Microsoft",
    email_label: "Email",
    password_label: "Password",
    magic_link_enviar: "Email me a sign-in link",
    magic_link_enviado: "We sent you a sign-in link. Check your inbox.",
    procesando: "Processing…",
  },
  signin: {
    titulo: "Sign in",
    subtitulo: "Enter your email and password to continue.",
    password_placeholder: "Your password",
    recordarme: "Keep me signed in",
    olvido_password: "Forgot password?",
    boton: "Sign in",
    sin_cuenta: "Don't have an account?",
    registrate: "Sign up",
    volver: "Back to home",
  },
  signup: {
    titulo: "Create account",
    subtitulo: "Sign up to start consolidating your data.",
    nombre_label: "Full name",
    nombre_placeholder: "Your name",
    boton: "Create account",
    con_cuenta: "Already have an account?",
    inicia_sesion: "Sign in",
    revisa_correo: "Account created. Check your email to confirm it.",
    acepto: "By creating an account you agree to the Terms and Privacy Policy.",
    acepta_terminos: "You must accept the terms to continue.",
  },
  onboarding: {
    titulo: "Create your organization",
    subtitulo: "It's your company's workspace. You can invite your team later.",
    nombre_label: "Organization name",
    nombre_placeholder: "My Company Inc.",
    slug_label: "Identifier",
    slug_hint: "Used in URLs. Lowercase letters, numbers and dashes only.",
    slug_invalido: "The identifier must be at least 3 characters.",
    crear: "Create organization",
    creando: "Creating…",
  },
} as const;

void i18n.use(initReactI18next).init({
  // Un solo namespace (translation) con grupos anidados: t("onboarding.titulo").
  resources: {
    es: { translation: es },
    en: { translation: en },
  },
  lng: "es",
  fallbackLng: "es",
  interpolation: { escapeValue: false }, // React ya escapa
});

export default i18n;
