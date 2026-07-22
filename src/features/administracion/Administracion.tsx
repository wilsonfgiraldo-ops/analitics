import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import PageMeta from "../../components/common/PageMeta";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../auth/useAuth";
import UsuariosPanel from "./UsuariosPanel";
import EmpresasPanel from "./EmpresasPanel";
import AuditoriaPanel from "./AuditoriaPanel";
import PlanPanel from "../facturacion/PlanPanel";

type Tab = "usuarios" | "empresas" | "plan" | "auditoria";

export default function Administracion() {
  const { t } = useTranslation();
  const { tienePermiso } = useAuth();
  const [tab, setTab] = useState<Tab>("usuarios");

  const org = useQuery({
    queryKey: ["org-actual"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organizaciones")
        .select("nombre")
        .single();
      if (error) throw new Error(error.message);
      return data as { nombre: string };
    },
  });

  const tabs: { id: Tab; visible: boolean }[] = [
    { id: "usuarios", visible: true },
    { id: "empresas", visible: true },
    { id: "plan", visible: true },
    { id: "auditoria", visible: tienePermiso("auditoria.ver") },
  ];

  return (
    <>
      <PageMeta title={`${t("admin.titulo")} · SOLTEC Analytics`} description={t("admin.titulo")} />
      <h1 className="mb-1 text-2xl font-semibold text-gray-800 dark:text-white/90">
        {t("admin.titulo")}
      </h1>
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{org.data?.nombre}</p>

      <div className="flex gap-1 mb-6 border-b border-gray-200 dark:border-gray-800">
        {tabs.filter((x) => x.visible).map((x) => (
          <button
            key={x.id}
            onClick={() => setTab(x.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition ${
              tab === x.id
                ? "border-brand-500 text-brand-500"
                : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400"
            }`}
          >
            {t(`admin.${x.id}`)}
          </button>
        ))}
      </div>

      {tab === "usuarios" && <UsuariosPanel orgNombre={org.data?.nombre ?? ""} />}
      {tab === "empresas" && <EmpresasPanel />}
      {tab === "plan" && <PlanPanel />}
      {tab === "auditoria" && tienePermiso("auditoria.ver") && <AuditoriaPanel />}
    </>
  );
}
