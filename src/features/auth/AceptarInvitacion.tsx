import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "./useAuth";
import { aceptarInvitacion } from "./api";

type Estado = "cargando" | "sin_sesion" | "error" | "ok";

/** Página pública /aceptar-invitacion?token=… */
export default function AceptarInvitacion() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session, cargando } = useAuth();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";

  const [estado, setEstado] = useState<Estado>("cargando");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cargando) return;
    if (!token) {
      setEstado("error");
      setError(t("admin.invitacion_sin_token"));
      return;
    }
    if (!session) {
      // Guarda el token para retomar tras iniciar sesión con el correo invitado.
      localStorage.setItem("invitacion_pendiente", token);
      setEstado("sin_sesion");
      return;
    }
    (async () => {
      const res = await aceptarInvitacion(token);
      if (res.ok) {
        localStorage.removeItem("invitacion_pendiente");
        setEstado("ok");
        setTimeout(() => navigate("/", { replace: true }), 800);
      } else {
        setEstado("error");
        setError(res.error);
      }
    })();
  }, [session, cargando, token, navigate, t]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold text-gray-800 dark:text-white/90">
        {t("admin.aceptar_invitacion")}
      </h1>

      {estado === "cargando" && <p className="text-gray-500">{t("common.cargando")}</p>}
      {estado === "ok" && <p className="text-success-600">{t("admin.invitacion_aceptada")}</p>}

      {estado === "sin_sesion" && (
        <div className="space-y-3">
          <p className="text-gray-600 dark:text-gray-300">{t("admin.invitacion_inicia_sesion")}</p>
          <div className="flex justify-center gap-3">
            <Link to="/signin" className="text-brand-500 hover:text-brand-600">{t("signin.boton")}</Link>
            <Link to="/signup" className="text-brand-500 hover:text-brand-600">{t("signup.boton")}</Link>
          </div>
        </div>
      )}

      {estado === "error" && (
        <div className="space-y-3">
          <p className="text-error-600">{error}</p>
          <Link to="/" className="text-brand-500 hover:text-brand-600">{t("signin.volver")}</Link>
        </div>
      )}
    </div>
  );
}
