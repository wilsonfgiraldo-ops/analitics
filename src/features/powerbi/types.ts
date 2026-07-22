export interface ConfigPBI {
  id: string;
  tenant_id_ad: string;
  client_id: string;
  secreto_ref: string | null;
  activa: boolean;
  ultima_sync: string | null;
  ultimo_error: string | null;
}

export interface WorkspacePBI {
  id: string;
  workspace_id: string;
  nombre: string;
  sincronizado_en: string | null;
}

export interface ReportePBI {
  id: string;
  workspace_fk: string;
  report_id: string;
  dataset_id: string | null;
  nombre: string;
  embed_url: string;
  publicado: boolean;
  activo: boolean;
  pbi_workspaces?: { nombre: string } | null;
}

export interface PermisoPBI {
  id: string;
  reporte_fk: string;
  tipo: "usuario" | "rol";
  usuario_id: string | null;
  rol_id: string | null;
  rls_roles: string[];
  rls_username_tpl: string | null;
}

export interface TokenEmbed {
  embed_token: string;
  embed_url: string;
  report_id: string;
  expira_en: string;
}
