import { useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import Label from "../../components/form/Label";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import { useAuth } from "./useAuth";
import { crearOrganizacion } from "./api";

/** Convierte un nombre en un slug válido (a-z0-9-, 3-40 chars). */
function aSlug(texto: string): string {
  // Descompone (NFD) y descarta las marcas diacríticas combinantes (U+0300–U+036F)
  // por código, evitando escapes en regex. Así "señor" → "senor", no "sen-or".
  const sinAcentos = texto
    .normalize("NFD")
    .split("")
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code < 0x0300 || code > 0x036f;
    })
    .join("");
  return sinAcentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Onboarding: el usuario crea su primera organización y queda como Propietario. */
export default function CrearOrganizacion() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { refrescar, cerrar } = useAuth();

  const [nombre, setNombre] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEditado, setSlugEditado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const slugEfectivo = slugEditado ? slug : aSlug(nombre);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (slugEfectivo.length < 3) {
      setError(t("onboarding.slug_invalido"));
      return;
    }
    setEnviando(true);
    const res = await crearOrganizacion({ nombre: nombre.trim(), slug: slugEfectivo });
    if (!res.ok) {
      setError(res.error);
      setEnviando(false);
      return;
    }
    await refrescar(); // reemite el JWT con el nuevo claim org_id
    navigate("/", { replace: true });
  }

  return (
    <div className="flex flex-col justify-center flex-1 w-full max-w-md min-h-screen mx-auto px-4">
      <h1 className="mb-2 font-semibold text-gray-800 text-title-sm dark:text-white/90">
        {t("onboarding.titulo")}
      </h1>
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">
        {t("onboarding.subtitulo")}
      </p>

      {error && (
        <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-5">
        <div>
          <Label>
            {t("onboarding.nombre_label")} <span className="text-error-500">*</span>
          </Label>
          <Input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={t("onboarding.nombre_placeholder")}
          />
        </div>
        <div>
          <Label>{t("onboarding.slug_label")}</Label>
          <Input
            value={slugEfectivo}
            onChange={(e) => {
              setSlugEditado(true);
              setSlug(aSlug(e.target.value));
            }}
            hint={t("onboarding.slug_hint")}
          />
        </div>
        <Button className="w-full" size="sm" disabled={enviando || nombre.trim().length === 0}>
          {enviando ? t("onboarding.creando") : t("onboarding.crear")}
        </Button>
      </form>

      <button
        type="button"
        onClick={() => cerrar()}
        className="mt-6 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400"
      >
        {t("auth.cerrar_sesion")}
      </button>
    </div>
  );
}
