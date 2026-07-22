import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeftIcon, EyeCloseIcon, EyeIcon } from "../../icons";
import Label from "../form/Label";
import Input from "../form/input/InputField";
import Checkbox from "../form/input/Checkbox";
import Button from "../ui/button/Button";
import { iniciarConPassword, iniciarConMagicLink } from "../../features/auth/api";
import BotonesOAuth from "../../features/auth/BotonesOAuth";

export default function SignInForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    setEnviando(true);
    const res = await iniciarConPassword(email.trim(), password);
    setEnviando(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate("/", { replace: true });
  }

  async function onMagicLink() {
    setError(null);
    setAviso(null);
    if (!email.trim()) {
      setError(t("auth.email_label"));
      return;
    }
    setEnviando(true);
    const res = await iniciarConMagicLink(email.trim());
    setEnviando(false);
    if (res.ok) {
      setAviso(t("auth.magic_link_enviado"));
    } else {
      setError(res.error);
    }
  }

  return (
    <div className="flex flex-col flex-1">
      <div className="w-full max-w-md pt-10 mx-auto">
        <Link
          to="/"
          className="inline-flex items-center text-sm text-gray-500 transition-colors hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
        >
          <ChevronLeftIcon className="size-5" />
          {t("signin.volver")}
        </Link>
      </div>
      <div className="flex flex-col justify-center flex-1 w-full max-w-md mx-auto">
        <div>
          <div className="mb-5 sm:mb-8">
            <h1 className="mb-2 font-semibold text-gray-800 text-title-sm dark:text-white/90 sm:text-title-md">
              {t("signin.titulo")}
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {t("signin.subtitulo")}
            </p>
          </div>
          <div>
            <BotonesOAuth onError={setError} />

            {error && (
              <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
                {error}
              </div>
            )}
            {aviso && (
              <div className="p-3 mb-4 text-sm rounded-lg text-success-700 bg-success-50 dark:bg-success-500/10 dark:text-success-400">
                {aviso}
              </div>
            )}

            <form onSubmit={onSubmit}>
              <div className="space-y-6">
                <div>
                  <Label>
                    {t("auth.email_label")} <span className="text-error-500">*</span>
                  </Label>
                  <Input
                    type="email"
                    placeholder="info@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <Label>
                    {t("auth.password_label")} <span className="text-error-500">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder={t("signin.password_placeholder")}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <span
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute z-30 -translate-y-1/2 cursor-pointer right-4 top-1/2"
                    >
                      {showPassword ? (
                        <EyeIcon className="fill-gray-500 dark:fill-gray-400 size-5" />
                      ) : (
                        <EyeCloseIcon className="fill-gray-500 dark:fill-gray-400 size-5" />
                      )}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Checkbox checked={isChecked} onChange={setIsChecked} />
                    <span className="block font-normal text-gray-700 text-theme-sm dark:text-gray-400">
                      {t("signin.recordarme")}
                    </span>
                  </div>
                  <Link
                    to="/reset-password"
                    className="text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400"
                  >
                    {t("signin.olvido_password")}
                  </Link>
                </div>
                <div>
                  <Button className="w-full" size="sm" disabled={enviando}>
                    {enviando ? t("auth.procesando") : t("signin.boton")}
                  </Button>
                </div>
              </div>
            </form>

            <button
              type="button"
              onClick={onMagicLink}
              disabled={enviando}
              className="w-full mt-3 text-sm text-center text-brand-500 hover:text-brand-600 dark:text-brand-400"
            >
              {t("auth.magic_link_enviar")}
            </button>

            <div className="mt-5">
              <p className="text-sm font-normal text-center text-gray-700 dark:text-gray-400 sm:text-start">
                {t("signin.sin_cuenta")}{" "}
                <Link
                  to="/signup"
                  className="text-brand-500 hover:text-brand-600 dark:text-brand-400"
                >
                  {t("signin.registrate")}
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
