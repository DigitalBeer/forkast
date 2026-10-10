import { Suspense } from 'react';
import { Metadata } from 'next';
import OnboardingPageClient from './OnboardingPageClient';

export const metadata: Metadata = {
  title: 'Taste Preferences | Forkast',
};

export default function OnboardingPage() {
  return (
    <Suspense>
      <OnboardingPageClient />
    </Suspense>
  );
}
