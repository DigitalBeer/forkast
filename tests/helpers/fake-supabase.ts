import { vi } from 'vitest';

type Result = { data?: unknown; error?: unknown; count?: number | null };

/**
 * Minimal chainable stand-in for a Supabase query builder. Every builder
 * method returns the same chain; awaiting the chain resolves to the next
 * queued result for that table. Calls are recorded so tests can assert on
 * them, e.g. `calls('planned_meals', 'insert')`.
 */
export function createFakeSupabase(
  results: Record<string, Result[]>,
  rpcResults?: Record<string, Result[]>,
) {
  const queues: Record<string, Result[]> = Object.fromEntries(
    Object.entries(results).map(([table, list]) => [table, [...list]]),
  );
  const rpcQueues: Record<string, Result[]> = Object.fromEntries(
    Object.entries(rpcResults ?? {}).map(([fn, list]) => [fn, [...list]]),
  );
  const log: Array<{ table: string; method: string; args: unknown[] }> = [];
  const rpcLog: Array<{ fn: string; args: unknown[] }> = [];

  const methods = [
    'select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'in', 'gte',
    'lte', 'gt', 'lt', 'not', 'order', 'limit', 'range', 'single', 'maybeSingle',
  ];

  function chainFor(table: string) {
    const chain: Record<string, unknown> = {};
    for (const method of methods) {
      chain[method] = vi.fn((...args: unknown[]) => {
        log.push({ table, method, args });
        return chain;
      });
    }
    chain.then = (resolve: (value: Result) => void, reject?: (e: unknown) => void) => {
      const next = queues[table]?.shift();
      if (!next) {
        return Promise.reject(new Error(`No queued result for table "${table}"`)).then(
          resolve,
          reject,
        );
      }
      return Promise.resolve({ data: null, error: null, ...next }).then(resolve, reject);
    };
    return chain;
  }

  const client: {
    from: ReturnType<typeof vi.fn>;
    rpc?: ReturnType<typeof vi.fn>;
  } = { from: vi.fn((table: string) => chainFor(table)) };

  // Only attach `rpc` when rpcResults are provided so existing table-only
  // tests keep exercising the non-RPC fallback paths unchanged.
  if (rpcResults !== undefined) {
    client.rpc = vi.fn((fn: string, ...args: unknown[]) => {
      rpcLog.push({ fn, args });
      const next = rpcQueues[fn]?.shift();
      if (!next) {
        return Promise.reject(new Error(`No queued result for rpc "${fn}"`));
      }
      return Promise.resolve({ data: null, error: null, ...next });
    });
  }

  return {
    client,
    calls: (table: string, method: string) =>
      log.filter(entry => entry.table === table && entry.method === method).map(e => e.args),
    rpcCalls: (fn: string) =>
      rpcLog.filter(entry => entry.fn === fn).map(e => e.args),
  };
}
