// Pure ranking logic for the get-meal-suggestions edge function. Kept free of
// Deno/esm.sh imports so it can be unit-tested with Vitest
// (src/lib/services/__tests__/suggestions.test.ts).

export interface SuggestionMeal {
  id: string;
  name: string;
  image_url: string;
  tags: string[];
  meal_type: string | null;
  last_prepared: string | null;
}

export interface SuggestionFilters {
  mealTypes?: string[]; // e.g. ["breakfast", "dinner"]
  dietaryTypes?: string[]; // e.g. ["vegetarian"]
}

export interface HistoryRow {
  meal_id: string;
  action_type: string;
}

export interface MealSuggestion {
  mealType: string;
  meal: {
    id: string;
    name: string;
    image_url: string;
    tags: string[];
    meal_type?: string;
    last_prepared?: string;
  };
  reason: string;
}

const ACTION_WEIGHTS: Record<string, number> = {
  cooked: 2,
  planned: 1,
  skipped: -1,
};

/** Keep meals matching the requested meal types and any dietary tag (case-insensitive). */
export function filterMeals(
  meals: SuggestionMeal[],
  filters: SuggestionFilters = {},
): SuggestionMeal[] {
  const mealTypes = (filters.mealTypes ?? []).map(t => t.toLowerCase());
  const dietaryTypes = (filters.dietaryTypes ?? []).map(t => t.toLowerCase());

  return meals.filter(meal => {
    if (mealTypes.length > 0 && !mealTypes.includes((meal.meal_type ?? '').toLowerCase())) {
      return false;
    }
    if (dietaryTypes.length === 0) return true;
    return meal.tags.some(tag => dietaryTypes.includes(tag.toLowerCase()));
  });
}

/** Sum of history weights per meal: cooked +2, planned +1, skipped -1. */
export function preferenceScores(history: HistoryRow[]): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const row of history) {
    scores[row.meal_id] = (scores[row.meal_id] ?? 0) + (ACTION_WEIGHTS[row.action_type] ?? 0);
  }
  return scores;
}

/**
 * Least-recently-prepared first (never-prepared meals first of all), then
 * higher preference score first.
 */
export function rankMeals(
  meals: SuggestionMeal[],
  scores: Record<string, number>,
): SuggestionMeal[] {
  const lastPrepared = (meal: SuggestionMeal) =>
    meal.last_prepared ? new Date(meal.last_prepared).getTime() : 0;

  return [...meals].sort((a, b) => {
    const byRecency = lastPrepared(a) - lastPrepared(b);
    if (byRecency !== 0) return byRecency;
    return (scores[b.id] ?? 0) - (scores[a.id] ?? 0);
  });
}

export function buildSuggestions(
  meals: SuggestionMeal[],
  filters: SuggestionFilters,
  history: HistoryRow[],
): MealSuggestion[] {
  const dietaryTypes = filters.dietaryTypes ?? [];
  const reason =
    dietaryTypes.length > 0
      ? `Matches your ${dietaryTypes.join(', ')} preferences`
      : 'Recommended based on variety';

  return rankMeals(filterMeals(meals, filters), preferenceScores(history)).map(meal => ({
    mealType: meal.meal_type || 'unknown',
    meal: {
      id: meal.id,
      name: meal.name,
      image_url: meal.image_url,
      tags: meal.tags,
      meal_type: meal.meal_type || undefined,
      last_prepared: meal.last_prepared || undefined,
    },
    reason,
  }));
}
