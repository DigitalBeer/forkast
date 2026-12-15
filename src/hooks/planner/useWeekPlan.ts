'use client';

import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { addDays, format, parseISO } from 'date-fns';
import { fromDbMealType, toDbMealType, type Meal } from '@/types/meal';
import { MealHistoryService } from '@/lib/data/meal-history.service';
import { PLANNER_SLOTS, type PlannerMeals } from '@/lib/meal-plan/plan-edits';

type ApiDayMeals = Partial<
  Record<'breakfast' | 'lunch' | 'dinner', { id: string; name: string; type: string; thumbnail?: string }>
>;

/** Loads the saved plan for `weekStart` into editable state and saves it back. */
export function useWeekPlan(weekStart: string) {
  const queryClient = useQueryClient();
  const [meals, setMeals] = useState<PlannerMeals>({});
  const [planLoaded, setPlanLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setMeals({});
    setPlanLoaded(false);

    fetch(`/api/meal-plans?weekStart=${weekStart}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (cancelled || !data?.meals) return;
        const loaded: PlannerMeals = {};
        for (const [date, dayMeals] of Object.entries(data.meals as Record<string, ApiDayMeals>)) {
          const mapped: PlannerMeals[string] = {};
          for (const dbType of ['breakfast', 'lunch', 'dinner'] as const) {
            const entry = dayMeals[dbType];
            if (!entry) continue;
            const appType = fromDbMealType(dbType);
            mapped[appType] = {
              id: entry.id,
              name: entry.name,
              meal_type: appType,
              image_url: entry.thumbnail,
              tags: [],
            };
          }
          loaded[date] = mapped;
        }
        setMeals(loaded);
      })
      .catch(err => console.error('Failed to load meal plan:', err))
      .finally(() => {
        if (!cancelled) setPlanLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [weekStart]);

  /** Save the week (overwriting any existing plan for it). Throws on failure. */
  const savePlan = useCallback(async () => {
    const payloadMeals: Record<string, Partial<Record<'breakfast' | 'lunch' | 'dinner', { id: string; name: string }>>> = {};
    for (const [date, dayMeals] of Object.entries(meals)) {
      payloadMeals[date] = {};
      for (const slot of PLANNER_SLOTS) {
        const meal = dayMeals[slot];
        if (meal) {
          payloadMeals[date][toDbMealType(slot)] = {
            id: meal.id,
            name: meal.name,
          };
        }
      }
    }

    const response = await fetch('/api/meal-plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startDate: weekStart,
        endDate: format(addDays(parseISO(weekStart), 6), 'yyyy-MM-dd'),
        meals: payloadMeals,
      }),
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(error?.error || 'Failed to save meal plan');
    }

    // Invalidate plan queries so /plan, Dashboard, and History show the saved week immediately.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['latest-meal-plan'] }),
      queryClient.invalidateQueries({ queryKey: ['upcoming-plans'] }),
      queryClient.invalidateQueries({ queryKey: ['meal-plan-history'] }),
    ]);

    // Fire-and-forget history for suggestion ranking.
    for (const [date, dayMeals] of Object.entries(meals)) {
      for (const [mealType, meal] of Object.entries(dayMeals) as Array<[string, Meal | undefined]>) {
        if (!meal) continue;
        MealHistoryService.recordMealAction(meal.id, 'planned', { date, mealType }).catch(err =>
          console.error('Failed to record meal history:', err),
        );
      }
    }
  }, [meals, weekStart, queryClient]);

  return { meals, setMeals, planLoaded, savePlan };
}
