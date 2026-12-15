import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockRequireUser, mockPortalCreate } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPortalCreate: vi.fn(),
}));

vi.mock('@/lib/supabase/require-user', () => ({
  requireUser: mockRequireUser,
}));

vi.mock('@/lib/stripe', () => ({
  stripe: {
    billingPortal: { sessions: { create: mockPortalCreate } },
  },
}));

vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://forkast.example.com');

import { POST } from '../route';

function makeRequest() {
  return {
    nextUrl: new URL('http://localhost/api/stripe/portal'),
  } as unknown as import('next/server').NextRequest;
}

describe('POST /api/stripe/portal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    mockRequireUser.mockResolvedValue({ supabase: {}, user: null });

    const res = await POST(makeRequest());
    expect(res.status).toBe(401);
    expect(mockPortalCreate).not.toHaveBeenCalled();
  });

  it('returns 404 when the user has no Stripe customer id', async () => {
    mockRequireUser.mockResolvedValue({
      user: { id: 'user-1' },
      supabase: {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { stripe_customer_id: null },
                error: null,
              }),
            }),
          }),
        }),
      },
    });

    const res = await POST(makeRequest());
    expect(res.status).toBe(404);
    expect(mockPortalCreate).not.toHaveBeenCalled();
  });

  it('creates and returns a billing portal URL for an existing Stripe customer', async () => {
    mockRequireUser.mockResolvedValue({
      user: { id: 'user-1' },
      supabase: {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { stripe_customer_id: 'cus_123' },
                error: null,
              }),
            }),
          }),
        }),
      },
    });
    mockPortalCreate.mockResolvedValue({ url: 'https://billing.stripe.com/session/abc' });

    const res = await POST(makeRequest());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ url: 'https://billing.stripe.com/session/abc' });
    expect(mockPortalCreate).toHaveBeenCalledWith({
      customer: 'cus_123',
      return_url: 'https://forkast.example.com/account',
    });
  });
});
