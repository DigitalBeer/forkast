import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { FREE_TIER_MEAL_LIMIT, MEAL_LIMIT_MESSAGE } from '@/lib/subscription';
import { STARTER_MEAL_BY_ID, type StarterMeal } from '@/lib/data/starter-meals';
import { parseJsonBody } from '@/lib/validation/api';
import { parseIngredients } from '@/types/meal';

export const dynamic = 'force-dynamic';

const starterPackSchema = z.object({
  starterIds: z
    .array(z.string().trim().min(1, 'Starter meal ID must not be empty'))
    .min(1, 'At least one starter meal ID is required')
    .max(100, 'Too many starter meal IDs')
    .transform((ids) => [...new Set(ids)])
    .refine((ids) => ids.length >= 1 && ids.length <= FREE_TIER_MEAL_LIMIT, {
      message: `Select between 1 and ${FREE_TIER_MEAL_LIMIT} starter meals`,
    })
    .refine((ids) => ids.every((id) => STARTER_MEAL_BY_ID.has(id)), {
      message: 'One or more starter meal IDs are invalid',
    }),
});

/**
 * Bulk-import selected curated starter meals into the authenticated user's
 * recipe box, skipping any meals whose name already exists (case-insensitive)
 * and enforcing the free-tier meal limit.
 */
export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = await parseJsonBody(req, starterPackSchema);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const selectedMeals = parsed.data.starterIds
      .map((id) => STARTER_MEAL_BY_ID.get(id))
      .filter((meal): meal is StarterMeal => meal !== undefined);

    const { data: existingMeals, error: existingError } = await supabase
      .from('meals')
      .select('name')
      .eq('user_id', user.id);

    if (existingError) {
      logError('POST /api/meals/starter-pack (existing)', existingError);
      return NextResponse.json(
        { error: 'Failed to check existing meals' },
        { status: 500 },
      );
    }

    const existingRows = existingMeals ?? [];
    const existingCount = existingRows.length;
    const existingNames = new Set(
      existingRows.map((row) => String(row.name ?? '').trim().toLowerCase()),
    );

    const toInsert = selectedMeals.filter(
      (meal) => !existingNames.has(meal.name.trim().toLowerCase()),
    );
    const skippedCount = selectedMeals.length - toInsert.length;

    if (toInsert.length === 0) {
      return NextResponse.json(
        { createdCount: 0, skippedCount, meals: [] },
        { status: 201 },
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('subscription_status')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      logError('POST /api/meals/starter-pack (profile)', profileError);
      return NextResponse.json(
        { error: 'Failed to verify subscription status' },
        { status: 500 },
      );
    }

    const isPremium = profile?.subscription_status === 'premium';
    if (!isPremium && existingCount + toInsert.length > FREE_TIER_MEAL_LIMIT) {
      return NextResponse.json(
        { error: MEAL_LIMIT_MESSAGE, code: 'MEAL_LIMIT_REACHED' },
        { status: 403 },
      );
    }

    const rowsToInsert = toInsert.map((meal) => ({
      user_id: user.id,
      name: meal.name,
      meal_type: meal.meal_type,
      description: meal.description,
      ingredients: meal.ingredients,
      instructions: meal.instructions,
      tags: meal.tags,
    }));

    const { data: insertedMeals, error: insertError } = await supabase
      .from('meals')
      .insert(rowsToInsert)
      .select('*');

    if (insertError) {
      logError('POST /api/meals/starter-pack (insert)', insertError);
      return NextResponse.json(
        { error: 'Failed to add starter meals' },
        { status: 500 },
      );
    }

    const meals = (insertedMeals ?? []).map((row) => ({
      ...row,
      id: String(row.id),
      tags: Array.isArray(row.tags) ? row.tags : [],
      ingredients: parseIngredients(row.ingredients),
    }));

    return NextResponse.json(
      {
        createdCount: meals.length,
        skippedCount,
        meals,
      },
      { status: 201 },
    );
  } catch (error) {
    logError('POST /api/meals/starter-pack', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
