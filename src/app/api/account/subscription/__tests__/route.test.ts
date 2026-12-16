import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createFakeSupabase } from '../../../../../../tests/helpers/fake-supabase';

const { requireUserMock } = vi.hoisted(() => ({ requireUserMock: vi.fn() }));
vi.mock('@/lib/supabase/require-user', () => ({ requireUser: requireUserMock }));

import { GET } from '../route';
import { FREE_TIER_MEAL_LIMIT } from '@/lib/subscription';

describe('GET /api/account/subscription', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns 401 when unauthenticated', async () => {
    requireUserMock.mockResolvedValue({ supabase: {}, user: null });
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('returns free-tier limits without exposing raw stripe_customer_id', async () => {
    const fake = createFakeSupabase({
      profiles: [{ data: { subscription_status: 'free', subscription_current_period_end: null, stripe_customer_id: null } }],
      meals: [{ count: 10 }],
    });
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({
      isPremium: false,
      subscriptionStatus: 'free',
      currentPeriodEnd: null,
      hasStripeCustomer: false,
      mealCount: 10,
      mealLimit: FREE_TIER_MEAL_LIMIT,
      canAddMeals: true,
    });
    expect(json).not.toHaveProperty('stripe_customer_id');
  });

  it('sets canAddMeals to false when free user hits the limit', async () => {
    const fake = createFakeSupabase({
      profiles: [{ data: { subscription_status: 'free', subscription_current_period_end: null, stripe_customer_id: null } }],
      meals: [{ count: FREE_TIER_MEAL_LIMIT }],
    });
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.canAddMeals).toBe(false);
  });

  it('returns unlimited mealLimit (null) and period end for premium users', async () => {
    const fake = createFakeSupabase({
      profiles: [
        {
          data: {
            subscription_status: 'premium',
            subscription_current_period_end: '2027-01-01T00:00:00.000Z',
            stripe_customer_id: 'cus_secret_123',
          },
        },
      ],
      meals: [{ count: 120 }],
    });
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({
      isPremium: true,
      subscriptionStatus: 'premium',
      currentPeriodEnd: '2027-01-01T00:00:00.000Z',
      hasStripeCustomer: true,
      mealCount: 120,
      mealLimit: null,
      canAddMeals: true,
    });
    expect(JSON.stringify(json)).not.toContain('cus_secret_123');
  });

  it('returns 500 when Supabase query fails', async () => {
    const fake = createFakeSupabase({
      profiles: [{ error: { message: 'db down' } }],
      meals: [{ count: 0 }],
    });
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const res = await GET();
    expect(res.status).toBe(500);
  });
});
