import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import Label from "../../components/form/Label";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../auth/useAuth";

interface Perfil {
  nombre_completo: string | null;
  avatar_url: string | null;
  idioma: string;
}

export default function PerfilPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [nombre, setNombre] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const perfil = useQuery({
    queryKey: ["perfil", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("perfiles")
        .select("nombre_completo, avatar_url, idioma")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as Perfil | null;
    },
    enabled: Boolean(user?.id),
  });

  const nombreEfectivo = nombre ?? perfil.data?.nombre_completo ?? "";

  async function guardarNombre() {
    setError(null); setAviso(null); setOcupado(true);
    const { error } = await supabase
      .from("perfiles")
      .update({ nombre_completo: nombreEfectivo.trim() })
      .eq("id", user!.id);
    setOcupado(false);
    if (error) { setError(error.message); return; }
    setAviso(t("perfil.guardado"));
    qc.invalidateQueries({ queryKey: ["perfil", user?.id] });
  }

  async function subirFoto(file: File) {
    setError(null); setAviso(null); setOcupado(true);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
    const ruta = `${user!.id}/avatar-${Date.now()}.${ext}`;

    const { error: errSubida } = await supabase.storage
      .from("avatares")
      .upload(ruta, file, { upsert: true });
    if (errSubida) { setError(errSubida.message); setOcupado(false); return; }

    const { data: pub } = supabase.storage.from("avatares").getPublicUrl(ruta);
    const { error: errPerfil } = await supabase
      .from("perfiles")
      .update({ avatar_url: pub.publicUrl })
      .eq("id", user!.id);
    setOcupado(false);
    if (errPerfil) { setError(errPerfil.message); return; }

    setAviso(t("perfil.foto_actualizada"));
    qc.invalidateQueries({ queryKey: ["perfil", user?.id] });
  }

  return (
    <>
      <PageMeta title={`${t("perfil.titulo")} · SOLTEC Analytics`} description={t("perfil.titulo")} />
      <h1 className="mb-6 text-2xl font-semibold text-gray-800 dark:text-white/90">
        {t("perfil.titulo")}
      </h1>

      {error && (
        <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">{error}</div>
      )}
      {aviso && (
        <div className="p-3 mb-4 text-sm rounded-lg text-success-700 bg-success-50 dark:bg-success-500/10 dark:text-success-400">{aviso}</div>
      )}

      <div className="max-w-xl space-y-6">
        {/* Foto */}
        <div className="flex items-center gap-5 p-5 border border-gray-200 rounded-2xl dark:border-gray-800">
          <span className="flex items-center justify-center w-20 h-20 overflow-hidden text-xl font-semibold text-white rounded-full bg-brand-500">
            {perfil.data?.avatar_url ? (
              <img src={perfil.data.avatar_url} alt="" className="object-cover w-full h-full" />
            ) : (
              (nombreEfectivo || user?.email || "?").slice(0, 1).toUpperCase()
            )}
          </span>
          <div>
            <p className="mb-2 text-sm text-gray-600 dark:text-gray-400">{t("perfil.foto_nota")}</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) subirFoto(f); }}
            />
            <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={ocupado}>
              {t("perfil.cambiar_foto")}
            </Button>
          </div>
        </div>

        {/* Datos */}
        <div className="p-5 space-y-4 border border-gray-200 rounded-2xl dark:border-gray-800">
          <div>
            <Label>{t("perfil.nombre")}</Label>
            <Input value={nombreEfectivo} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div>
            <Label>{t("auth.email_label")}</Label>
            <Input value={user?.email ?? ""} onChange={() => {}} disabled />
          </div>
          <Button size="sm" onClick={guardarNombre} disabled={ocupado || nombreEfectivo.trim().length === 0}>
            {t("perfil.guardar")}
          </Button>
        </div>
      </div>
    </>
  );
}
