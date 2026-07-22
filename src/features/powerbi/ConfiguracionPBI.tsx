import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Label from "../../components/form/Label";
import Input from "../../components/form/input/InputField";
import Button from "../../components/ui/button/Button";
import { obtenerConfig, guardarConfig, probarConexion, sincronizar } from "./api";

export default function ConfiguracionPBI() {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const config = useQuery({
    queryKey: ["pbi-config"],
    queryFn: async () => {
      const r = await obtenerConfig();
      if (!r.ok) throw new Error(r.error);
      return r.value;
    },
  });

  const [tenantId, setTenantId] = useState("");
  const [clientId, setClientId] = useState("");
  const [secreto, setSecreto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cfg = config.data;
  const tenantEfectivo = tenantId || cfg?.tenant_id_ad || "";
  const clientEfectivo = clientId || cfg?.client_id || "";

  async function guardar() {
    setError(null); setAviso(null); setOcupado(true);
    const r = await guardarConfig(tenantEfectivo.trim(), clientEfectivo.trim(), secreto.trim() || null);
    setOcupado(false);
    if (!r.ok) { setError(r.error); return; }
    setSecreto("");
    setAviso(t("pbi.config_guardada"));
    qc.invalidateQueries({ queryKey: ["pbi-config"] });
  }

  async function probar() {
    setError(null); setAviso(null); setOcupado(true);
    const r = await probarConexion();
    setOcupado(false);
    if (!r.ok) { setError(r.error); return; }
    setAviso(t("pbi.conexion_ok", { n: r.value.length }));
  }

  async function sync() {
    setError(null); setAviso(null); setOcupado(true);
    const r = await sincronizar();
    setOcupado(false);
    if (!r.ok) { setError(r.error); return; }
    setAviso(t("pbi.sync_ok", { ws: r.value.workspaces, rep: r.value.reportes }));
    qc.invalidateQueries({ queryKey: ["pbi-reportes"] });
    qc.invalidateQueries({ queryKey: ["pbi-config"] });
  }

  return (
    <div className="max-w-2xl space-y-5">
      {error && (
        <div className="p-3 text-sm rounded-lg text-error-700 bg-error-50 dark:bg-error-500/10 dark:text-error-400">{error}</div>
      )}
      {aviso && (
        <div className="p-3 text-sm rounded-lg text-success-700 bg-success-50 dark:bg-success-500/10 dark:text-success-400">{aviso}</div>
      )}

      <div className="p-4 text-sm border border-gray-200 rounded-xl dark:border-gray-800 text-gray-600 dark:text-gray-400">
        <p className="mb-2 font-medium text-gray-800 dark:text-white/90">{t("pbi.guia_titulo")}</p>
        <ol className="ml-4 space-y-1 list-decimal">
          <li>{t("pbi.guia_1")}</li>
          <li>{t("pbi.guia_2")}</li>
          <li>{t("pbi.guia_3")}</li>
        </ol>
      </div>

      <div>
        <Label>Tenant ID (Directory ID)</Label>
        <Input value={tenantEfectivo} onChange={(e) => setTenantId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" />
      </div>
      <div>
        <Label>Client ID (Application ID)</Label>
        <Input value={clientEfectivo} onChange={(e) => setClientId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" />
      </div>
      <div>
        <Label>Client Secret</Label>
        <Input
          type="password"
          value={secreto}
          onChange={(e) => setSecreto(e.target.value)}
          placeholder={cfg?.secreto_ref ? "••••••••  " + t("pbi.secreto_guardado") : t("pbi.secreto_placeholder")}
        />
        <p className="mt-1 text-xs text-gray-500">{t("pbi.secreto_nota")}</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button size="sm" onClick={guardar} disabled={ocupado || !tenantEfectivo || !clientEfectivo}>
          {t("pbi.guardar")}
        </Button>
        <Button size="sm" variant="outline" onClick={probar} disabled={ocupado || !cfg}>
          {t("pbi.probar")}
        </Button>
        <Button size="sm" variant="outline" onClick={sync} disabled={ocupado || !cfg}>
          {t("pbi.sincronizar")}
        </Button>
      </div>

      {cfg && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("pbi.ultima_sync")}: {cfg.ultima_sync ? new Date(cfg.ultima_sync).toLocaleString() : "—"}
          {cfg.ultimo_error && <span className="block mt-1 text-error-500">{cfg.ultimo_error}</span>}
        </p>
      )}
    </div>
  );
}
