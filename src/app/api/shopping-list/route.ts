import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { aggregateFromMeals, IngredientFormatError } from '@/lib/shopping/aggregate';
import { logError } from '@/lib/logger';

export async function GET(req: NextRequest) {
  const requestId = (globalThis.crypto as Crypto | undefined)?.randomUUID?.() ?? `req-${Date.now()}`;
  const url = new URL(req.url);
  const mealPlanIdParam = url.searchParams.get('mealPlanId');

  try {
    // Validate query param
    if (!mealPlanIdParam) {
      return NextResponse.json(
        { error: 'mealPlanId is required' },
        { status: 400 }
      );
    }

    const mealPlanIdNum = Number(mealPlanIdParam);
    if (!Number.isInteger(mealPlanIdNum) || mealPlanIdNum <= 0) {
      return NextResponse.json(
        { error: 'mealPlanId must be a positive integer' },
        { status: 400 }
      );
    }

    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Ensure meal plan exists and belongs to user
    const { data: plan, error: planError } = await supabase
      .from('meal_plans')
      .select('id, user_id, start_date, end_date')
      .eq('id', mealPlanIdNum)
      .single();

    if (planError && planError.code === 'PGRST116') { // row not found
      return NextResponse.json({ error: 'Meal plan not found' }, { status: 404 });
    }
    if (planError) {
      logError(`[${requestId}] Error fetching meal plan`, planError);
      return NextResponse.json({ error: 'Failed to fetch meal plan', requestId }, { status: 500 });
    }

    if (!plan || plan.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Get planned meals for this plan
    const { data: planned, error: plannedError } = await supabase
      .from('planned_meals')
      .select('meal_id')
      .eq('meal_plan_id', mealPlanIdNum);

    if (plannedError) {
      logError(`[${requestId}] Error fetching planned meals`, plannedError);
      return NextResponse.json({ error: 'Failed to fetch planned meals', requestId }, { status: 500 });
    }

    if (!planned || planned.length === 0) {
      return NextResponse.json({
        planId: mealPlanIdNum,
        count: 0,
        items: [],
        emptyReason: 'no_meals',
      }, { status: 200 });
    }

    const mealIds = Array.from(new Set(planned.map((p) => p.meal_id)));

    // Fetch meals and their ingredients for aggregation
    const { data: meals, error: mealsError } = await supabase
      .from('meals')
      .select('id, name, ingredients, user_id')
      .in('id', mealIds)
      .eq('user_id', user.id);

    if (mealsError) {
      logError(`[${requestId}] Error fetching meals`, mealsError);
      return NextResponse.json({ error: 'Failed to fetch meals', requestId }, { status: 500 });
    }

    if (!meals || meals.length === 0) {
      return NextResponse.json({
        planId: mealPlanIdNum,
        count: 0,
        items: [],
        emptyReason: 'no_ingredients',
      }, { status: 200 });
    }

    try {
      // Preserve multiplicity: if a meal appears in multiple slots during the
      // week, its ingredients must be counted once per planned occurrence.
      const mealsById = new Map(meals.map((m) => [String(m.id), m]));
      const plannedMealEntries = planned
        .map((p) => mealsById.get(String(p.meal_id)))
        .filter((m): m is NonNullable<typeof m> => Boolean(m))
        .map((m) => ({ id: m.id, name: m.name, ingredients: m.ingredients }));

      const items = aggregateFromMeals(plannedMealEntries);

      if (items.length === 0) {
        return NextResponse.json({
          planId: mealPlanIdNum,
          count: 0,
          items: [],
          emptyReason: 'no_ingredients',
        }, { status: 200 });
      }

      return NextResponse.json({
        planId: mealPlanIdNum,
        count: items.length,
        items,
      }, { status: 200 });
    } catch (err) {
      if (err instanceof IngredientFormatError) {
        logError(`[${requestId}] IngredientFormatError`, err);
        return NextResponse.json({ error: 'Invalid ingredient data format', details: err.message }, { status: 422 });
      }
      logError(`[${requestId}] Unexpected aggregation error`, err);
      return NextResponse.json({ error: 'Failed to aggregate ingredients', requestId }, { status: 500 });
    }
  } catch (error) {
    logError(`[${requestId}] Unexpected error in /api/shopping-list`, error);
    return NextResponse.json({ error: 'Internal Server Error', requestId }, { status: 500 });
  }
}
