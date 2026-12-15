import type { SupabaseClient } from '@supabase/supabase-js';

function isLocalSupabaseUrl(urlString: string): boolean {
  try {
    const { hostname } = new URL(urlString);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === 'host.docker.internal'
    );
  } catch {
    return false;
  }
}

/**
 * Prevents accidentally mutating a live/production Supabase project when
 * running maintenance scripts. Non-local URLs require explicit `--confirm-prod`.
 */
export function assertSafeTarget(
  supabaseUrl: string,
  argv: string[] = process.argv.slice(2),
): void {
  if (isLocalSupabaseUrl(supabaseUrl)) {
    return;
  }

  if (!argv.includes('--confirm-prod')) {
    console.error(
      `\nRefusing to run against non-local Supabase URL: ${supabaseUrl}`,
    );
    console.error(
      'Pass --confirm-prod explicitly if you intend to mutate this database.',
    );
    process.exit(1);
  }
}

/**
 * Return the first positional argument (ignoring `--flags`).
 */
export function getPositionalArg(
  argv: string[] = process.argv.slice(2),
): string | undefined {
  return argv.find(arg => !arg.startsWith('--'));
}

/**
 * Look up a Supabase Auth user by email, paginating past the default 50-user
 * page limit and matching case-insensitively.
 */
export async function findUserByEmail(
  supabase: SupabaseClient,
  email: string,
): Promise<{ id: string; email: string } | null> {
  const target = email.trim().toLowerCase();
  const perPage = 200;

  for (let page = 1; page <= 100; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) {
      throw error;
    }

    const users = data?.users ?? [];
    const match = users.find(u => u.email?.toLowerCase() === target);
    if (match && match.email) {
      return { id: match.id, email: match.email };
    }

    if (users.length < perPage) {
      break;
    }
  }

  return null;
}
