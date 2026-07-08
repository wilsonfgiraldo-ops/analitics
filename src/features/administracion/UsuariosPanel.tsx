import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import Button from "../../components/ui/button/Button";
import InvitarModal from "./InvitarModal";
import {
  listarMiembros,
  listarInvitaciones,
  cambiarRol,
  suspenderMembresia,
  revocarInvitacion,
} from "./api";
import { ROLES_ASIGNABLES } from "./types";

function badgeEstado(estado: string): string {
  const base = "inline-flex px-2 py-0.5 rounded-full text-xs font-medium ";
  if (estado === "activa") return base + "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400";
  if (estado === "suspendida") return base + "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400";
  return base + "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400";
}

export default function UsuariosPanel({ orgNombre }: { orgNombre: string }) {
  const { t } = useTranslation();
  const { tienePermiso } = useAuth();
  const qc = useQueryClient();
  const [modal, setModal] = useState(false);

  const puedeGestionar = tienePermiso("usuarios.gestionar");
  const puedeInvitar = tienePermiso("usuarios.invitar");

  const miembros = useQuery({
    queryKey: ["miembros"],
    queryFn: async () => {
      const r = await listarMiembros();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });
  const invitaciones = useQuery({
    queryKey: ["invitaciones"],
    queryFn: async () => {
      const r = await listarInvitaciones();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
    enabled: puedeInvitar,
  });

  const mutRol = useMutation({
    mutationFn: async (v: { id: string; rol: string }) => {
      const r = await cambiarRol(v.id, v.rol);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["miembros"] }),
  });
  const mutSuspender = useMutation({
    mutationFn: async (v: { id: string; suspender: boolean }) => {
      const r = await suspenderMembresia(v.id, v.suspender);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["miembros"] }),
  });
  const mutRevocar = useMutation({
    mutationFn: async (id: string) => {
      const r = await revocarInvitacion(id);
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["invitaciones"] }),
  });

  const errorMut = mutRol.error || mutSuspender.error || mutRevocar.error;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          {t("admin.usuarios")}
        </h2>
        {puedeInvitar && (
          <Button size="sm" onClick={() => setModal(true)}>
            {t("admin.invitar")}
          </Button>
        )}
      </div>

      {errorMut && (
        <div className="p-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
          {(errorMut as Error).message}
        </div>
      )}

      {/* Miembros */}
      <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 bg-gray-50 dark:bg-white/5 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">{t("admin.nombre")}</th>
              <th className="px-4 py-3">{t("admin.correo")}</th>
              <th className="px-4 py-3">{t("admin.rol")}</th>
              <th className="px-4 py-3">{t("admin.estado")}</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="text-gray-700 dark:text-gray-300">
            {miembros.isLoading && (
              <tr><td className="px-4 py-4" colSpan={5}>{t("common.cargando")}</td></tr>
            )}
            {miembros.data?.map((m) => (
              <tr key={m.membresia_id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-4 py-3">{m.nombre || "—"}</td>
                <td className="px-4 py-3">{m.email}</td>
                <td className="px-4 py-3">
                  {puedeGestionar && m.rol !== "propietario" ? (
                    <select
                      value={m.rol}
                      onChange={(e) => mutRol.mutate({ id: m.membresia_id, rol: e.target.value })}
                      className="h-9 rounded-lg border border-gray-300 bg-transparent px-2 text-sm dark:border-gray-700 dark:text-white/90 dark:bg-gray-900"
                    >
                      {ROLES_ASIGNABLES.map((r) => (
                        <option key={r} value={r}>{t(`roles.${r}`)}</option>
                      ))}
                    </select>
                  ) : (
                    t(`roles.${m.rol}`)
                  )}
                </td>
                <td className="px-4 py-3"><span className={badgeEstado(m.estado)}>{t(`admin.estado_${m.estado}`)}</span></td>
                <td className="px-4 py-3 text-right">
                  {puedeGestionar && m.rol !== "propietario" && (
                    <button
                      onClick={() => mutSuspender.mutate({ id: m.membresia_id, suspender: m.estado !== "suspendida" })}
                      className="text-sm text-brand-500 hover:text-brand-600"
                    >
                      {m.estado === "suspendida" ? t("admin.reactivar") : t("admin.suspender")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Invitaciones pendientes */}
      {puedeInvitar && invitaciones.data && invitaciones.data.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-gray-600 dark:text-gray-400">
            {t("admin.invitaciones_pendientes")}
          </h3>
          <div className="overflow-x-auto border border-gray-200 rounded-xl dark:border-gray-800">
            <table className="w-full text-sm">
              <tbody className="text-gray-700 dark:text-gray-300">
                {invitaciones.data.map((inv) => (
                  <tr key={inv.id} className="border-t border-gray-100 first:border-t-0 dark:border-gray-800">
                    <td className="px-4 py-3">{inv.email}</td>
                    <td className="px-4 py-3 text-gray-500">{new Date(inv.expira_en).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => mutRevocar.mutate(inv.id)}
                        className="text-sm text-error-500 hover:text-error-600"
                      >
                        {t("admin.revocar")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal && (
        <InvitarModal
          orgNombre={orgNombre}
          onCerrar={() => setModal(false)}
          onInvitado={() => qc.invalidateQueries({ queryKey: ["invitaciones"] })}
        />
      )}
    </div>
  );
}
