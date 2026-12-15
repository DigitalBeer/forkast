import { LocalStorageAdapter, getMealAdapter } from "./adapters";
import type { StorableMeal } from "./adapters";
import type { MealFormInputs } from "@/components/meals/MealForm";
import type { Meal } from "@/types/meal";
import { mealSchema } from "@/components/meals/MealForm";
import { MealHistoryService } from "./meal-history.service";
import { useAuthStore } from "@/store/auth";

// Client-side meal data access. Signed-in users' meals go through /api/meals
// (Supabase); signed-out users' meals live in localStorage. Signed-in delete
// and duplicate are server actions in src/app/actions/mealActions.ts.

export type { StorableMeal };

export interface ServiceResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please sign in again.";

const localAdapter = new LocalStorageAdapter();

function validationError(error: { errors: Array<{ message: string }> }) {
  return `Invalid meal data: ${error.errors.map(e => e.message).join(', ')}`;
}

/** Create (no `id`) or update a meal, for whichever kind of user this is. */
export async function upsertMeal(data: MealFormInputs, id?: string): Promise<ServiceResponse<StorableMeal>> {
  // Signed-out users save to this browser only.
  if (!useAuthStore.getState().user) {
    return upsertMealLocal(data, id);
  }

  const result = await upsertMealSupabase(data, id);
  // A signed-in user whose session expired must find out -- silently saving
  // to localStorage would hide the meal from their account.
  if (!result.success && result.error === 'Unauthorized') {
    return { success: false, error: SESSION_EXPIRED_MESSAGE };
  }
  return result;
}

async function upsertMealSupabase(
  data: MealFormInputs,
  id?: string,
): Promise<ServiceResponse<StorableMeal>> {
  const validation = mealSchema.safeParse(data);
  if (!validation.success) {
    return { success: false, error: validationError(validation.error) };
  }

  try {
    const response = await fetch('/api/meals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, id }),
    });

    if (response.status === 401) {
      return { success: false, error: 'Unauthorized' };
    }

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      return { success: false, error: payload?.error || 'Failed to save meal' };
    }

    return { success: true, data: (await response.json()) as StorableMeal };
  } catch (error) {
    console.error("Failed to save meal:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error occurred while saving meal",
    };
  }
}

export async function upsertMealLocal(
  data: MealFormInputs,
  id?: string
): Promise<ServiceResponse<StorableMeal>> {
  const validation = mealSchema.safeParse(data);
  if (!validation.success) {
    return { success: false, error: validationError(validation.error) };
  }

  try {
    const result = await localAdapter.upsert(data, id);
    if (!result) {
      return {
        success: false,
        error: "Failed to save meal to local storage - storage returned undefined"
      };
    }
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to upsert meal in local storage:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error occurred while saving meal to local storage"
    };
  }
}

// Views are not recorded in meal_history: nothing reads them, and they were
// written on every page load (several times per visit).
export async function getMeal(
  id: string,
  isAuthenticated: boolean,
): Promise<ServiceResponse<Meal | undefined>> {
  if (!id || typeof id !== 'string') {
    return { success: false, error: "Invalid meal ID provided." };
  }

  try {
    const result = await getMealAdapter(isAuthenticated).get(id);

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to get meal:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error occurred while retrieving meal"
    };
  }
}

export async function getAllMeals(isAuthenticated: boolean): Promise<ServiceResponse<Meal[]>> {
  try {
    if (isAuthenticated) {
      const response = await fetch('/api/meals');
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        return { success: false, error: payload?.error || 'Failed to load meals' };
      }
      return { success: true, data: (await response.json()) as Meal[] };
    }

    return { success: true, data: await localAdapter.getAll() };
  } catch (error) {
    console.error("Failed to get all meals:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error occurred while retrieving meals"
    };
  }
}

/** Delete a signed-out user's meal from localStorage. */
export async function deleteLocalMeal(id: string): Promise<ServiceResponse<void>> {
  try {
    await localAdapter.delete(id);
    return { success: true };
  } catch (error) {
    console.error("Failed to delete meal:", error);
    return { success: false, error: "Failed to delete the meal. Please try again." };
  }
}

/** Copy a signed-out user's meal within localStorage. */
export async function duplicateLocalMeal(meal: Meal): Promise<ServiceResponse<StorableMeal>> {
  return upsertMealLocal({
    name: `${meal.name} (Copy)`,
    meal_type: meal.meal_type,
    description: meal.description || '',
    sourceUrl: meal.sourceUrl || '',
    ingredients: meal.ingredients ?? [],
    instructions: meal.instructions || '',
    tags: meal.tags || [],
  });
}

/**
 * Record that a signed-in user cooked a meal: sets last_prepared, bumps
 * usage_count and adds a "cooked" history entry for suggestion ranking.
 */
export async function markMealCooked(
  mealId: string,
  details: Record<string, unknown> = {},
): Promise<ServiceResponse<void>> {
  try {
    const response = await fetch(`/api/meals/${mealId}/prepare`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      return { success: false, error: payload?.error || 'Failed to mark meal as cooked' };
    }
    MealHistoryService.recordMealAction(mealId, 'cooked', details).catch(err =>
      console.error('Failed to record cooked history:', err),
    );
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to mark meal as cooked',
    };
  }
}
