import { describe, it, expect } from 'vitest';
import {
  assertSafeE2eTarget,
  extractSupabaseSessionExpiry,
  isLocalSupabaseUrl,
  isStorageStateExpired,
} from '../../e2e/helpers/session-guard';

function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = toBase64Url(JSON.stringify(payload));
  return `${header}.${body}.signature`;
}

describe('isLocalSupabaseUrl', () => {
  it('accepts local development Supabase URLs', () => {
    expect(isLocalSupabaseUrl('http://127.0.0.1:54321')).toBe(true);
    expect(isLocalSupabaseUrl('http://localhost:54321')).toBe(true);
    expect(isLocalSupabaseUrl('http://[::1]:54321')).toBe(true);
    expect(isLocalSupabaseUrl('http://host.docker.internal:54321')).toBe(true);
    expect(isLocalSupabaseUrl('https://supabase.localhost')).toBe(true);
  });

  it('rejects remote, invalid, or empty URLs', () => {
    expect(isLocalSupabaseUrl('https://abcxyz.supabase.co')).toBe(false);
    expect(isLocalSupabaseUrl('not-a-url')).toBe(false);
    expect(isLocalSupabaseUrl('')).toBe(false);
    expect(isLocalSupabaseUrl(undefined)).toBe(false);
  });
});

describe('assertSafeE2eTarget', () => {
  it('allows local Supabase URLs and unset URLs', () => {
    expect(() =>
      assertSafeE2eTarget({
        NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      }),
    ).not.toThrow();
    expect(() => assertSafeE2eTarget({})).not.toThrow();
  });

  it('throws when pointing at a remote Supabase URL without override', () => {
    expect(() =>
      assertSafeE2eTarget({
        NEXT_PUBLIC_SUPABASE_URL: 'https://prod-project.supabase.co',
      }),
    ).toThrow(/non-local Supabase URL/i);
  });

  it('allows remote Supabase URL when ALLOW_REMOTE_E2E=1 or true', () => {
    expect(() =>
      assertSafeE2eTarget({
        NEXT_PUBLIC_SUPABASE_URL: 'https://prod-project.supabase.co',
        ALLOW_REMOTE_E2E: '1',
      }),
    ).not.toThrow();

    expect(() =>
      assertSafeE2eTarget({
        NEXT_PUBLIC_SUPABASE_URL: 'https://prod-project.supabase.co',
        ALLOW_REMOTE_E2E: 'true',
      }),
    ).not.toThrow();
  });
});

describe('extractSupabaseSessionExpiry & isStorageStateExpired', () => {
  it('extracts expires_at from a single base64-prefixed SSR cookie', () => {
    const expiresAt = 1_800_000_000;
    const encoded = `base64-${toBase64Url(JSON.stringify({ expires_at: expiresAt }))}`;
    const state = {
      cookies: [{ name: 'sb-127-auth-token', value: encoded }],
    };

    expect(extractSupabaseSessionExpiry(state)).toBe(expiresAt);
    expect(isStorageStateExpired(state, (expiresAt - 120) * 1000)).toBe(false);
    expect(isStorageStateExpired(state, (expiresAt - 30) * 1000)).toBe(true);
  });

  it('reassembles out-of-order chunked SSR cookies with URI encoding', () => {
    const expiresAt = 1_900_000_000;
    const encoded = `base64-${toBase64Url(JSON.stringify({ expires_at: expiresAt }))}`;
    const splitAt = Math.floor(encoded.length / 2);
    const part0 = encodeURIComponent(encoded.slice(0, splitAt));
    const part1 = encodeURIComponent(encoded.slice(splitAt));

    const state = {
      cookies: [
        { name: 'sb-local-auth-token.1', value: part1 },
        { name: 'sb-local-auth-token.0', value: part0 },
      ],
    };

    expect(extractSupabaseSessionExpiry(state)).toBe(expiresAt);
  });

  it('falls back to access_token JWT exp when expires_at is absent', () => {
    const exp = 1_850_000_000;
    const jwt = makeFakeJwt({ sub: 'user-1', exp });
    const state = {
      cookies: [
        {
          name: 'sb-local-auth-token',
          value: JSON.stringify({ access_token: jwt }),
        },
      ],
    };

    expect(extractSupabaseSessionExpiry(state)).toBe(exp);
    expect(isStorageStateExpired(state, (exp - 300) * 1000)).toBe(false);
    expect(isStorageStateExpired(state, (exp - 10) * 1000)).toBe(true);
  });

  it('returns null / expired for corrupt cookies or legacy auth-state localStorage', () => {
    const legacyState = {
      cookies: [{ name: 'sb-local-auth-token', value: 'not-json' }],
      origins: [
        {
          origin: 'http://localhost:3001',
          localStorage: [
            {
              name: 'auth-state',
              value: JSON.stringify({
                state: { session: { expires_at: 2_000_000_000 } },
              }),
            },
          ],
        },
      ],
    };

    expect(extractSupabaseSessionExpiry(legacyState)).toBeNull();
    expect(isStorageStateExpired(legacyState)).toBe(true);
  });
});
