import * as Sentry from '@sentry/nextjs';

// Loads the Sentry server/edge configs. Lives in src/ because the app uses a
// src directory. Next 14 only calls this when `experimental.instrumentationHook`
// is enabled in next.config.mjs.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
  }
}

export const onRequestError = Sentry.captureRequestError;
