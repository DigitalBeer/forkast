import { NextRequest, NextResponse } from 'next/server';
import { format } from 'date-fns';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { saveWeekPlan, type PlannedMealInput } from '@/lib/meal-plan/save-plan';
import { isValidIsoDate } from '@/lib/validation/api';

interface SaveMealPlanRequest {
  startDate: string; // ISO date string
  endDate: string; // ISO date string
  recordHistory?: boolean;
  meals: {
    [date: string]: {
      breakfast?: { id: string; name: string };
      lunch?: { id: string; name: string };
      dinner?: { id: string; name: string };
    };
  };
}

export async function POST(req: NextRequest) {
  try {
    const raw = (await req.json().catch(() => null)) as Partial<SaveMealPlanRequest> | null;
    if (!raw || typeof raw !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }
    const body = raw;
    const { startDate, endDate, meals } = body;

    if (
      typeof startDate !== 'string' ||
      typeof endDate !== 'string' ||
      !isValidIsoDate(startDate) ||
      !isValidIsoDate(endDate) ||
      startDate > endDate
    ) {
      return NextResponse.json(
        { error: 'startDate and endDate are required (YYYY-MM-DD)' },
        { status: 400 },
      );
    }
    if (meals !== undefined && (typeof meals !== 'object' || meals === null || Array.isArray(meals))) {
      return NextResponse.json({ error: 'Invalid meals' }, { status: 400 });
    }

    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const plannedMeals: PlannedMealInput[] = [];
    for (const [date, dayMeals] of Object.entries(meals ?? {})) {
      if (!isValidIsoDate(date) || !dayMeals) continue;
      for (const mealType of ['breakfast', 'lunch', 'dinner'] as const) {
        const mealId = dayMeals[mealType]?.id;
        if (mealId) {
          plannedMeals.push({
            meal_id: String(mealId),
            planned_for_date: date,
            meal_type: mealType,
          });
        }
      }
    }

    // Validate meal ownership before saving (the planned_meals RLS policy
    // enforces this too -- this gives a clear 403 instead of a DB error).
    const uniqueMealIds = [...new Set(plannedMeals.map(m => m.meal_id))];

    if (uniqueMealIds.length > 0) {
      const { data: ownedMeals, error: ownershipError } = await supabase
        .from('meals')
        .select('id')
        .eq('user_id', user.id)
        .in('id', uniqueMealIds);

      if (ownershipError) {
        logError('POST /api/meal-plans (ownership)', ownershipError);
        return NextResponse.json(
          { error: 'Failed to validate meal ownership' },
          { status: 500 },
        );
      }

      const ownedIds = new Set((ownedMeals || []).map(m => String(m.id)));
      const invalidIds = uniqueMealIds.filter(id => !ownedIds.has(id));

      if (invalidIds.length > 0) {
        return NextResponse.json(
          {
            error: 'Some meals do not belong to you',
            invalidMealIds: invalidIds,
          },
          { status: 403 },
        );
      }
    }

    // One plan per week: saving a week that already has a plan overwrites it.
    const { planId, created } =
      body.recordHistory === true
        ? await saveWeekPlan(
            supabase,
            user.id,
            { startDate, endDate },
            plannedMeals,
            { recordHistory: true },
          )
        : await saveWeekPlan(
            supabase,
            user.id,
            { startDate, endDate },
            plannedMeals,
          );

    return NextResponse.json(
      {
        message: created
          ? 'Meal plan saved successfully'
          : 'Meal plan updated successfully',
        mealPlanId: planId,
      },
      { status: created ? 201 : 200 },
    );
  } catch (error) {
    logError('POST /api/meal-plans', error);
    return NextResponse.json(
      { error: 'Failed to save meal plan' },
      { status: 500 },
    );
  }
}

// GET endpoint to fetch latest meal plan (or plan for a specific week)
export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get the most recent meal plan (or plan for a specific week)
    const weekStart = req.nextUrl.searchParams.get('weekStart');

    if (weekStart !== null && !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
      return NextResponse.json(
        { error: 'Invalid weekStart format (expected YYYY-MM-DD)' },
        { status: 400 },
      );
    }

    let mealPlan: { id: string | number; start_date: string; end_date: string } | null = null;
    let planError: { code?: string; message?: string } | null = null;

    if (weekStart) {
      const result = await supabase
        .from('meal_plans')
        .select('*')
        .eq('user_id', user.id)
        .eq('start_date', weekStart)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      mealPlan = result.data;
      planError = result.error;
    } else {
      const today = format(new Date(), 'yyyy-MM-dd');

      // 1. Current calendar week covering today
      const currentResult = await supabase
        .from('meal_plans')
        .select('*')
        .eq('user_id', user.id)
        .lte('start_date', today)
        .gte('end_date', today)
        .order('start_date', { ascending: false })
        .limit(1)
        .maybeSingle();
      mealPlan = currentResult.data;
      planError = currentResult.error;

      // 2. Nearest upcoming plan
      if (!mealPlan && !planError) {
        const upcomingResult = await supabase
          .from('meal_plans')
          .select('*')
          .eq('user_id', user.id)
          .gt('start_date', today)
          .order('start_date', { ascending: true })
          .limit(1)
          .maybeSingle();
        mealPlan = upcomingResult.data;
        planError = upcomingResult.error;
      }

      // 3. Most recent past plan
      if (!mealPlan && !planError) {
        const pastResult = await supabase
          .from('meal_plans')
          .select('*')
          .eq('user_id', user.id)
          .lt('start_date', today)
          .order('start_date', { ascending: false })
          .limit(1)
          .maybeSingle();
        mealPlan = pastResult.data;
        planError = pastResult.error;
      }
    }

    if (planError) {
      if (planError.code === 'PGRST116') {
        return NextResponse.json(null, { status: 200 });
      }
      logError('GET /api/meal-plans', planError);
      return NextResponse.json(
        { error: 'Failed to fetch meal plan' },
        { status: 500 },
      );
    }

    if (!mealPlan) {
      return NextResponse.json(null, { status: 200 });
    }

    // Get planned meals for this plan
    const { data: plannedMeals, error: mealsError } = await supabase
      .from('planned_meals')
      .select(
        `
        *,
        meals:meal_id (
          id,
          name,
          meal_type,
          image_url
        )
      `,
      )
      .eq('meal_plan_id', mealPlan.id);

    if (mealsError) {
      logError('GET /api/meal-plans (planned meals)', mealsError);
      return NextResponse.json(
        { error: 'Failed to fetch planned meals' },
        { status: 500 },
      );
    }

    // Transform to frontend format
    const meals: Record<
      string,
      {
        breakfast?: {
          id: string;
          name: string;
          type: string;
          thumbnail?: string;
        };
        lunch?: { id: string; name: string; type: string; thumbnail?: string };
        dinner?: { id: string; name: string; type: string; thumbnail?: string };
      }
    > = {};

    for (const pm of plannedMeals || []) {
      const meal = pm.meals as {
        id: string | number;
        name: string;
        meal_type: string;
        image_url?: string;
      } | null;
      if (!meal) continue;

      const date = pm.planned_for_date;
      if (!meals[date]) {
        meals[date] = {};
      }

      meals[date][pm.meal_type as 'breakfast' | 'lunch' | 'dinner'] = {
        id: String(meal.id),
        name: meal.name,
        type: meal.meal_type,
        thumbnail: meal.image_url,
      };
    }

    return NextResponse.json(
      {
        id: String(mealPlan.id),
        startDate: mealPlan.start_date,
        endDate: mealPlan.end_date,
        weekStart: mealPlan.start_date,
        meals,
      },
      { status: 200 },
    );
  } catch (error) {
    logError('GET /api/meal-plans', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
