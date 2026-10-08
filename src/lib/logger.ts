import * as Sentry from '@sentry/nextjs';

// Sentry is initialised by instrumentation.ts (server/edge) and by
// withSentryConfig in next.config.mjs (client). When no DSN is configured the
// Sentry calls below are no-ops, so the console output is the only record --
// which is why it is always written, in every environment (it is what
// `docker logs` shows).

function extractSafeDetails(error: unknown): { message: string; code?: string } {
  if (error instanceof Error) {
    return { message: error.message };
  }
  if (error && typeof error === 'object') {
    const e = error as { message?: unknown; code?: unknown };
    return {
      message: typeof e.message === 'string' ? e.message : 'Unknown error',
      code: typeof e.code === 'string' ? e.code : undefined,
    };
  }
  return { message: String(error) };
}

/**
 * Log an error with context to the console and Sentry. Never logs a raw
 * error object (which, for Supabase errors, can contain query fragments) --
 * only its message and code.
 */
export function logError(context: string, error: unknown): void {
  const { message, code } = extractSafeDetails(error);

  console.error(`[${context}]`, message, code ? `(code: ${code})` : '');

  Sentry.captureException(error instanceof Error ? error : new Error(message), {
    tags: { context },
    extra: code ? { code } : undefined,
  });
}

/** Report a non-error condition worth tracking (e.g. a recoverable state). */
export function logWarn(context: string, message: string): void {
  console.warn(`[${context}]`, message);
  Sentry.captureMessage(message, { level: 'warning', tags: { context } });
}
