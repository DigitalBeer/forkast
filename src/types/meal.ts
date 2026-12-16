export interface Ingredient {
  name: string;
  /** Omitted for things like "salt" or "a bunch of herbs". */
  quantity?: number;
  unit: string;
}

export interface Meal {
  id: string;
  name: string;
  meal_type?: MealType;
  description?: string;
  image_url?: string;
  sourceUrl?: string;
  tags: string[];
  ingredients?: Ingredient[];
  instructions?: string;
  prep_time_minutes?: number;
  cook_time_minutes?: number;
  servings?: number;
  created_at?: string;
  last_prepared?: string; // ISO date string
  usage_count?: number;
}

/**
 * The single place that turns a stored `ingredients` value into
 * `Ingredient[]`. `meals.ingredients` is jsonb, but older rows hold a
 * JSON-encoded string, and some very old data is plain comma-separated text,
 * so accept all three. Items without a name are dropped; a missing or invalid
 * quantity is left out and a missing unit becomes ''.
 */
export function parseIngredients(value: unknown): Ingredient[] {
  if (value === null || value === undefined) return [];

  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return [];
    try {
      return parseIngredients(JSON.parse(text));
    } catch {
      return text
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)
        .map(name => ({ name, unit: '' }));
    }
  }

  if (!Array.isArray(value)) return [];

  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) return [];
    const rawQty = obj.quantity ?? obj.amount;
    const qty =
      typeof rawQty === 'number'
        ? rawQty
        : typeof rawQty === 'string'
          ? Number.parseFloat(rawQty)
          : NaN;
    const unit = typeof obj.unit === 'string' ? obj.unit : '';
    return [Number.isFinite(qty) && qty > 0 ? { name, quantity: qty, unit } : { name, unit }];
  });
}

// Meal shape returned by the meal-plans API (uses `type`/`thumbnail` instead of `meal_type`/`image_url`)
export interface MealPlanMeal {
  id: string;
  name: string;
  type: string;
  thumbnail?: string;
  image_url?: string;
}

export interface MealPlanData {
  id: string;
  startDate: string;
  endDate: string;
  meals: {
    [date: string]: {
      breakfast?: MealPlanMeal;
      lunch?: MealPlanMeal;
      dinner?: MealPlanMeal;
    };
  };
}

// Filter types for meal suggestions
export interface MealSuggestionFilters {
  mealTypes?: string[];  // e.g., ["breakfast", "lunch", "dinner"]
  dietaryTypes?: string[]; // e.g., ["vegetarian", "gluten-free"]
}

export interface MealSuggestionRequest {
  filters?: MealSuggestionFilters;
}

// Shape returned by the get-meal-suggestions edge function
// (supabase/functions/_shared/suggestions.ts).
export interface MealSuggestionResponse {
  mealType: string;   // the meal's own type, e.g. "Dinner"
  meal: Meal;         // The suggested meal object
  reason?: string;    // Optional explanation for the suggestion
}

// Common meal types and dietary restrictions
export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const;
export { DIETARY_TYPES } from '@/lib/data/dietary-options';
export type { DietaryType } from '@/lib/data/dietary-options';

export type MealType = typeof MEAL_TYPES[number];

// Meal types that can occupy a meal-plan slot. `planned_meals.meal_type` has
// a DB CHECK constraint of only 'breakfast' | 'lunch' | 'dinner' (no snack) —
// see REMEDIATION-PLAN.md C4. These are the single conversion point between
// the app's capitalized MealType and the DB's lowercase stored value.
export type PlannableMealType = Exclude<MealType, 'Snack'>;

export function toDbMealType(type: PlannableMealType): 'breakfast' | 'lunch' | 'dinner' {
  return type.toLowerCase() as 'breakfast' | 'lunch' | 'dinner';
}

export function fromDbMealType(type: string): PlannableMealType {
  switch (type.toLowerCase()) {
    case 'breakfast':
      return 'Breakfast';
    case 'lunch':
      return 'Lunch';
    default:
      return 'Dinner';
  }
}
