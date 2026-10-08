import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Shared auth preamble for route handlers and server actions.
 *
 * Uses getSession() rather than getUser() deliberately: getUser() calls the
 * Supabase Auth API on every request and caused 429 rate limits (see
 * REMEDIATION-PLAN.md S3). Row Level Security still scopes every query to
 * auth.uid(), so this only decides whether to return 401 early.
 */
export async function requireUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return { supabase, user: session?.user ?? null };
}
