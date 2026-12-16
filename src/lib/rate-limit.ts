import { NextRequest, NextResponse } from 'next/server';

export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  maxKeys?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Bounded in-memory sliding-window rate limiter for single-instance Next.js
 * deployments. Old timestamps are pruned on each check and expired/oldest keys
 * are evicted when `maxKeys` is reached so memory remains bounded.
 */
export function createRateLimiter({
  limit,
  windowMs,
  maxKeys = 10_000,
}: RateLimiterOptions) {
  const store = new Map<string, number[]>();

  function pruneExpired(now: number) {
    const cutoff = now - windowMs;
    for (const [key, timestamps] of store.entries()) {
      const fresh = timestamps.filter(ts => ts > cutoff);
      if (fresh.length === 0) {
        store.delete(key);
      } else {
        store.set(key, fresh);
      }
    }
  }

  return {
    check(key: string): RateLimitResult {
      const now = Date.now();
      const cutoff = now - windowMs;
      const existing = (store.get(key) ?? []).filter(ts => ts > cutoff);

      if (existing.length >= limit) {
        store.set(key, existing);
        const retryAfterSec = Math.max(
          1,
          Math.ceil((existing[0] + windowMs - now) / 1000),
        );
        return { allowed: false, remaining: 0, retryAfterSec };
      }

      if (!store.has(key) && store.size >= maxKeys) {
        pruneExpired(now);
        if (store.size >= maxKeys) {
          const oldestKey = store.keys().next().value;
          if (oldestKey !== undefined) {
            store.delete(oldestKey);
          }
        }
      }

      existing.push(now);
      store.set(key, existing);
      return {
        allowed: true,
        remaining: Math.max(0, limit - existing.length),
        retryAfterSec: 0,
      };
    },

    reset() {
      store.clear();
    },
  };
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers?.get?.('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers?.get?.('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function rateLimitResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    {
      error: 'Too many requests. Please try again later.',
      code: 'RATE_LIMIT',
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSec),
      },
    },
  );
}
