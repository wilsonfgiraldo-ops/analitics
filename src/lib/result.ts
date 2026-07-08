/**
 * Tipo Result — convención de toda la plataforma (heredada del stack Soltec):
 * las operaciones que pueden fallar de forma esperada NO lanzan; retornan un
 * Result que el llamador inspecciona. Reservamos `throw` para errores de
 * programación (bugs), no para flujos de negocio.
 *
 * El mismo contrato lo usan las Edge Functions (ver supabase/functions/_shared/result.ts).
 */
export type Result<T, E = string> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function isOk<T, E>(r: Result<T, E>): r is { ok: true; value: T } {
  return r.ok;
}

export function isErr<T, E>(r: Result<T, E>): r is { ok: false; error: E } {
  return !r.ok;
}

/** Devuelve el valor o un fallback si el Result es de error. */
export function unwrapOr<T, E>(r: Result<T, E>, fallback: T): T {
  return r.ok ? r.value : fallback;
}

/** Transforma el valor de un Result exitoso; propaga el error sin tocarlo. */
export function mapResult<T, U, E>(
  r: Result<T, E>,
  fn: (value: T) => U,
): Result<U, E> {
  return r.ok ? ok(fn(r.value)) : r;
}
