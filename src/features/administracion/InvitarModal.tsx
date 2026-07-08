import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/useAuth";
import Label from "../../components/form/Label";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import { invitarUsuario, enviarCorreoInvitacion } from "./api";
import { ROLES_ASIGNABLES } from "./types";

export default function InvitarModal({
  orgNombre,
  onCerrar,
  onInvitado,
}: {
  orgNombre: string;
  onCerrar: () => void;
  onInvitado: () => void;
}) {
  const { t } = useTranslation();
  const { tienePermiso } = useAuth();
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<string>("lector");
  const [error, setError] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);
  const [avisoCorreo, setAvisoCorreo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    const res = await invitarUsuario(email.trim(), rol);
    if (!res.ok) {
      setError(res.error);
      setEnviando(false);
      return;
    }
    const link = `${window.location.origin}/aceptar-invitacion?token=${res.value.token}`;
    setEnlace(link);
    // Envío de correo best-effort: si Resend no está configurado, el enlace queda visible.
    const correo = await enviarCorreoInvitacion(res.value.email, orgNombre, res.value.token);
    setAvisoCorreo(correo.ok ? t("admin.invitacion_enviada") : t("admin.invitacion_sin_correo"));
    setEnviando(false);
    onInvitado();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="w-full max-w-md p-6 bg-white rounded-2xl dark:bg-gray-900">
        <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white/90">
          {t("admin.invitar_titulo")}
        </h3>

        {error && (
          <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
            {error}
          </div>
        )}

        {enlace ? (
          <div className="space-y-4">
            {avisoCorreo && (
              <p className="text-sm text-gray-600 dark:text-gray-300">{avisoCorreo}</p>
            )}
            <div>
              <Label>{t("admin.enlace_invitacion")}</Label>
              <Input value={enlace} onChange={() => {}} />
            </div>
            <Button className="w-full" size="sm" onClick={onCerrar}>
              {t("admin.listo")}
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label>{t("admin.correo")}</Label>
              <Input
                type="email"
                placeholder="persona@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("admin.rol")}</Label>
              <select
                value={rol}
                onChange={(e) => setRol(e.target.value)}
                className="w-full h-11 rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90 dark:bg-gray-900"
              >
                {ROLES_ASIGNABLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`roles.${r}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-3">
              <Button
                className="flex-1"
                size="sm"
                variant="outline"
                onClick={onCerrar}
              >
                {t("admin.cancelar")}
              </Button>
              <Button className="flex-1" size="sm" disabled={enviando || !tienePermiso("usuarios.invitar")}>
                {enviando ? t("auth.procesando") : t("admin.invitar")}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
