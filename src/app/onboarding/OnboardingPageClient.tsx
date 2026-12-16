'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import OnboardingWizard from '@/components/onboarding/OnboardingWizard';

/**
 * First-time setup after confirming an email (or first login), and the
 * "edit taste preferences" screen linked from the profile (?next=/profile).
 */
export default function OnboardingPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const returnTo =
    next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
      ? next
      : null;

  const finish = async () => {
    if (!returnTo) {
      // First-time setup: make sure there's a starter plan. Never overwrites.
      try {
        await fetch('/api/meal-plans/seed', { method: 'POST' });
      } catch (e) {
        console.error('Failed to create starter plan:', e);
      }
    }
    router.push(returnTo ?? '/');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-start justify-center pt-12 px-4 pb-12">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-8">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Taste Preferences</h1>
          <p className="text-sm text-gray-500 mt-1">
            Your diet, ingredients to avoid, meal styles, and starter recipes.
          </p>
        </div>
        <OnboardingWizard onComplete={finish} onSkip={finish} />
      </div>
    </div>
  );
}
