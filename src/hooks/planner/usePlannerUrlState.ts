'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { DIETARY_TYPES, type DietaryType } from '@/types/meal';
import { parseWeekStart } from '@/lib/meal-plan/plan-edits';

export const ALL_MEAL_TYPES = 'All';
const DEFAULT_MEAL_COUNT = 7;
const SLOT_NAMES: Record<string, string> = {
  all: ALL_MEAL_TYPES,
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
};

function parseDietary(param: string | null): DietaryType[] {
  return (param ?? '')
    .split(',')
    .filter((t): t is DietaryType => DIETARY_TYPES.includes(t as DietaryType));
}

function parseMealTypes(param: string | null): string[] {
  const types = (param ?? '')
    .split(',')
    .map(t => SLOT_NAMES[t.trim().toLowerCase()])
    .filter((t): t is string => Boolean(t));
  return types.length > 0 ? types : [ALL_MEAL_TYPES];
}

/**
 * Planner week + suggestion filters, kept in sync with the URL
 * (?start=yyyy-MM-dd&dietary=a,b&meals=lunch,dinner).
 */
export function usePlannerUrlState() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [weekStart, setWeekStart] = useState(() => parseWeekStart(searchParams.get('start')));
  const [dietaryTypes, setDietaryTypes] = useState<DietaryType[]>(() =>
    parseDietary(searchParams.get('dietary')),
  );
  const [mealTypes, setMealTypes] = useState<string[]>(() =>
    parseMealTypes(searchParams.get('meals')),
  );
  const [mealCount, setMealCount] = useState(DEFAULT_MEAL_COUNT);
  // True while the dietary filter is the default taken from the profile
  // (shown as selected chips, with a note) rather than one the user picked.
  const [dietaryFromProfile, setDietaryFromProfile] = useState(false);
  const dietaryTouchedRef = useRef(Boolean(searchParams.get('dietary')));

  // Follow URL changes made elsewhere (links, back/forward).
  useEffect(() => {
    const start = searchParams.get('start');
    const dietary = searchParams.get('dietary');
    const meals = searchParams.get('meals');
    if (start) setWeekStart(parseWeekStart(start));
    if (dietary) setDietaryTypes(parseDietary(dietary));
    if (meals) setMealTypes(parseMealTypes(meals));
  }, [searchParams]);

  const updateURL = useCallback(
    (dietary: DietaryType[], meals: string[], start: string) => {
      const params = new URLSearchParams();
      params.set('start', start);
      if (dietary.length > 0) params.set('dietary', dietary.join(','));

      const mealsForUrl = meals
        .filter(m => m !== ALL_MEAL_TYPES)
        .map(m => m.toLowerCase());
      if (mealsForUrl.length > 0 && mealsForUrl.length < 3) {
        params.set('meals', mealsForUrl.join(','));
      }

      router.replace(`/planner?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  /** Use the profile's diets as the starting filter, unless one was chosen. */
  const applyProfileDietary = useCallback((types: DietaryType[]) => {
    if (dietaryTouchedRef.current || types.length === 0) return;
    setDietaryTypes(types);
    setDietaryFromProfile(true);
  }, []);

  const changeDietaryTypes = (types: DietaryType[]) => {
    dietaryTouchedRef.current = true;
    setDietaryFromProfile(false);
    setDietaryTypes(types);
    updateURL(types, mealTypes, weekStart);
  };

  const changeMealTypes = (types: string[]) => {
    setMealTypes(types);
    updateURL(dietaryTypes, types, weekStart);
  };

  const changeWeekStart = (next: string) => {
    if (!next) return;
    const start = parseWeekStart(next);
    setWeekStart(start);
    updateURL(dietaryTypes, mealTypes, start);
  };

  const clearFilters = () => {
    dietaryTouchedRef.current = true;
    setDietaryFromProfile(false);
    setDietaryTypes([]);
    setMealTypes([ALL_MEAL_TYPES]);
    setMealCount(DEFAULT_MEAL_COUNT);
    router.replace(`/planner?start=${weekStart}`, { scroll: false });
  };

  /** Drop the one-shot ?addMeal=1 flag set by the Meals page. */
  const clearAddMealParam = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('addMeal');
    router.replace(`/planner?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  return {
    weekStart,
    changeWeekStart,
    dietaryTypes,
    changeDietaryTypes,
    applyProfileDietary,
    dietaryFromProfile,
    mealTypes,
    changeMealTypes,
    mealCount,
    setMealCount,
    clearFilters,
    filtersActive:
      dietaryTypes.length > 0 ||
      !mealTypes.includes(ALL_MEAL_TYPES) ||
      mealCount !== DEFAULT_MEAL_COUNT,
    addMealRequested: Boolean(searchParams.get('addMeal')),
    clearAddMealParam,
  };
}
