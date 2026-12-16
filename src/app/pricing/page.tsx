'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, Loader2, Info } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/auth';
import { useSubscription } from '@/hooks/useSubscription';
import {
  FREE_FEATURES,
  FREE_TIER_MEAL_LIMIT,
  PREMIUM_FEATURES,
  PREMIUM_PRICE_LABEL,
} from '@/lib/subscription';

function CheckoutCanceledBanner() {
  const searchParams = useSearchParams();
  if (searchParams.get('canceled') !== 'true') return null;

  return (
    <div className="max-w-3xl mx-auto mb-8 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 flex items-center gap-3">
      <Info className="w-5 h-5 text-blue-600 flex-shrink-0" aria-hidden="true" />
      <p className="text-sm text-blue-900">
        Checkout was canceled — you haven&apos;t been charged.
      </p>
    </div>
  );
}

const plans = [
  {
    name: 'Free',
    price: '£0',
    period: 'forever',
    description: "Everything you need to plan the family's meals",
    features: FREE_FEATURES,
    limitations: [`Limited to ${FREE_TIER_MEAL_LIMIT} meals`],
    cta: 'Get Started',
    ctaLink: '/signup',
    highlighted: false,
  },
  {
    name: 'Premium',
    price: PREMIUM_PRICE_LABEL.split('/')[0],
    period: 'per month',
    description: 'For big recipe collections',
    features: ['Everything in Free', ...PREMIUM_FEATURES],
    limitations: [],
    cta: 'Upgrade to Premium',
    // Signed-in users start a Stripe checkout (POST); everyone else signs up first.
    ctaLink: '/signup',
    checkout: true,
    highlighted: true,
  },
];

export default function PricingPage() {
  const user = useAuthStore(s => s.user);
  const { isPremium } = useSubscription();
  const [checkingOut, setCheckingOut] = useState(false);

  const startCheckout = async () => {
    setCheckingOut(true);
    try {
      const response = await fetch('/api/stripe/checkout', { method: 'POST' });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!response.ok || !data?.url) {
        throw new Error(data?.error || 'Could not start checkout');
      }
      window.location.href = data.url;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start checkout');
      setCheckingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Simple, Transparent Pricing
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Start free and upgrade when you&apos;re ready. No hidden fees, cancel anytime.
          </p>
        </div>

        <Suspense fallback={null}>
          <CheckoutCanceledBanner />
        </Suspense>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto mb-16">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`relative rounded-2xl border-2 p-8 ${
                plan.highlighted
                  ? 'border-primary shadow-xl scale-105'
                  : 'border-gray-200 shadow-md'
              }`}
            >
              {plan.highlighted && (
                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                  <span className="bg-primary text-white px-4 py-1 rounded-full text-sm font-semibold">
                    Most Popular
                  </span>
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-2xl font-bold text-gray-900 mb-2">
                  {plan.name}
                </h3>
                <p className="text-gray-600 text-sm">{plan.description}</p>
              </div>

              <div className="mb-6">
                <div className="flex items-baseline">
                  <span className="text-5xl font-bold text-gray-900">
                    {plan.price}
                  </span>
                  <span className="text-gray-600 ml-2">/{plan.period}</span>
                </div>
              </div>

              {'checkout' in plan && plan.checkout && user ? (
                isPremium ? (
                  <div className="mb-6 space-y-2">
                    <div className="w-full text-center py-2.5 px-6 rounded-lg font-semibold bg-green-50 text-green-800 border border-green-200">
                      Current Plan
                    </div>
                    <Link
                      href="/account"
                      className="block w-full text-center py-2.5 px-6 rounded-lg font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      Manage Billing
                    </Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={startCheckout}
                    disabled={checkingOut}
                    className="flex w-full items-center justify-center gap-2 py-3 px-6 rounded-lg font-semibold transition-colors mb-6 bg-primary text-white hover:bg-primary/90 disabled:opacity-60"
                  >
                    {checkingOut && <Loader2 className="h-4 w-4 animate-spin" />}
                    {plan.cta}
                  </button>
                )
              ) : (
                <Link
                  href={plan.ctaLink}
                  className={`block w-full text-center py-3 px-6 rounded-lg font-semibold transition-colors mb-6 ${
                    plan.highlighted
                      ? 'bg-primary text-white hover:bg-primary/90'
                      : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                  }`}
                >
                  {plan.cta}
                </Link>
              )}

              <div className="space-y-3">
                <p className="text-sm font-semibold text-gray-900 uppercase tracking-wide">
                  What&apos;s included:
                </p>
                {plan.features.map((feature) => (
                  <div key={feature} className="flex items-start">
                    <Check className="w-5 h-5 text-primary mr-3 flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">{feature}</span>
                  </div>
                ))}
              </div>

              {plan.limitations.length > 0 && (
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3">
                    Limitations:
                  </p>
                  {plan.limitations.map((limitation) => (
                    <div key={limitation} className="flex items-start mb-2">
                      <span className="text-gray-500 text-sm">• {limitation}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* FAQ Section */}
        <div className="max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-8">
            Frequently Asked Questions
          </h2>
          
          <div className="space-y-6">
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Can I cancel anytime?
              </h3>
              <p className="text-gray-600">
                Yes! You can cancel your subscription at any time. You&apos;ll continue to have access until the end of your billing period.
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                What happens to my data if I downgrade?
              </h3>
              <p className="text-gray-600">
                Your data is never deleted. If you downgrade to the free tier, you&apos;ll keep all your meals but won&apos;t be able to add more than {FREE_TIER_MEAL_LIMIT} total meals.
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Is my payment information secure?
              </h3>
              <p className="text-gray-600">
                Absolutely. We use Stripe for payment processing, which is PCI-DSS compliant. We never store your credit card information on our servers.
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Do you offer refunds?
              </h3>
              <p className="text-gray-600">
                We offer a 14-day money-back guarantee. If you&apos;re not satisfied with Premium, contact us within 14 days for a full refund.
              </p>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="mt-16 text-center">
          <p className="text-gray-600 mb-4">
            Still have questions?{' '}
            <a href="mailto:support@forkast.app" className="text-primary hover:underline">
              Contact our support team
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
