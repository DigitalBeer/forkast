'use client';

import { useQuery } from '@tanstack/react-query';
import { FREE_TIER_MEAL_LIMIT } from '@/lib/subscription';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store/auth';
import type { AccountSubscriptionResponse } from '@/app/api/account/subscription/route';

export { FREE_TIER_MEAL_LIMIT };

export interface SubscriptionStatus {
  isPremium: boolean;
  mealCount: number;
  mealLimit: number;
  canAddMeals: boolean;
  loading: boolean;
  currentPeriodEnd: string | null;
  hasStripeCustomer: boolean;
  refetch: () => Promise<unknown>;
}

export function useSubscription(): SubscriptionStatus {
  const user = useAuthStore(s => s.user);
  const authLoading = useAuthStore(s => s.loading);

  const { data, isLoading, isError, refetch } = useQuery<AccountSubscriptionResponse>({
    queryKey: queryKeys.subscription.current,
    queryFn: async () => {
      const response = await fetch('/api/account/subscription');
      if (!response.ok) {
        throw new Error('Failed to load subscription status');
      }
      return (await response.json()) as AccountSubscriptionResponse;
    },
    enabled: !authLoading && !!user,
    staleTime: 60 * 1000,
  });

  if (authLoading || (!!user && isLoading)) {
    return {
      isPremium: false,
      mealCount: 0,
      mealLimit: FREE_TIER_MEAL_LIMIT,
      canAddMeals: true,
      loading: true,
      currentPeriodEnd: null,
      hasStripeCustomer: false,
      refetch,
    };
  }

  if (!user || isError || !data) {
    if (isError) {
      console.error('useSubscription: failed to fetch subscription status');
    }
    return {
      isPremium: false,
      mealCount: 0,
      mealLimit: FREE_TIER_MEAL_LIMIT,
      canAddMeals: true,
      loading: false,
      currentPeriodEnd: null,
      hasStripeCustomer: false,
      refetch,
    };
  }

  return {
    isPremium: data.isPremium,
    mealCount: data.mealCount,
    mealLimit: data.mealLimit ?? Infinity,
    canAddMeals: data.canAddMeals,
    loading: false,
    currentPeriodEnd: data.currentPeriodEnd,
    hasStripeCustomer: data.hasStripeCustomer,
    refetch,
  };
}
