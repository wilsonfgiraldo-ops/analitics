import { describe, it, expect } from "vitest";
import type { Result } from "./result";
import { ok, err, isOk, isErr, unwrapOr, mapResult } from "./result";

describe("Result", () => {
  it("ok() produce un resultado exitoso", () => {
    const r = ok(42);
    expect(r.ok).toBe(true);
    expect(isOk(r)).toBe(true);
    expect(isErr(r)).toBe(false);
    if (r.ok) expect(r.value).toBe(42);
  });

  it("err() produce un resultado de error", () => {
    const r = err("boom");
    expect(r.ok).toBe(false);
    expect(isErr(r)).toBe(true);
    if (!r.ok) expect(r.error).toBe("boom");
  });

  it("unwrapOr devuelve el valor cuando es ok", () => {
    expect(unwrapOr(ok(10), 0)).toBe(10);
  });

  it("unwrapOr devuelve el fallback cuando es error", () => {
    const r: Result<number, string> = err("x");
    expect(unwrapOr(r, 0)).toBe(0);
  });

  it("mapResult transforma solo el valor exitoso", () => {
    expect(mapResult(ok(2), (n) => n * 3)).toEqual({ ok: true, value: 6 });
  });

  it("mapResult propaga el error sin invocar la función", () => {
    let llamada = false;
    const r = mapResult(err("e"), (n: number) => {
      llamada = true;
      return n;
    });
    expect(llamada).toBe(false);
    expect(r).toEqual({ ok: false, error: "e" });
  });
});
