'use client';

import { useEffect, useRef, useState } from 'react';
import type { DietaryType, Meal } from '@/types/meal';
import { getFilteredMealSuggestions } from '@/lib/services/suggestionService';
import { ALL_MEAL_TYPES } from './usePlannerUrlState';

interface Options {
  enabled: boolean;
  dietaryTypes: DietaryType[];
  mealTypes: string[];
  mealCount: number;
}

/**
 * The user's meals ranked for planning. The edge function also applies the
 * profile's disliked ingredients and favourite styles; the dietary filter is
 * whatever the filter bar shows (pre-filled from the profile).
 */
export function usePlannerSuggestions({ enabled, dietaryTypes, mealTypes, mealCount }: Options) {
  const [suggestions, setSuggestions] = useState<Meal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const latestRequestRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    // Responses can arrive out of order when filters change quickly; only
    // the newest request may update state.
    const requestId = ++latestRequestRef.current;
    const slotFilter = mealTypes.filter(m => m !== ALL_MEAL_TYPES).map(m => m.toLowerCase());

    setError(null);
    getFilteredMealSuggestions({
      filters: {
        dietaryTypes: dietaryTypes.length > 0 ? dietaryTypes : undefined,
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
  }, [enabled, dietaryTypes, mealTypes, mealCount]);

  return { suggestions, error };
}
