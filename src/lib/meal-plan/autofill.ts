import type { Meal, PlannableMealType } from '@/types/meal';
import { PLANNER_SLOTS, type PlannerMeals } from './plan-edits';

export interface AutoFillWeekOptions {
  weekDays: string[];
  existingMeals: PlannerMeals;
  pool: Meal[];
  mealTypes: string[];
}

export interface AutoFillWeekResult {
  nextMeals: PlannerMeals;
  addedCount: number;
}

/**
 * Resolve which planner slots should be auto-filled from the active filter list.
 * Empty or `All` targets all three plannable slots (Breakfast, Lunch, Dinner).
 */
function resolveTargetSlots(mealTypes: string[]): PlannableMealType[] {
  if (
    mealTypes.length === 0 ||
    mealTypes.some(type => type.trim().toLowerCase() === 'all')
  ) {
    return [...PLANNER_SLOTS];
  }

  const selected = new Set(mealTypes.map(type => type.trim().toLowerCase()));
  return PLANNER_SLOTS.filter(slot => selected.has(slot.toLowerCase()));
}

/** Deduplicate meals by ID while preserving ranking order from `pool`. */
function deduplicatePool(pool: Meal[]): Meal[] {
  const seen = new Set<string>();
  const unique: Meal[] = [];
  for (const meal of pool) {
    if (!meal?.id || seen.has(meal.id)) continue;
    seen.add(meal.id);
    unique.push(meal);
  }
  return unique;
}

/**
 * Match meals whose `meal_type` matches `slot`. Falls back to untyped meals
 * when no meal explicitly matches that slot, preserving ranking order.
 */
function candidatesForSlot(pool: Meal[], slot: PlannableMealType): Meal[] {
  const slotLower = slot.toLowerCase();
  const explicitMatches = pool.filter(
    meal => meal.meal_type?.toLowerCase() === slotLower,
  );
  if (explicitMatches.length > 0) {
    return explicitMatches;
  }
  return pool.filter(meal => !meal.meal_type);
}

/**
 * Pick the best candidate meal for `(dayIndex, slot)`:
 * - Avoids repeating the same meal on adjacent days (for that slot) when >= 2 candidates exist
 * - Prefers meals not already placed elsewhere on the same day when possible
 * - Balances usage count while preserving ranking order from `pool`
 */
function pickCandidate(
  candidates: Meal[],
  weekDays: string[],
  dayIndex: number,
  slot: PlannableMealType,
  plan: PlannerMeals,
  useCounts: Map<string, number>,
): Meal | null {
  if (candidates.length === 0) return null;

  const date = weekDays[dayIndex];
  const prevMealId =
    dayIndex > 0 ? plan[weekDays[dayIndex - 1]]?.[slot]?.id : undefined;
  const nextMealId =
    dayIndex < weekDays.length - 1
      ? plan[weekDays[dayIndex + 1]]?.[slot]?.id
      : undefined;

  const sameDayIds = new Set(
    Object.values(plan[date] ?? {})
      .map(meal => meal?.id)
      .filter((id): id is string => Boolean(id)),
  );

  let eligible = candidates;
  if (candidates.length >= 2) {
    const nonAdjacent = candidates.filter(
      meal => meal.id !== prevMealId && meal.id !== nextMealId,
    );
    if (nonAdjacent.length > 0) {
      eligible = nonAdjacent;
    } else {
      const notPrev = candidates.filter(meal => meal.id !== prevMealId);
      if (notPrev.length > 0) {
        eligible = notPrev;
      }
    }

    const notSameDay = eligible.filter(meal => !sameDayIds.has(meal.id));
    if (notSameDay.length > 0) {
      eligible = notSameDay;
    }
  }

  let best = eligible[0];
  let bestCount = useCounts.get(best.id) ?? 0;

  for (let i = 1; i < eligible.length; i += 1) {
    const candidate = eligible[i];
    const count = useCounts.get(candidate.id) ?? 0;
    if (count < bestCount) {
      best = candidate;
      bestCount = count;
    }
  }

  return best;
}

/**
 * Pure auto-fill for empty planner slots across `weekDays`.
 * Never overwrites occupied slots, respects active `mealTypes`, matches
 * `meal_type` to slot (falling back to untyped meals), avoids adjacent-day
 * repeats when pool size >= 2, and preserves ranking order from `pool`.
 */
export function autoFillWeekSlots({
  weekDays,
  existingMeals,
  pool,
  mealTypes,
}: AutoFillWeekOptions): AutoFillWeekResult {
  const targetSlots = resolveTargetSlots(mealTypes);
  const uniquePool = deduplicatePool(pool);

  // Clone top-level and day maps so existingMeals is never mutated.
  const nextMeals: PlannerMeals = {};
  for (const [date, dayMeals] of Object.entries(existingMeals)) {
    nextMeals[date] = { ...dayMeals };
  }

  if (weekDays.length === 0 || targetSlots.length === 0 || uniquePool.length === 0) {
    return { nextMeals, addedCount: 0 };
  }

  // Seed usage counts with meals already on the week's board so least-used
  // ranked meals are favored before repeating occupied ones.
  const useCounts = new Map<string, number>();
  for (const date of weekDays) {
    const dayMeals = nextMeals[date];
    if (!dayMeals) continue;
    for (const slot of PLANNER_SLOTS) {
      const existing = dayMeals[slot];
      if (existing?.id) {
        useCounts.set(existing.id, (useCounts.get(existing.id) ?? 0) + 1);
      }
    }
  }

  const slotCandidatesMap = new Map<PlannableMealType, Meal[]>();
  for (const slot of targetSlots) {
    slotCandidatesMap.set(slot, candidatesForSlot(uniquePool, slot));
  }

  let addedCount = 0;

  for (let dayIndex = 0; dayIndex < weekDays.length; dayIndex += 1) {
    const date = weekDays[dayIndex];
    for (const slot of targetSlots) {
      if (nextMeals[date]?.[slot]) continue;

      const candidates = slotCandidatesMap.get(slot) ?? [];
      const chosen = pickCandidate(
        candidates,
        weekDays,
        dayIndex,
        slot,
        nextMeals,
        useCounts,
      );
      if (!chosen) continue;

      nextMeals[date] = { ...(nextMeals[date] ?? {}), [slot]: chosen };
      useCounts.set(chosen.id, (useCounts.get(chosen.id) ?? 0) + 1);
      addedCount += 1;
    }
  }

  return { nextMeals, addedCount };
}
