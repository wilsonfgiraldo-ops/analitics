/**
 * Decodifica el payload de un JWT SIN verificar la firma.
 * Uso EXCLUSIVO en el cliente para leer claims de presentación (org, rol,
 * permisos) y decidir qué mostrar. La seguridad real la impone RLS en la base
 * de datos con el token verificado; nunca confíes en esto para autorizar.
 */
export interface AuthClaims {
  sub: string;
  email?: string;
  org_id?: string;
  rol?: string;
  permisos?: string[];
  exp?: number;
  [key: string]: unknown;
}

export function decodeJwtPayload(token: string | undefined | null): AuthClaims | null {
  if (!token) return null;
  const partes = token.split(".");
  if (partes.length !== 3) return null;
  try {
    const base64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const relleno = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = decodeURIComponent(
      atob(relleno)
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join(""),
    );
    return JSON.parse(json) as AuthClaims;
  } catch {
    return null;
  }
}
