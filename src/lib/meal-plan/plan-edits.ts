import { addDays, format, isValid, parseISO, startOfWeek } from 'date-fns';
import type { Meal, MealType, PlannableMealType } from '@/types/meal';

// Pure helpers for the planner's in-memory week (no React, no fetching).

/** The planner's working copy of a week: date -> slot -> meal. */
export type PlannerMeals = { [date: string]: Partial<Record<MealType, Meal>> };

export const PLANNER_SLOTS: PlannableMealType[] = ['Breakfast', 'Lunch', 'Dinner'];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Monday of the current week, in local time, as 'yyyy-MM-dd'. */
export function currentWeekStart(): string {
  return format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
}

/** A valid 'yyyy-MM-dd' value, or the current week when missing/invalid. */
export function parseWeekStart(value: string | null | undefined): string {
  if (value && ISO_DATE.test(value) && isValid(parseISO(value))) return value;
  return currentWeekStart();
}

/** The seven 'yyyy-MM-dd' dates starting at weekStart (parsed as local time). */
export function weekDates(weekStart: string): string[] {
  const start = parseISO(weekStart);
  return Array.from({ length: 7 }, (_, i) => format(addDays(start, i), 'yyyy-MM-dd'));
}

export function placeMeal(
  plan: PlannerMeals,
  date: string,
  slot: MealType,
  meal: Meal,
): PlannerMeals {
  return { ...plan, [date]: { ...plan[date], [slot]: meal } };
}

export function removeMeal(plan: PlannerMeals, date: string, slot: MealType): PlannerMeals {
  if (!plan[date]) return plan;
  const updated = { ...plan };
  const dayMeals = { ...updated[date] };
  delete dayMeals[slot];
  if (Object.keys(dayMeals).length === 0) {
    delete updated[date];
  } else {
    updated[date] = dayMeals;
  }
  return updated;
}

/** Swap two filled slots. Returns the plan unchanged if either is empty. */
export function swapMeals(
  plan: PlannerMeals,
  source: { date: string; slot: MealType },
  target: { date: string; slot: MealType },
): PlannerMeals {
  const sourceMeal = plan[source.date]?.[source.slot];
  const targetMeal = plan[target.date]?.[target.slot];
  if (!sourceMeal || !targetMeal) return plan;
  const withTarget = placeMeal(plan, source.date, source.slot, targetMeal);
  return placeMeal(withTarget, target.date, target.slot, sourceMeal);
}

/**
 * Put `meal` into the target slot and empty the source slot (a move that
 * overwrites). Returns the plan unchanged if either slot is empty.
 */
export function replaceMeal(
  plan: PlannerMeals,
  source: { date: string; slot: MealType },
  target: { date: string; slot: MealType },
  meal: Meal,
): PlannerMeals {
  if (!plan[source.date]?.[source.slot] || !plan[target.date]?.[target.slot]) return plan;
  const updated = placeMeal(plan, target.date, target.slot, meal);
  if (source.date === target.date && source.slot === target.slot) return updated;
  return removeMeal(updated, source.date, source.slot);
}

/** First empty slot in the week, day by day, optionally limited to some slots. */
export function firstEmptySlot(
  plan: PlannerMeals,
  dates: string[],
  slots: MealType[] = PLANNER_SLOTS,
): { date: string; slot: MealType } | null {
  for (const date of dates) {
    for (const slot of slots) {
      if (!plan[date]?.[slot]) return { date, slot };
    }
  }
  return null;
}
