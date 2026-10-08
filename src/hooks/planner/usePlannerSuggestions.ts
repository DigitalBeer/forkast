'use client';

import { useEffect, useRef, useState } from 'react';
import { DIETARY_TYPES, type DietaryType, type Meal } from '@/types/meal';
import { getFilteredMealSuggestions } from '@/lib/services/suggestionService';
import { ALL_MEAL_TYPES } from './usePlannerUrlState';

interface Options {
  enabled: boolean;
  dietaryTypes: DietaryType[];
  mealTypes: string[];
  mealCount: number;
}

/**
 * The user's meals ranked for planning. Explicit dietary filters win; with
 * none set, the dietary preferences saved in the user's profile are used.
 */
export function usePlannerSuggestions({ enabled, dietaryTypes, mealTypes, mealCount }: Options) {
  const [suggestions, setSuggestions] = useState<Meal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [profileDietaryPrefs, setProfileDietaryPrefs] = useState<DietaryType[]>([]);
  const latestRequestRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    fetch('/api/profile/preferences')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const prefs = (data?.dietaryPreferences ?? []) as string[];
        setProfileDietaryPrefs(
          prefs.filter((p): p is DietaryType => DIETARY_TYPES.includes(p as DietaryType)),
        );
      })
      .catch(() => {});
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    // Responses can arrive out of order when filters change quickly; only
    // the newest request may update state.
    const requestId = ++latestRequestRef.current;
    const effectiveDietary = dietaryTypes.length > 0 ? dietaryTypes : profileDietaryPrefs;
    const slotFilter = mealTypes.filter(m => m !== ALL_MEAL_TYPES).map(m => m.toLowerCase());

    setError(null);
    getFilteredMealSuggestions({
      filters: {
        dietaryTypes: effectiveDietary.length > 0 ? effectiveDietary : undefined,
        mealTypes: slotFilter.length > 0 ? slotFilter : undefined,
      },
    })
      .then(data => {
        if (requestId !== latestRequestRef.current) return;
        const meals = data.flatMap(item =>
          item?.meal && typeof item.meal.id === 'string' && typeof item.meal.name === 'string'
            ? [{ ...item.meal, tags: item.meal.tags ?? [] }]
            : [],
        );
        setSuggestions(meals.slice(0, mealCount));
      })
      .catch((err: unknown) => {
        if (requestId !== latestRequestRef.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load suggestions');
      });
  }, [enabled, dietaryTypes, mealTypes, mealCount, profileDietaryPrefs]);

  return { suggestions, error };
}
