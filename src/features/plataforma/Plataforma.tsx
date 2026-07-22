import { useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import Button from "../../components/ui/button/Button";
import { supabase } from "../../lib/supabaseClient";
import { ok, err, type Result } from "../../lib/result";
import { useAuth } from "../auth/useAuth";
import { fijarOrgActiva } from "../auth/api";

interface OrgPlataforma {
  org_id: string;
  nombre: string;
  slug: string;
  estado: string;
  usuarios: number;
  datasets: number;
  dashboards: number;
  creado_en: string;
}

async function listarOrganizaciones(): Promise<Result<OrgPlataforma[]>> {
  const { data, error } = await supabase.rpc("listar_organizaciones_plataforma");
  return error ? err(error.message) : ok((data ?? []) as OrgPlataforma[]);
}

/**
 * Consola de plataforma (solo súper administradores de SOLTEC).
 * No salta las políticas RLS: permite ENTRAR a una organización y trabajar
 * dentro de ella con las mismas reglas y auditoría que cualquier miembro.
 */
export default function Plataforma() {
  const { t } = useTranslation();
  const { esSuperAdmin, orgId } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [entrando, setEntrando] = useState<string | null>(null);

  const orgs = useQuery({
    queryKey: ["plataforma-orgs"],
    queryFn: async () => {
      const r = await listarOrganizaciones();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    enabled: esSuperAdmin,
  });

  if (!esSuperAdmin) {
    return (
      <div className="p-10 text-center border border-dashed rounded-2xl border-gray-300 dark:border-gray-700">
        <p className="text-gray-500 dark:text-gray-400">{t("plataforma.sin_acceso")}</p>
      </div>
    );
  }

  async function entrar(id: string) {
    setError(null);
    setEntrando(id);
    const r = await fijarOrgActiva(id); // cambia la org activa y reemite el JWT
    setEntrando(null);
    if (!r.ok) { setError(r.error); return; }
    navigate("/", { replace: true });
  }

  return (
    <>
      <PageMeta title={`${t("plataforma.titulo")} · SOLTEC Analytics`} description={t("plataforma.titulo")} />
      <h1 className="mb-1 text-2xl font-semibold text-gray-800 dark:text-white/90">
        {t("plataforma.titulo")}
      </h1>
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{t("plataforma.subtitulo")}</p>

      {error && (
        <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {error}
        </div>
      )}
      {orgs.error && (
        <div className="p-3 mb-4 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(orgs.error as Error).message}
        </div>
      )}

      <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">{t("plataforma.empresa")}</th>
              <th className="px-4 py-3">{t("plataforma.estado")}</th>
              <th className="px-4 py-3 text-right">{t("plataforma.usuarios")}</th>
              <th className="px-4 py-3 text-right">{t("plataforma.datasets")}</th>
              <th className="px-4 py-3 text-right">{t("plataforma.dashboards")}</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {orgs.isLoading && (
              <tr><td className="px-4 py-4" colSpan={6}>{t("common.cargando")}</td></tr>
            )}
            {orgs.data?.length === 0 && (
              <tr><td className="px-4 py-4 text-gray-500" colSpan={6}>{t("plataforma.sin_empresas")}</td></tr>
            )}
            {orgs.data?.map((o) => (
              <tr key={o.org_id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-4 py-3">
                  <span className="font-medium text-gray-800 dark:text-white/90">{o.nombre}</span>
                  <span className="block text-xs text-gray-500">{o.slug}</span>
                </td>
                <td className="px-4 py-3">{o.estado}</td>
                <td className="px-4 py-3 text-right">{o.usuarios}</td>
                <td className="px-4 py-3 text-right">{o.datasets}</td>
                <td className="px-4 py-3 text-right">{o.dashboards}</td>
                <td className="px-4 py-3 text-right">
                  {o.org_id === orgId ? (
                    <span className="px-2 py-0.5 text-xs rounded-full bg-brand-50 text-brand-500 dark:bg-brand-500/10">
                      {t("plataforma.actual")}
                    </span>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => entrar(o.org_id)} disabled={entrando === o.org_id}>
                      {entrando === o.org_id ? t("auth.procesando") : t("plataforma.entrar")}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">{t("plataforma.nota_auditoria")}</p>
    </>
  );
}
