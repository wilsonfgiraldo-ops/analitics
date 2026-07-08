// Tipo Result compartido por las Edge Functions. Espejo de src/lib/result.ts.
// Convención Soltec: los servicios de efectos externos NUNCA lanzan; retornan
// { ok } y registran el error. Reservamos throw para bugs.

export type Result<T, E = string> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}
