'use client';

import { FormEvent, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/store/auth';
import type { AuthState } from '@/store/auth';
import {
  hasAnonymousData,
  migrateAnonymousData,
  getAnonymousDataPreview,
} from '@/lib/migration/anonymousDataMigration';
import OnboardingWizard from '@/components/onboarding/OnboardingWizard';

const MIN_PASSWORD_LENGTH = 8;

export default function SignUpForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [dataPreview, setDataPreview] = useState({ mealCount: 0 });
  const setUser = useAuthStore((s: AuthState) => s.setUser);

  useEffect(() => {
    const checkData = hasAnonymousData();
    setHasData(checkData);
    if (checkData) {
      setDataPreview(getAnonymousDataPreview());
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({ email, password });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    // With email confirmation switched on there is no session yet, so nothing
    // can be saved for this user. Onboarding runs after the confirmation link
    // (src/app/auth/confirm) or on first login instead.
    if (!data.session) {
      setAwaitingConfirmation(true);
      setLoading(false);
      return;
    }

    setUser(data.user ?? null);

    if (hasData) {
      const migrationResult = await migrateAnonymousData();
      if (!migrationResult.success) {
        setNotice(
          `Account created, but ${migrationResult.error ? 'some meals' : 'your meals'} could not be copied over. They are still saved in this browser.`,
        );
      }
    }

    try {
      await fetch('/api/meal-plans/seed', { method: 'POST' });
    } catch (e) {
      console.error('Failed to create starter plan:', e);
    }

    setLoading(false);
    setShowWizard(true);
  };

  const finishOnboarding = () => {
    router.push('/');
    router.refresh();
  };

  if (awaitingConfirmation) {
    return (
      <div className="text-center space-y-3" role="status">
        <h1 className="text-2xl font-bold">Check your email</h1>
        <p className="text-gray-600">
          We&apos;ve sent a confirmation link to <strong>{email}</strong>. Open it in this
          browser to finish setting up your account.
        </p>
        <p className="text-sm text-gray-500">
          Already confirmed?{' '}
          <a href="/login" className="text-primary hover:underline">Log in</a>
        </p>
      </div>
    );
  }

  if (showWizard) {
    return (
      <div className="w-full">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Set up your taste profile</h1>
          <p className="text-sm text-gray-500 mt-1">
            Tell us your preferences so we can suggest meals you will love.
          </p>
        </div>
        {notice && <p className="text-amber-700 text-sm mb-4 text-center">{notice}</p>}
        <OnboardingWizard onComplete={finishOnboarding} onSkip={finishOnboarding} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold">Create an Account</h1>
        <p className="text-gray-600 mt-2">Sign up to start planning your meals</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 w-full">
        {hasData && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-md">
            <p className="text-sm text-amber-900 font-medium">Your saved meals</p>
            <p className="text-xs text-amber-800 mt-1">
              Your {dataPreview.mealCount} meal(s) saved in this browser will be copied to your
              new account.
            </p>
          </div>
        )}

        <div>
          <label htmlFor="signup-email" className="block text-sm font-medium">Email</label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="signup-password" className="block text-sm font-medium">Password</label>
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            aria-describedby="signup-password-hint"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
          <p id="signup-password-hint" className="text-xs text-gray-500 mt-1">
            At least {MIN_PASSWORD_LENGTH} characters.
          </p>
        </div>
        <div>
          <label htmlFor="signup-confirm-password" className="block text-sm font-medium">
            Confirm password
          </label>
          <input
            id="signup-confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        {error && <p className="text-red-600 text-sm" role="alert">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {loading ? 'Creating...' : 'Sign Up'}
        </button>
      </form>

      <p className="text-center text-sm">
        Already have an account?{' '}
        <a href="/login" className="text-primary hover:underline">Log in</a>
      </p>
    </div>
  );
}
