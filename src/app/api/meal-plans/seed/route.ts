import { NextResponse } from 'next/server';
import { format, addDays, parseISO, startOfWeek } from 'date-fns';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { toDbMealType } from '@/types/meal';
import { saveWeekPlan, type PlannedMealInput } from '@/lib/meal-plan/save-plan';

/**
 * Create a starter plan for the current week from the user's own meals.
 * Called once after sign-up. Never overwrites a plan that already exists
 * for the week.
 */
export async function POST() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    // parseISO keeps 'yyyy-MM-dd' in local time (new Date(...) would be UTC).
    const weekStartDate = parseISO(weekStart);
    const weekEnd = format(addDays(weekStartDate, 6), 'yyyy-MM-dd');

    const { data: existingPlan, error: existingError } = await supabase
      .from('meal_plans')
      .select('id')
      .eq('user_id', user.id)
      .eq('start_date', weekStart)
      .limit(1)
      .maybeSingle();

    if (existingError) {
      logError('POST /api/meal-plans/seed (existing)', existingError);
      return NextResponse.json({ error: 'Failed to create plan' }, { status: 500 });
    }
    if (existingPlan) {
      return NextResponse.json(
        { success: true, planId: existingPlan.id, existing: true },
        { status: 200 },
      );
    }

    const { data: meals, error: mealsError } = await supabase
      .from('meals')
      .select('id, name, meal_type, image_url')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (mealsError) {
      logError('POST /api/meal-plans/seed (meals)', mealsError);
      return NextResponse.json(
        { error: 'Failed to fetch meals' },
        { status: 500 },
      );
    }

    // Group by meal type
    const byType: Record<string, typeof meals> = {};
    for (const meal of meals || []) {
      const type = (meal.meal_type || 'Dinner').toLowerCase();
      if (!byType[type]) byType[type] = [];
      byType[type].push(meal);
    }

    // One meal per slot per day for 7 days, cycling through each type's pool.
    const mealTypes = (['Breakfast', 'Lunch', 'Dinner'] as const).map(toDbMealType);
    const plannedMeals: PlannedMealInput[] = [];
    for (let i = 0; i < 7; i++) {
      const date = format(addDays(weekStartDate, i), 'yyyy-MM-dd');
      for (const type of mealTypes) {
        const pool = byType[type] || [];
        if (pool.length > 0) {
          plannedMeals.push({
            meal_id: String(pool[i % pool.length].id),
            planned_for_date: date,
            meal_type: type,
          });
        }
      }
    }

    if (plannedMeals.length === 0) {
      return NextResponse.json(
        { success: true, skipped: true, reason: 'no_meals' },
        { status: 200 },
      );
    }

    const { planId } = await saveWeekPlan(
      supabase,
      user.id,
      { startDate: weekStart, endDate: weekEnd },
      plannedMeals,
    );

    return NextResponse.json({ success: true, planId }, { status: 201 });
  } catch (error) {
    logError('POST /api/meal-plans/seed', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
