export interface StorageStateCookie {
  name: string;
  value: string;
  expires?: number;
}

export interface StorageStateOrigin {
  origin: string;
  localStorage?: Array<{
    name: string;
    value: string;
  }>;
}

export interface StorageStateLike {
  cookies?: StorageStateCookie[];
  origins?: StorageStateOrigin[];
}

const SUPABASE_AUTH_COOKIE_RE = /^(sb-.*-auth-token)(?:\.(\d+))?$/;
const SUPABASE_AUTH_STORAGE_RE = /^sb-.*-auth-token$/;

/**
 * Return true only for loopback / local development Supabase URLs.
 */
export function isLocalSupabaseUrl(url: string | undefined): boolean {
  if (!url) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const hostname = parsed.hostname.toLowerCase();
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1' ||
    hostname === 'host.docker.internal' ||
    hostname.endsWith('.localhost')
  );
}

/**
 * Prevent E2E runs from accidentally mutating a non-local Supabase project
 * unless ALLOW_REMOTE_E2E=1 (or true) is explicitly set.
 */
export function assertSafeE2eTarget(
  env: Record<string, string | undefined>,
): void {
  if (env.ALLOW_REMOTE_E2E === '1' || env.ALLOW_REMOTE_E2E === 'true') {
    return;
  }

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (supabaseUrl && !isLocalSupabaseUrl(supabaseUrl)) {
    throw new Error(
      `Refusing to run E2E tests against non-local Supabase URL "${supabaseUrl}". ` +
        'E2E tests sign in as a real user and create/delete data. ' +
        'Point .env.e2e or .env.development.local at local Supabase, or set ALLOW_REMOTE_E2E=1 to override.',
    );
  }
}

function decodeBase64UrlToUtf8(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLength);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function tryDecodeUriComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractExpFromJwt(token: string): number | null {
  const parts = token.split('.');
  if (parts.length < 2 || !parts[1]) {
    return null;
  }

  try {
    const payloadJson = decodeBase64UrlToUtf8(parts[1]);
    const payload = JSON.parse(payloadJson) as { exp?: unknown };
    return typeof payload?.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp
      : null;
  } catch {
    return null;
  }
}

function extractExpiryFromSessionPayload(rawValue: string): number | null {
  const decodedUri = tryDecodeUriComponent(rawValue.trim());
  const jsonText = decodedUri.startsWith('base64-')
    ? decodeBase64UrlToUtf8(decodedUri.slice('base64-'.length))
    : decodedUri;

  try {
    const parsed = JSON.parse(jsonText) as {
      expires_at?: unknown;
      access_token?: unknown;
    };

    if (
      typeof parsed?.expires_at === 'number' &&
      Number.isFinite(parsed.expires_at)
    ) {
      return parsed.expires_at;
    }

    if (typeof parsed?.access_token === 'string') {
      return extractExpFromJwt(parsed.access_token);
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Extract the Unix epoch expiration timestamp (in seconds) from a Playwright
 * storageState snapshot produced by @supabase/ssr.
 */
export function extractSupabaseSessionExpiry(
  storageState: StorageStateLike,
): number | null {
  const cookieGroups = new Map<
    string,
    Array<{ index: number; value: string }>
  >();

  for (const cookie of storageState.cookies ?? []) {
    const match = SUPABASE_AUTH_COOKIE_RE.exec(cookie.name);
    if (!match) {
      continue;
    }

    const baseName = match[1];
    const chunkIndex = match[2] !== undefined ? Number(match[2]) : -1;
    const group = cookieGroups.get(baseName) ?? [];
    group.push({ index: chunkIndex, value: cookie.value });
    cookieGroups.set(baseName, group);
  }

  for (const chunks of cookieGroups.values()) {
    chunks.sort((a, b) => a.index - b.index);
    const combined = chunks.map(c => c.value).join('');
    const expiry = extractExpiryFromSessionPayload(combined);
    if (expiry !== null) {
      return expiry;
    }
  }

  for (const origin of storageState.origins ?? []) {
    for (const item of origin.localStorage ?? []) {
      if (
        SUPABASE_AUTH_STORAGE_RE.test(item.name) &&
        typeof item.value === 'string'
      ) {
        const expiry = extractExpiryFromSessionPayload(item.value);
        if (expiry !== null) {
          return expiry;
        }
      }
    }
  }

  return null;
}

/**
 * Return true if the saved Supabase session is missing, unparseable, expired,
 * or has fewer than `minRemainingSec` seconds left.
 */
export function isStorageStateExpired(
  storageState: StorageStateLike,
  nowMs = Date.now(),
  minRemainingSec = 60,
): boolean {
  const expiresAt = extractSupabaseSessionExpiry(storageState);
  if (expiresAt === null) {
    return true;
  }

  const nowSec = Math.floor(nowMs / 1000);
  return expiresAt - nowSec < minRemainingSec;
}
