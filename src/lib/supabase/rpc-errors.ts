/**
 * True when PostgREST or Postgres reports that a stored function does not exist
 * yet (e.g. app deployed ahead of a pending migration).
 * - PGRST202: PostgREST could not find the function in the schema cache.
 * - 42883: Postgres undefined_function.
 */
export function isMissingRpcError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === 'PGRST202' || code === '42883';
}
