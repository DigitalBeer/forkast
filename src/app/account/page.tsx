'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Crown, CreditCard, Calendar, AlertCircle, Check, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { PaperPage } from '@/components/layout/PaperPage';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/auth';
import { useSubscription } from '@/hooks/useSubscription';
import {
  FREE_TIER_MEAL_LIMIT,
  FREE_TIER_WARNING_THRESHOLD,
  PREMIUM_FEATURES,
  PREMIUM_PRICE_LABEL,
} from '@/lib/subscription';

function CheckoutSuccessBanner({ onSuccess }: { onSuccess: () => Promise<unknown> }) {
  const searchParams = useSearchParams();
  const isSuccess = searchParams.get('success') === 'true';

  useEffect(() => {
    if (isSuccess) {
      void onSuccess();
    }
  }, [isSuccess, onSuccess]);

  if (!isSuccess) return null;

  return (
    <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 flex items-center gap-3">
      <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
      <p className="text-sm font-medium text-green-900">
        Welcome to Premium! Your subscription is active.
      </p>
    </div>
  );
}

export default function AccountPage() {
  const user = useAuthStore(s => s.user);
  const authLoading = useAuthStore(s => s.loading);
  const {
    isPremium,
    mealCount,
    currentPeriodEnd,
    hasStripeCustomer,
    loading: subLoading,
    refetch,
  } = useSubscription();
  const [billingLoading, setBillingLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [authLoading, user, router]);

  const handleManageBilling = async () => {
    if (billingLoading) return;
    setBillingLoading(true);
    try {
      const response = await fetch('/api/stripe/portal', {
        method: 'POST',
      });

      if (response.ok) {
        const { url } = await response.json();
        window.location.href = url;
      } else {
        toast.error('Could not open billing settings. Please try again.');
      }
    } catch {
      toast.error('Could not open billing settings. Please try again.');
    } finally {
      setBillingLoading(false);
    }
  };

  if (authLoading || subLoading || !user) {
    return (
      <PaperPage>
        <div className="flex items-center justify-center py-32">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-forkast-crimson mx-auto"></div>
            <p className="mt-4 text-forkast-ink-soft font-serif">Loading account...</p>
          </div>
        </div>
      </PaperPage>
    );
  }

  const periodEnd = currentPeriodEnd ? new Date(currentPeriodEnd) : null;
  const remainingMeals = Math.max(0, FREE_TIER_MEAL_LIMIT - mealCount);

  return (
    <PaperPage>
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-hand font-bold text-forkast-ink mb-8">Account Settings</h1>

        <Suspense fallback={null}>
          <CheckoutSuccessBanner onSuccess={refetch} />
        </Suspense>

        {/* Subscription Status Card */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className={`p-3 rounded-lg ${isPremium ? 'bg-yellow-100' : 'bg-gray-100'}`}>
                <Crown className={`w-6 h-6 ${isPremium ? 'text-yellow-600' : 'text-gray-400'}`} />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-900">
                  {isPremium ? 'Premium Plan' : 'Free Plan'}
                </h2>
                <p className="text-sm text-gray-600">
                  {isPremium ? PREMIUM_PRICE_LABEL : `Limited to ${FREE_TIER_MEAL_LIMIT} meals`}
                </p>
              </div>
            </div>
            {!isPremium && (
              <Link
                href="/pricing"
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium"
              >
                Upgrade
              </Link>
            )}
          </div>

          {isPremium && periodEnd && (
            <div className="flex items-center gap-2 text-sm text-gray-600 mb-4">
              <Calendar className="w-4 h-4" />
              <span>
                Renews on {periodEnd.toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>
          )}

          <div className="border-t pt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-600">Meals used</span>
              <span className="text-sm font-semibold text-gray-900">
                {mealCount} {isPremium ? '(unlimited)' : `/ ${FREE_TIER_MEAL_LIMIT}`}
              </span>
            </div>
            {!isPremium && (
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-primary h-2 rounded-full transition-all"
                  style={{ width: `${Math.min((mealCount / FREE_TIER_MEAL_LIMIT) * 100, 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Billing Management */}
        {isPremium && hasStripeCustomer && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-lg bg-blue-100">
                  <CreditCard className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Billing &amp; Payments</h2>
                  <p className="text-sm text-gray-600">
                    Manage your payment methods and billing history
                  </p>
                </div>
              </div>
              <button
                onClick={handleManageBilling}
                disabled={billingLoading}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {billingLoading ? 'Opening...' : 'Manage'}
              </button>
            </div>
          </div>
        )}

        {/* Free Tier Warning */}
        {!isPremium && mealCount >= FREE_TIER_WARNING_THRESHOLD && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-yellow-900 mb-1">
                  {remainingMeals === 0 ? 'Meal Limit Reached' : 'Approaching Meal Limit'}
                </h3>
                <p className="text-sm text-yellow-800 mb-3">
                  {remainingMeals === 0
                    ? `You have reached the free tier limit of ${FREE_TIER_MEAL_LIMIT} meals. Upgrade to Premium for unlimited meals.`
                    : `You have ${remainingMeals} meal${remainingMeals === 1 ? '' : 's'} remaining on the free tier. Upgrade to Premium for unlimited meals.`}
                </p>
                <Link
                  href="/pricing"
                  className="inline-flex items-center text-sm font-medium text-yellow-900 hover:text-yellow-800"
                >
                  View Pricing →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Taste Preferences */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-primary/10">
                <svg className="w-6 h-6 text-primary" viewBox="0 0 24 24" fill="none">
                  <path d="M12 6v6m0 0v6m0-6h6m-6 0H6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Profile &amp; preferences</h2>
                <p className="text-sm text-gray-600">Name, email, password, diets and meal styles</p>
              </div>
            </div>
            <Link
              href="/profile"
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium text-gray-700 text-sm"
            >
              Edit
            </Link>
          </div>
        </div>

        {/* Features List */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {isPremium ? 'Your Premium Features' : 'Upgrade to Premium'}
          </h2>
          <ul className="space-y-3">
            {PREMIUM_FEATURES.map(feature => (
              <li key={feature} className="flex items-center gap-3">
                <Check
                  className={`w-4 h-4 ${isPremium ? 'text-primary' : 'text-gray-300'}`}
                  aria-hidden="true"
                />
                <span className={isPremium ? 'text-gray-900' : 'text-gray-500'}>{feature}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </PaperPage>
  );
}
