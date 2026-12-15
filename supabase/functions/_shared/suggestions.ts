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
  /** Ingredient names, used to leave out disliked ingredients. */
  ingredient_names?: string[];
}

export interface SuggestionFilters {
  mealTypes?: string[]; // e.g. ["breakfast", "dinner"]
  dietaryTypes?: string[]; // e.g. ["vegetarian"]
  /** Leave out meals with any of these ingredients (from the user's profile). */
  excludeIngredients?: string[];
  /** Favourite meal styles from onboarding, e.g. ["italian", "soup"]. */
  preferredStyles?: string[];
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileWordPatterns(words: string[]): RegExp[] {
  const patterns: RegExp[] = [];
  for (const word of words) {
    const w = word.trim().toLowerCase().replace(/[-_]+/g, ' ');
    if (!w) continue;
    patterns.push(new RegExp(`\\b${escapeRegExp(w)}(?:e?s)?\\b`, 'i'));
  }
  return patterns;
}

/** True if any of the meal's ingredients is one the user dislikes. */
export function containsDisliked(meal: SuggestionMeal, disliked: string[]): boolean {
  const patterns = compileWordPatterns(disliked);
  if (patterns.length === 0) return false;
  const ingredients = meal.ingredient_names ?? [];
  return patterns.some(pattern => ingredients.some(name => pattern.test(name)));
}

/** How many of the user's favourite styles the meal's name or tags mention. */
export function styleScore(meal: SuggestionMeal, styles: string[]): number {
  const patterns = compileWordPatterns(styles);
  if (patterns.length === 0) return 0;
  const haystack = `${meal.name} ${meal.tags.join(' ')}`;
  return patterns.filter(pattern => pattern.test(haystack)).length;
}

/** Keep meals matching the requested meal types and any dietary tag (case-insensitive). */
export function filterMeals(
  meals: SuggestionMeal[],
  filters: SuggestionFilters = {},
): SuggestionMeal[] {
  const mealTypes = (filters.mealTypes ?? []).map(t => t.toLowerCase());
  const dietaryTypes = (filters.dietaryTypes ?? []).map(t => t.toLowerCase());
  const dislikedPatterns = compileWordPatterns(filters.excludeIngredients ?? []);

  return meals.filter(meal => {
    if (mealTypes.length > 0 && !mealTypes.includes((meal.meal_type ?? '').toLowerCase())) {
      return false;
    }
    if (dislikedPatterns.length > 0) {
      const ingredients = meal.ingredient_names ?? [];
      if (dislikedPatterns.some(pattern => ingredients.some(name => pattern.test(name)))) {
        return false;
      }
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
 * higher preference score (history + favourite styles) first.
 */
export function rankMeals(
  meals: SuggestionMeal[],
  scores: Record<string, number>,
  preferredStyles: string[] = [],
): SuggestionMeal[] {
  const stylePatterns = compileWordPatterns(preferredStyles);

  // Precompute sort keys once per meal (avoids recompiling RegExps inside sort).
  const decorated = meals.map(meal => {
    const rawTime = meal.last_prepared ? new Date(meal.last_prepared).getTime() : 0;
    const lastPrepared = Number.isFinite(rawTime) ? rawTime : 0;
    const haystack = stylePatterns.length > 0 ? `${meal.name} ${meal.tags.join(' ')}` : '';
    const styleBonus = stylePatterns.filter(pattern => pattern.test(haystack)).length;
    const preference = (scores[meal.id] ?? 0) + styleBonus;
    return { meal, lastPrepared, preference };
  });

  decorated.sort((a, b) => {
    const byRecency = a.lastPrepared - b.lastPrepared;
    if (byRecency !== 0) return byRecency;
    return b.preference - a.preference;
  });

  return decorated.map(entry => entry.meal);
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

  return rankMeals(
    filterMeals(meals, filters),
    preferenceScores(history),
    filters.preferredStyles ?? [],
  ).map(meal => ({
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
