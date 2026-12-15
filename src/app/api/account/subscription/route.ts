import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { FREE_TIER_MEAL_LIMIT } from '@/lib/subscription';
import { logError } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export interface AccountSubscriptionResponse {
  isPremium: boolean;
  subscriptionStatus: 'free' | 'premium';
  currentPeriodEnd: string | null;
  hasStripeCustomer: boolean;
  mealCount: number;
  mealLimit: number | null;
  canAddMeals: boolean;
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [profileResult, countResult] = await Promise.all([
      supabase
        .from('profiles')
        .select('subscription_status, subscription_current_period_end, stripe_customer_id')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('meals')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id),
    ]);

    if (profileResult.error) {
      logError('GET /api/account/subscription (profile)', profileResult.error);
      return NextResponse.json(
        { error: 'Failed to load subscription status' },
        { status: 500 },
      );
    }

    if (countResult.error) {
      logError('GET /api/account/subscription (meals count)', countResult.error);
      return NextResponse.json(
        { error: 'Failed to load subscription status' },
        { status: 500 },
      );
    }

    const profile = profileResult.data;
    const isPremium = profile?.subscription_status === 'premium';
    const mealCount = countResult.count ?? 0;

    const payload: AccountSubscriptionResponse = {
      isPremium,
      subscriptionStatus: isPremium ? 'premium' : 'free',
      currentPeriodEnd: profile?.subscription_current_period_end ?? null,
      hasStripeCustomer: Boolean(profile?.stripe_customer_id),
      mealCount,
      mealLimit: isPremium ? null : FREE_TIER_MEAL_LIMIT,
      canAddMeals: isPremium || mealCount < FREE_TIER_MEAL_LIMIT,
    };

    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    logError('GET /api/account/subscription', error);
    return NextResponse.json(
      { error: 'Failed to load subscription status' },
      { status: 500 },
    );
  }
}
