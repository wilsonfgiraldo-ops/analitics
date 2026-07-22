import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { listarPlanes, obtenerSuscripcion, usoYLimites, diasDeTrial, type UsoLimite } from "./api";

/** Barra de consumo con aviso al 80% (el "vendedor silencioso" del upgrade). */
function Medidor({ item, etiqueta }: { item: UsoLimite; etiqueta: string }) {
  const ilimitado = item.limite < 0;
  const pct = ilimitado ? 0 : Math.min((item.usado / Math.max(item.limite, 1)) * 100, 100);
  const alerta = !ilimitado && pct >= 80;
  return (
    <div>
      <div className="flex justify-between mb-1 text-sm">
        <span className="text-gray-700 dark:text-gray-300">{etiqueta}</span>
        <span className={alerta ? "text-warning-600 font-medium" : "text-gray-500"}>
          {item.usado} / {ilimitado ? "∞" : item.limite}
        </span>
      </div>
      <div className="h-2 overflow-hidden bg-gray-100 rounded-full dark:bg-gray-800">
        <div
          className={`h-full rounded-full transition-all ${alerta ? "bg-warning-500" : "bg-brand-500"}`}
          style={{ width: `${ilimitado ? 4 : pct}%` }}
        />
      </div>
    </div>
  );
}

export default function PlanPanel() {
  const { t } = useTranslation();

  const suscripcion = useQuery({
    queryKey: ["suscripcion"],
    queryFn: async () => {
      const r = await obtenerSuscripcion();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });
  const planes = useQuery({
    queryKey: ["planes"],
    queryFn: async () => {
      const r = await listarPlanes();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });
  const uso = useQuery({
    queryKey: ["uso-limites"],
    queryFn: async () => {
      const r = await usoYLimites();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const s = suscripcion.data ?? null;
  const planActual = planes.data?.find((p) => p.id === s?.plan_id);
  const dias = diasDeTrial(s);
  const enAlerta = (uso.data ?? []).some(
    (u) => u.limite >= 0 && u.usado / Math.max(u.limite, 1) >= 0.8,
  );

  return (
    <div className="space-y-8">
      {/* Plan actual */}
      <div className="p-5 border border-gray-200 rounded-2xl dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("plan.actual")}</p>
            <p className="text-xl font-semibold text-gray-800 dark:text-white/90">
              {planActual?.nombre ?? "—"}
              {s && (
                <span className="ml-2 text-sm font-normal text-gray-500">
                  {t(`plan.estado_${s.estado}`, s.estado)}
                </span>
              )}
            </p>
          </div>
          {planActual && (
            <p className="text-lg font-medium text-gray-700 dark:text-gray-300">
              ${planActual.precio_mes}
              <span className="text-sm text-gray-500">/{t("plan.mes")}</span>
            </p>
          )}
        </div>

        {dias !== null && (
          <div className="p-3 mt-4 text-sm rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-400">
            {t("plan.trial_restante", { dias })}
          </div>
        )}
      </div>

      {/* Consumo */}
      <div>
        <h3 className="mb-3 font-medium text-gray-800 dark:text-white/90">{t("plan.consumo")}</h3>
        {uso.error && (
          <p className="text-sm text-error-600">{(uso.error as Error).message}</p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {uso.data?.map((u) => (
            <Medidor key={u.recurso} item={u} etiqueta={t(`plan.rec_${u.recurso}`, u.recurso)} />
          ))}
        </div>
        {enAlerta && (
          <div className="p-3 mt-4 text-sm rounded-lg text-warning-700 bg-warning-50 dark:bg-warning-500/10 dark:text-warning-400">
            {t("plan.aviso_limite")}
          </div>
        )}
      </div>

      {/* Comparativa de planes */}
      <div>
        <h3 className="mb-3 font-medium text-gray-800 dark:text-white/90">{t("plan.disponibles")}</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {planes.data?.map((p) => {
            const actual = p.id === s?.plan_id;
            return (
              <div
                key={p.id}
                className={`p-4 border rounded-2xl ${
                  actual ? "border-brand-500 bg-brand-50/50 dark:bg-brand-500/5" : "border-gray-200 dark:border-gray-800"
                }`}
              >
                <p className="font-medium text-gray-800 dark:text-white/90">{p.nombre}</p>
                <p className="mt-1 text-2xl font-semibold text-gray-800 dark:text-white/90">
                  ${p.precio_mes}
                  <span className="text-sm font-normal text-gray-500">/{t("plan.mes")}</span>
                </p>
                <ul className="mt-3 space-y-1 text-xs text-gray-600 dark:text-gray-400">
                  <li>{t("plan.rec_usuarios")}: {p.limites.usuarios < 0 ? "∞" : p.limites.usuarios}</li>
                  <li>{t("plan.rec_dashboards")}: {p.limites.dashboards < 0 ? "∞" : p.limites.dashboards}</li>
                  <li>{t("plan.rec_fuentes")}: {p.limites.fuentes < 0 ? "∞" : p.limites.fuentes}</li>
                  <li>{t("plan.rec_pbi_reportes")}: {p.limites.pbi_reportes < 0 ? "∞" : p.limites.pbi_reportes}</li>
                </ul>
                <p className="mt-3 text-xs text-center text-gray-500">
                  {actual ? t("plan.tu_plan") : t("plan.contactar")}
                </p>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{t("plan.nota_pagos")}</p>
      </div>
    </div>
  );
}
