import { LOCAL_MEALS_KEY, LocalStorageAdapter } from '@/lib/data/adapters';

// Moves meals a user created while signed out (stored in localStorage by
// LocalStorageAdapter) into their new account. Each meal goes through
// POST /api/meals, so it gets the same validation and free-tier cap as a
// meal created normally.

function readLocalMealCount(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_MEALS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

/** True when there are signed-out meals in this browser to migrate. */
export function hasAnonymousData(): boolean {
  return readLocalMealCount() > 0;
}

/** How much data will be migrated (shown on the sign-up form). */
export function getAnonymousDataPreview(): { mealCount: number } {
  return { mealCount: readLocalMealCount() };
}

/**
 * Save every local meal to the signed-in account. Meals that saved are
 * removed from localStorage; any that failed stay there so nothing is lost.
 * Must be called after sign-up/sign-in, once the session cookie exists.
 */
export async function migrateAnonymousData(): Promise<{
  success: boolean;
  migratedMeals: number;
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { success: false, migratedMeals: 0, error: 'Not in browser environment' };
  }

  const adapter = new LocalStorageAdapter();
  let localMeals;
  try {
    localMeals = await adapter.getAll();
  } catch (error) {
    return {
      success: false,
      migratedMeals: 0,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }

  let migratedMeals = 0;
  let lastError: string | undefined;

  for (const meal of localMeals) {
    try {
      const response = await fetch('/api/meals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: meal.name,
          meal_type: meal.meal_type,
          description: meal.description,
          tags: meal.tags,
          ingredients: meal.ingredients,
          instructions: meal.instructions,
          sourceUrl: meal.sourceUrl || undefined,
          image_url: meal.image_url,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        lastError = payload?.error || `Failed to save "${meal.name}"`;
        continue;
      }

      await adapter.delete(meal.id);
      migratedMeals++;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Unknown error';
    }
  }

  return lastError
    ? { success: false, migratedMeals, error: lastError }
    : { success: true, migratedMeals };
}
