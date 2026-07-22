import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { DropdownItem } from "../ui/dropdown/DropdownItem";
import { Dropdown } from "../ui/dropdown/Dropdown";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../features/auth/useAuth";

interface Perfil {
  nombre_completo: string | null;
  avatar_url: string | null;
}

/** Iniciales como avatar de respaldo cuando el usuario no tiene foto. */
function iniciales(nombre: string): string {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default function UserDropdown() {
  const { t } = useTranslation();
  const { user, cerrar, esSuperAdmin } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

  const perfil = useQuery({
    queryKey: ["perfil", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("perfiles")
        .select("nombre_completo, avatar_url")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as Perfil | null;
    },
    enabled: Boolean(user?.id),
  });

  const nombre = perfil.data?.nombre_completo?.trim() || user?.email?.split("@")[0] || "—";
  const avatar = perfil.data?.avatar_url;
  const primerNombre = nombre.split(" ")[0];

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center text-gray-700 dropdown-toggle dark:text-gray-400"
      >
        <span className="flex items-center justify-center mr-3 overflow-hidden text-sm font-semibold text-white rounded-full h-11 w-11 bg-brand-500">
          {avatar ? (
            <img src={avatar} alt={nombre} className="object-cover w-full h-full" />
          ) : (
            iniciales(nombre)
          )}
        </span>

        <span className="block mr-1 font-medium text-theme-sm">{primerNombre}</span>
        <svg
          className={`stroke-gray-500 dark:stroke-gray-400 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          width="18" height="20" viewBox="0 0 18 20" fill="none" xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M4.3125 8.65625L9 13.3437L13.6875 8.65625" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <Dropdown
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        className="absolute right-0 mt-[17px] flex w-[260px] flex-col rounded-2xl border border-gray-200 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark"
      >
        <div>
          <span className="block font-medium text-gray-700 text-theme-sm dark:text-gray-400">
            {nombre}
          </span>
          <span className="mt-0.5 block text-theme-xs text-gray-500 dark:text-gray-400">
            {user?.email}
          </span>
          {esSuperAdmin && (
            <span className="inline-block mt-1.5 px-2 py-0.5 text-theme-xs rounded-full bg-brand-50 text-brand-500 dark:bg-brand-500/10">
              {t("perfil.super_admin")}
            </span>
          )}
        </div>

        <ul className="flex flex-col gap-1 pt-4 pb-3 border-b border-gray-200 dark:border-gray-800">
          <li>
            <DropdownItem
              onItemClick={() => setIsOpen(false)}
              tag="a"
              to="/perfil"
              className="flex items-center gap-3 px-3 py-2 font-medium text-gray-700 rounded-lg group text-theme-sm hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-300"
            >
              {t("perfil.editar")}
            </DropdownItem>
          </li>
          <li>
            <DropdownItem
              onItemClick={() => setIsOpen(false)}
              tag="a"
              to="/administracion"
              className="flex items-center gap-3 px-3 py-2 font-medium text-gray-700 rounded-lg group text-theme-sm hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-300"
            >
              {t("admin.titulo")}
            </DropdownItem>
          </li>
        </ul>

        <button
          onClick={() => { setIsOpen(false); cerrar(); }}
          className="flex items-center w-full gap-3 px-3 py-2 mt-3 font-medium text-left text-gray-700 rounded-lg group text-theme-sm hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-300"
        >
          {t("auth.cerrar_sesion")}
        </button>
      </Dropdown>
    </div>
  );
}
