import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  mockSupabase,
  mockSupabaseAdmin,
  mockCustomersCreate,
  mockCheckoutCreate,
} = vi.hoisted(() => ({
  mockSupabase: {
    auth: { getUser: vi.fn() },
    from: vi.fn(),
  },
  mockSupabaseAdmin: {
    from: vi.fn(),
  },
  mockCustomersCreate: vi.fn(),
  mockCheckoutCreate: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => mockSupabase),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => mockSupabaseAdmin),
}));

vi.mock('@/lib/stripe', () => ({
  stripe: {
    customers: { create: mockCustomersCreate },
    checkout: { sessions: { create: mockCheckoutCreate } },
  },
  STRIPE_PRICE_ID: 'price_test_123',
}));

vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://forkast.example.com');

import { POST } from '../route';

function makeRequest() {
  return {
    nextUrl: new URL('http://localhost/api/stripe/checkout'),
  } as unknown as import('next/server').NextRequest;
}

describe('POST /api/stripe/checkout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when auth.getUser fails or returns no user (blocks forged cookies)', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'invalid JWT' },
    });

    const res = await POST(makeRequest());
    expect(res.status).toBe(401);
    expect(mockCustomersCreate).not.toHaveBeenCalled();
    expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
  });

  it('returns 500 without touching Stripe or admin when profile lookup errors', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'u@example.com' } },
      error: null,
    });
    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: null,
            error: { message: 'connection lost' },
          }),
        }),
      }),
    });

    const res = await POST(makeRequest());
    expect(res.status).toBe(500);
    expect(mockCustomersCreate).not.toHaveBeenCalled();
    expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
  });

  it('returns 400 when user already has an active premium subscription', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'u@example.com' } },
      error: null,
    });
    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { stripe_customer_id: 'cus_existing', subscription_status: 'premium' },
            error: null,
          }),
        }),
      }),
    });

    const res = await POST(makeRequest());
    expect(res.status).toBe(400);
    expect(mockCheckoutCreate).not.toHaveBeenCalled();
  });

  it('creates a Stripe customer, upserts stripe_customer_id via admin, and returns checkout URL', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'u@example.com' } },
      error: null,
    });
    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { stripe_customer_id: null, subscription_status: 'free' },
            error: null,
          }),
        }),
      }),
    });

    const adminUpsert = vi.fn().mockResolvedValue({ error: null });
    mockSupabaseAdmin.from.mockReturnValue({ upsert: adminUpsert });
    mockCustomersCreate.mockResolvedValue({ id: 'cus_new' });
    mockCheckoutCreate.mockResolvedValue({ url: 'https://checkout.stripe.com/c/pay_123' });

    const res = await POST(makeRequest());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ url: 'https://checkout.stripe.com/c/pay_123' });
    expect(mockCustomersCreate).toHaveBeenCalledWith({
      email: 'u@example.com',
      metadata: { supabase_user_id: 'user-1' },
    });
    expect(adminUpsert).toHaveBeenCalledWith({
      id: 'user-1',
      stripe_customer_id: 'cus_new',
    });
    expect(mockCheckoutCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: 'cus_new',
        mode: 'subscription',
        line_items: [{ price: 'price_test_123', quantity: 1 }],
        success_url: 'https://forkast.example.com/account?success=true',
        cancel_url: 'https://forkast.example.com/pricing?canceled=true',
      }),
    );
  });
});
