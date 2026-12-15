import { NextRequest, NextResponse } from 'next/server';
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import {
  ISO_DATE_REGEX,
  saveWeekPlan,
  type PlannedMealInput,
} from '@/lib/meal-plan/save-plan';

// How far ahead to look for a week without a plan.
const MAX_WEEKS_AHEAD = 52;

/**
 * Copy a plan into the first week, starting from `fromWeekStart` (the
 * client's current Monday), that does not already have a plan. There is one
 * plan per week, so copying onto the source plan's own dates would just
 * overwrite it; and copying onto an occupied week would silently replace that
 * week's plan.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const sourcePlanId = Number.parseInt(params.id, 10);
    if (!Number.isFinite(sourcePlanId)) {
      return NextResponse.json({ error: 'Invalid meal plan id' }, { status: 400 });
    }

    const body = (await req.json().catch(() => ({}))) as { fromWeekStart?: unknown };
    if (
      typeof body.fromWeekStart !== 'string' ||
      !ISO_DATE_REGEX.test(body.fromWeekStart)
    ) {
      return NextResponse.json(
        { error: 'fromWeekStart is required (YYYY-MM-DD)' },
        { status: 400 },
      );
    }

    const { data: sourcePlan, error: sourcePlanError } = await supabase
      .from('meal_plans')
      .select('id, start_date, end_date')
      .eq('id', sourcePlanId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (sourcePlanError) {
      logError('POST /api/meal-plans/[id]/duplicate (source)', sourcePlanError);
      return NextResponse.json({ error: 'Failed to fetch meal plan' }, { status: 500 });
    }
    if (!sourcePlan) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const { data: sourcePlannedMeals, error: sourceMealsError } = await supabase
      .from('planned_meals')
      .select('meal_id, planned_for_date, meal_type')
      .eq('meal_plan_id', sourcePlanId);

    if (sourceMealsError) {
      logError('POST /api/meal-plans/[id]/duplicate (meals)', sourceMealsError);
      return NextResponse.json({ error: 'Failed to fetch planned meals' }, { status: 500 });
    }

    const { data: existingPlans, error: existingError } = await supabase
      .from('meal_plans')
      .select('start_date')
      .eq('user_id', user.id)
      .gte('start_date', body.fromWeekStart);

    if (existingError) {
      logError('POST /api/meal-plans/[id]/duplicate (existing)', existingError);
      return NextResponse.json({ error: 'Failed to duplicate meal plan' }, { status: 500 });
    }

    const occupiedWeeks = new Set((existingPlans ?? []).map(p => p.start_date as string));
    const firstWeek = parseISO(body.fromWeekStart);
    let targetStart: Date | null = null;
    for (let week = 0; week < MAX_WEEKS_AHEAD; week++) {
      const candidate = addDays(firstWeek, week * 7);
      if (!occupiedWeeks.has(format(candidate, 'yyyy-MM-dd'))) {
        targetStart = candidate;
        break;
      }
    }

    if (!targetStart) {
      return NextResponse.json(
        { error: 'No free week found in the next year' },
        { status: 409 },
      );
    }

    // Shift every planned meal by the same number of days.
    const sourceStart = parseISO(sourcePlan.start_date as string);
    const offsetDays = differenceInCalendarDays(targetStart, sourceStart);
    const shift = (date: string) => format(addDays(parseISO(date), offsetDays), 'yyyy-MM-dd');

    const plannedMeals: PlannedMealInput[] = (sourcePlannedMeals ?? []).map(pm => ({
      meal_id: String(pm.meal_id),
      planned_for_date: shift(pm.planned_for_date as string),
      meal_type: pm.meal_type as PlannedMealInput['meal_type'],
    }));

    const startDate = format(targetStart, 'yyyy-MM-dd');
    const { planId } = await saveWeekPlan(
      supabase,
      user.id,
      { startDate, endDate: shift(sourcePlan.end_date as string) },
      plannedMeals,
    );

    return NextResponse.json(
      { mealPlanId: String(planId), weekStart: startDate },
      { status: 201 },
    );
  } catch (error) {
    logError('POST /api/meal-plans/[id]/duplicate', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
