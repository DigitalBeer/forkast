import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * The service-role key. SUPABASE_SERVICE_ROLE_KEY is the supported name;
 * EDGE_SERVICE_ROLE_KEY is a deprecated alias still read so existing
 * deployments keep working. This is the only place either is read.
 */
export function getServiceRoleKey(): string | undefined {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.EDGE_SERVICE_ROLE_KEY;
}

/**
 * Service-role Supabase client. Bypasses Row Level Security, so only use it
 * for operations that genuinely need to act outside a user's session (Stripe
 * webhook, public share links, writing billing columns). `server-only` makes
 * importing this from a client component a build error.
 */
export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getServiceRoleKey();
  if (!url || !key) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set',
    );
  }
  return createClient(url, key, { auth: { persistSession: false } });
}
