import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { parseIngredients } from '@/types/meal';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const planId = Number(id);

    if (!Number.isInteger(planId) || planId <= 0) {
      return NextResponse.json({ error: 'Invalid meal plan id' }, { status: 400 });
    }

    const { data: mealPlan, error: planError } = await supabase
      .from('meal_plans')
      .select('*')
      .eq('id', planId)
      .eq('user_id', user.id)
      .single();

    if (planError) {
      if (planError.code === 'PGRST116') {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }

      logError('Error fetching meal plan', planError);
      return NextResponse.json({ error: 'Failed to fetch meal plan' }, { status: 500 });
    }

    const { data: plannedMeals, error: mealsError } = await supabase
      .from('planned_meals')
      .select(
        `
        *,
        meals:meal_id (
          id,
          name,
          meal_type,
          image_url,
          ingredients
        )
      `
      )
      .eq('meal_plan_id', planId);

    if (mealsError) {
      logError('Error fetching planned meals', mealsError);
      return NextResponse.json({ error: 'Failed to fetch planned meals' }, { status: 500 });
    }

    const meals: Record<
      string,
      {
        breakfast?: { id: string; name: string; type: string; thumbnail?: string; ingredients?: unknown[] };
        lunch?: { id: string; name: string; type: string; thumbnail?: string; ingredients?: unknown[] };
        dinner?: { id: string; name: string; type: string; thumbnail?: string; ingredients?: unknown[] };
      }
    > = {};

    for (const pm of plannedMeals || []) {
      const meal = pm.meals as {
        id: string | number;
        name: string;
        meal_type: string;
        image_url?: string;
        ingredients?: unknown;
      } | null;
      if (!meal) continue;

      const date = pm.planned_for_date as string;
      if (!meals[date]) {
        meals[date] = {};
      }

      meals[date][pm.meal_type as 'breakfast' | 'lunch' | 'dinner'] = {
        id: String(meal.id),
        name: meal.name,
        type: meal.meal_type,
        thumbnail: meal.image_url,
        ingredients: parseIngredients(meal.ingredients),
      };
    }

    return NextResponse.json(
      {
        id: (mealPlan.id as number).toString(),
        startDate: mealPlan.start_date,
        endDate: mealPlan.end_date,
        weekStart: mealPlan.start_date,
        meals,
      },
      { status: 200 }
    );
  } catch (error) {
    logError('Error in GET /api/meal-plans/[id]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const planId = Number(id);

    if (!Number.isInteger(planId) || planId <= 0) {
      return NextResponse.json({ error: 'Invalid meal plan id' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('meal_plans')
      .delete()
      .eq('id', planId)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle();

    if (error) {
      logError('Error deleting meal plan', error);
      return NextResponse.json({ error: 'Failed to delete meal plan' }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    logError('Error in DELETE /api/meal-plans/[id]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
