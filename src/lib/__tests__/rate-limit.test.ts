import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRateLimiter, getClientIp, rateLimitResponse } from '../rate-limit';

describe('rate-limit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-05T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows up to limit requests and blocks limit + 1 with retryAfterSec >= 1', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });

    expect(limiter.check('user-1')).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSec: 0,
    });
    expect(limiter.check('user-1')).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSec: 0,
    });

    const blocked = limiter.check('user-1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBe(60);

    // Independent key is unaffected
    expect(limiter.check('user-2').allowed).toBe(true);
  });

  it('resets after windowMs elapses', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 10_000 });

    expect(limiter.check('user-1').allowed).toBe(true);
    expect(limiter.check('user-1').allowed).toBe(false);

    vi.advanceTimersByTime(10_001);
    expect(limiter.check('user-1').allowed).toBe(true);
  });

  it('bounds memory via maxKeys eviction', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });

    expect(limiter.check('k1').allowed).toBe(true);
    expect(limiter.check('k2').allowed).toBe(true);
    // Triggers eviction of oldest key k1
    expect(limiter.check('k3').allowed).toBe(true);
    expect(limiter.check('k1').allowed).toBe(true);
  });

  it('extracts client IP from x-forwarded-for or x-real-ip', () => {
    const reqForwarded = {
      headers: new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }),
    } as unknown as import('next/server').NextRequest;
    expect(getClientIp(reqForwarded)).toBe('203.0.113.9');

    const reqRealIp = {
      headers: new Headers({ 'x-real-ip': '198.51.100.7' }),
    } as unknown as import('next/server').NextRequest;
    expect(getClientIp(reqRealIp)).toBe('198.51.100.7');
  });

  it('builds a 429 response with Retry-After header', async () => {
    const res = rateLimitResponse(42);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('42');
    expect(await res.json()).toMatchObject({ code: 'RATE_LIMIT' });
  });
});
