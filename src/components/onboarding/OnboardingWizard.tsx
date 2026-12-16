'use client';

import { useEffect, useState } from 'react';
import { normalizeDietaryPreferences } from '@/lib/data/dietary-options';
import type { UserPreferences } from '@/lib/data/dietary-options';
import { filterStarterMeals, pickRecommendedStarterIds } from '@/lib/data/starter-meals';
import DietaryPreferencesStep from './DietaryPreferencesStep';
import DislikedIngredientsStep from './DislikedIngredientsStep';
import MealTypeStep from './MealTypeStep';
import StarterMealsStep from './StarterMealsStep';
import OnboardingComplete from './OnboardingComplete';

interface OnboardingWizardProps {
  onComplete: () => void;
  onSkip: () => void;
}

const STEPS = ['Dietary', 'Ingredients', 'Meal Types', 'Starter Meals'] as const;

const EMPTY_PREFS: UserPreferences = {
  dietaryPreferences: [],
  dislikedIngredients: [],
  mealTypePreferences: { breakfast: [], lunch: [], dinner: [] },
};

export default function OnboardingWizard({ onComplete, onSkip }: OnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const [prefs, setPrefs] = useState<UserPreferences>(EMPTY_PREFS);
  const [selectedStarterIds, setSelectedStarterIds] = useState<string[]>([]);
  const [hasCustomizedStarters, setHasCustomizedStarters] = useState(false);
  const [starterMealsAddedCount, setStarterMealsAddedCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLastStep = step === STEPS.length - 1;

  // Start from what's already saved, so editing later doesn't wipe it.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/profile/preferences')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (cancelled || !data) return;
        const mtp = (data.mealTypePreferences ?? {}) as Partial<UserPreferences['mealTypePreferences']>;
        setPrefs({
          dietaryPreferences: normalizeDietaryPreferences(data.dietaryPreferences),
          dislikedIngredients: Array.isArray(data.dislikedIngredients) ? data.dislikedIngredients : [],
          mealTypePreferences: {
            breakfast: mtp.breakfast ?? [],
            lunch: mtp.lunch ?? [],
            dinner: mtp.dinner ?? [],
          },
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  /** Returns true if the preferences were saved. */
  const savePreferences = async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/profile/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dietaryPreferences: prefs.dietaryPreferences,
          dislikedIngredients: prefs.dislikedIngredients,
          mealTypePreferences: prefs.mealTypePreferences,
          onboardingCompleted: true,
        }),
      });
      if (!res.ok) throw new Error('Failed to save preferences');
      return true;
    } catch {
      setError('Could not save your preferences. Please try again.');
      return false;
    }
  };

  const handleNext = async () => {
    if (!isLastStep) {
      const nextStep = step + 1;
      if (nextStep === STEPS.length - 1 && !hasCustomizedStarters) {
        const matching = filterStarterMeals(
          prefs.dietaryPreferences,
          prefs.dislikedIngredients,
        );
        setSelectedStarterIds(pickRecommendedStarterIds(matching, 8));
      }
      setStep(nextStep);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (!(await savePreferences())) return;

      if (selectedStarterIds.length > 0) {
        const res = await fetch('/api/meals/starter-pack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ starterIds: selectedStarterIds }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setError(
            typeof data?.error === 'string'
              ? data.error
              : 'Could not add starter meals. Please try again.',
          );
          return;
        }
        setStarterMealsAddedCount(
          typeof data?.createdCount === 'number' ? data.createdCount : 0,
        );
      } else {
        setStarterMealsAddedCount(0);
      }

      setDone(true);
    } finally {
      setSaving(false);
    }
  };

  // Skipping still marks onboarding as done (with whatever was picked so
  // far) so the user isn't sent back here; preferences can be edited later.
  const handleSkip = async () => {
    setSaving(true);
    setError(null);
    try {
      if (await savePreferences()) onSkip();
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <OnboardingComplete
        onDone={onComplete}
        dietaryCount={prefs.dietaryPreferences.length}
        ingredientCount={prefs.dislikedIngredients.length}
        starterMealsAddedCount={starterMealsAddedCount}
      />
    );
  }

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex justify-between mb-2">
          {STEPS.map((label, i) => (
            <span
              key={label}
              className={`text-xs font-medium ${i <= step ? 'text-primary' : 'text-gray-400'}`}
            >
              {label}
            </span>
          ))}
        </div>
        <div className="w-full bg-gray-200 rounded-full h-1.5">
          <div
            className="bg-primary h-1.5 rounded-full transition-all duration-300"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
        <p className="text-xs text-gray-400 mt-1 text-right">
          Step {step + 1} of {STEPS.length}
        </p>
      </div>

      {/* Step content */}
      <div className="min-h-64">
        {step === 0 && (
          <DietaryPreferencesStep
            selected={prefs.dietaryPreferences}
            onChange={(ids) => setPrefs((p) => ({ ...p, dietaryPreferences: ids }))}
          />
        )}
        {step === 1 && (
          <DislikedIngredientsStep
            selected={prefs.dislikedIngredients}
            onChange={(items) => setPrefs((p) => ({ ...p, dislikedIngredients: items }))}
          />
        )}
        {step === 2 && (
          <MealTypeStep
            selected={prefs.mealTypePreferences}
            onChange={(mtp) => setPrefs((p) => ({ ...p, mealTypePreferences: mtp }))}
          />
        )}
        {step === 3 && (
          <StarterMealsStep
            dietaryPreferences={prefs.dietaryPreferences}
            dislikedIngredients={prefs.dislikedIngredients}
            selectedIds={selectedStarterIds}
            onChange={(ids) => {
              setHasCustomizedStarters(true);
              setSelectedStarterIds(ids);
            }}
          />
        )}
      </div>

      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

      {/* Navigation */}
      <div className="flex justify-between items-center mt-8 pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={handleSkip}
          disabled={saving}
          className="text-sm text-gray-400 hover:text-gray-600 transition-colors"
        >
          Skip for now
        </button>
        <div className="flex gap-3">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              disabled={saving}
              className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={handleNext}
            disabled={saving}
            className="px-6 py-2 text-sm bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-lg transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : isLastStep ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
