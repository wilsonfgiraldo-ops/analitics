import { describe, it, expect } from "vitest";
import { decodeJwtPayload } from "./jwt";

// Construye un JWT de juguete (header.payload.signature) con payload base64url.
function fakeJwt(payload: Record<string, unknown>): string {
  const b64url = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.firma`;
}

describe("decodeJwtPayload", () => {
  it("decodifica los claims del payload", () => {
    const token = fakeJwt({
      sub: "u1",
      org_id: "org-123",
      rol: "propietario",
      permisos: ["dashboards.crear"],
    });
    const claims = decodeJwtPayload(token);
    expect(claims?.sub).toBe("u1");
    expect(claims?.org_id).toBe("org-123");
    expect(claims?.permisos).toEqual(["dashboards.crear"]);
  });

  it("retorna null para tokens inválidos o ausentes", () => {
    expect(decodeJwtPayload(null)).toBeNull();
    expect(decodeJwtPayload("")).toBeNull();
    expect(decodeJwtPayload("no-es-jwt")).toBeNull();
    expect(decodeJwtPayload("a.b")).toBeNull();
  });
});
