import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  createRateLimiter,
  getClientIp,
  rateLimitResponse,
} from '@/lib/rate-limit';
import {
  DEFAULT_STAPLES,
  isStapleIngredient,
  type Staple,
} from '@/lib/data/default-staples';
import { aggregateFromMeals } from '@/lib/shopping/aggregate';
import { parseIngredients } from '@/types/meal';

const sharedReadLimiter = createRateLimiter({ limit: 60, windowMs: 60_000 });

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === '42703' || code === 'PGRST204';
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === '42P01' || code === 'PGRST205';
}

export interface SharedShoppingListItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  isCustom?: boolean;
}

export async function GET(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  try {
    const rate = sharedReadLimiter.check(getClientIp(request));
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSec);
    }

    const { token } = params;

    // share_token is a uuid; anything else can never match, so skip the DB.
    if (!token || !UUID_REGEX.test(token)) {
      return NextResponse.json({ error: 'Share not found' }, { status: 404 });
    }

    // Service role: anonymous visitors have no RLS access to plans/meals.
    // Every query below is therefore scoped by hand.
    const supabase = getSupabaseAdmin();

    const baseSelect = `
        id,
        meal_plan_id,
        include_details,
        expires_at,
        created_at,
        created_by,
        meal_plans!inner(
          id,
          user_id,
          start_date,
          end_date,
          created_at
        )
      `;

    let { data: share, error: shareError } = await supabase
      .from('meal_plan_shares')
      .select(
        `
        id,
        meal_plan_id,
        include_details,
        include_shopping_list,
        expires_at,
        created_at,
        created_by,
        meal_plans!inner(
          id,
          user_id,
          start_date,
          end_date,
          created_at
        )
      `,
      )
      .eq('share_token', token)
      .single();

    if (shareError && isMissingColumnError(shareError)) {
      const fallback = await supabase
        .from('meal_plan_shares')
        .select(baseSelect)
        .eq('share_token', token)
        .single();
      share = fallback.data as typeof share;
      shareError = fallback.error;
    }

    if (shareError || !share) {
      return NextResponse.json({ error: 'Share not found' }, { status: 404 });
    }

    if (share.expires_at && new Date(share.expires_at) < new Date()) {
      return NextResponse.json({ error: 'Share has expired' }, { status: 410 });
    }

    // Defense-in-depth: ensure the shared plan belongs to the user who created
    // the share (even if RLS was bypassed or a legacy share row drifted).
    const mealPlanData = Array.isArray(share.meal_plans)
      ? share.meal_plans[0]
      : share.meal_plans;
    if (!mealPlanData || mealPlanData.user_id !== share.created_by) {
      return NextResponse.json({ error: 'Share not found' }, { status: 404 });
    }

    const includeShoppingList = Boolean(
      (share as { include_shopping_list?: boolean }).include_shopping_list,
    );
    const needIngredients = share.include_details || includeShoppingList;

    // Only meals owned by the person who created the share are returned,
    // even if the plan somehow references someone else's meal.
    const { data: plannedMeals, error: mealsError } = await supabase
      .from('planned_meals')
      .select(
        `
        id,
        planned_for_date,
        meal_type,
        meals!inner(
          id,
          user_id,
          name,
          description,
          ${needIngredients ? 'ingredients,' : ''}
          ${share.include_details ? 'instructions,' : ''}
          tags,
          created_at
        )
      `,
      )
      .eq('meal_plan_id', share.meal_plan_id)
      .eq('meals.user_id', share.created_by)
      .order('planned_for_date')
      .order('meal_type');

    if (mealsError) {
      logError('GET /api/shared/[token]', mealsError);
      return NextResponse.json(
        { error: 'Failed to fetch meal plan data' },
        { status: 500 },
      );
    }

    // Structure the response data (sanitized, no user PII)
    const mealPlan = {
      id: mealPlanData.id,
      weekStartDate: mealPlanData.start_date,
      weekEndDate: mealPlanData.end_date,
      createdAt: mealPlanData.created_at,
      sharedAt: share.created_at,
      includeDetails: share.include_details,
      includeShoppingList,
    };

    // Group meals by date and type
    const mealsByDate: Record<string, Record<string, unknown>> = {};
    const mealEntriesForShopping: Array<{
      id: string;
      name: string;
      ingredients: unknown;
    }> = [];

    plannedMeals.forEach(plannedMeal => {
      const dateKey = plannedMeal.planned_for_date;
      if (!mealsByDate[dateKey]) {
        mealsByDate[dateKey] = {};
      }

      const mealData = Array.isArray(plannedMeal.meals)
        ? plannedMeal.meals[0]
        : plannedMeal.meals;
      const mealDetails = mealData as {
        id: string;
        name: string;
        description: string | null;
        tags: string[] | null;
        ingredients?: unknown;
        instructions?: string | null;
      };
      const meal = {
        id: mealDetails.id,
        name: mealDetails.name,
        description: mealDetails.description,
        tags: mealDetails.tags,
        ...(share.include_details
          ? {
              ingredients: parseIngredients(mealDetails.ingredients),
              instructions: mealDetails.instructions,
            }
          : {}),
      };

      mealsByDate[dateKey][plannedMeal.meal_type] = meal;

      if (includeShoppingList) {
        mealEntriesForShopping.push({
          id: mealDetails.id,
          name: mealDetails.name,
          ingredients: mealDetails.ingredients,
        });
      }
    });

    let shoppingList: SharedShoppingListItem[] | undefined;

    if (includeShoppingList) {
      const aggregated = aggregateFromMeals(mealEntriesForShopping);

      const { data: stapleRows, error: staplesError } = await supabase
        .from('user_staples')
        .select('ingredient_text, category')
        .eq('user_id', share.created_by);

      if (staplesError) {
        logError('GET /api/shared/[token] (staples)', staplesError);
      }

      const ownerStaples: Staple[] =
        !staplesError && stapleRows && stapleRows.length > 0
          ? stapleRows.map((row, idx) => ({
              id: `owner-staple-${idx}`,
              name: row.ingredient_text,
              category: (row.category || 'other') as Staple['category'],
            }))
          : DEFAULT_STAPLES;

      const neededItems: SharedShoppingListItem[] = aggregated
        .filter((item) => !isStapleIngredient(item.name, ownerStaples))
        .map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          category: item.category,
        }));

      const { data: customRows, error: customError } = await supabase
        .from('shopping_list_custom_items')
        .select('name, quantity, unit, category')
        .eq('meal_plan_id', share.meal_plan_id)
        .eq('user_id', share.created_by)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });

      if (customError && !isMissingTableError(customError)) {
        logError('GET /api/shared/[token] (customItems)', customError);
      }

      const customItems: SharedShoppingListItem[] =
        !customError && Array.isArray(customRows)
          ? customRows.map((row) => {
              const qty = Number(row.quantity);
              return {
                name: row.name,
                quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
                unit: row.unit || '',
                category: row.category || 'other',
                isCustom: true,
              };
            })
          : [];

      shoppingList = [...neededItems, ...customItems].sort((a, b) => {
        if (a.category === b.category) return a.name.localeCompare(b.name);
        return a.category.localeCompare(b.category);
      });
    }

    return NextResponse.json(
      {
        mealPlan,
        meals: mealsByDate,
        ...(shoppingList !== undefined ? { shoppingList } : {}),
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      },
    );
  } catch (error) {
    logError('GET /api/shared/[token]', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
