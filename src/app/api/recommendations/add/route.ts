import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { hasReachedMealLimit, MEAL_LIMIT_MESSAGE } from '@/lib/subscription';
import {
  parseJsonBody,
  recommendationAddSchema,
  resolveRecommendationMealType,
} from '@/lib/validation/api';

/** Escape LIKE wildcards so a name is matched literally by ilike. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, char => `\\${char}`);
}

/**
 * Add a recommended meal (by name only) to the user's own meals. Images are
 * deliberately not copied: recommendations come from other users, and their
 * photos are never shared.
 */
export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = await parseJsonBody(req, recommendationAddSchema);
    if (!parsed.ok) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    const { name } = parsed.data;
    const mealType = resolveRecommendationMealType(parsed.data.mealType);

    const { data: existingMeal } = await supabase
      .from('meals')
      .select('id')
      .eq('user_id', user.id)
      .ilike('name', escapeLike(name))
      .limit(1)
      .maybeSingle();

    if (existingMeal) {
      return NextResponse.json(
        { error: 'You already have this meal in your repertoire' },
        { status: 409 },
      );
    }

    if (await hasReachedMealLimit(supabase, user.id)) {
      return NextResponse.json(
        { error: MEAL_LIMIT_MESSAGE, code: 'MEAL_LIMIT_REACHED' },
        { status: 403 },
      );
    }

    const { data: newMeal, error: insertError } = await supabase
      .from('meals')
      .insert({
        user_id: user.id,
        name,
        meal_type: mealType,
        description: 'Added from recommendations',
        tags: [],
        ingredients: [],
      })
      .select('id, name, image_url, meal_type')
      .single();

    if (insertError) {
      logError('POST /api/recommendations/add', insertError);
      return NextResponse.json({ error: 'Failed to add meal' }, { status: 500 });
    }

    return NextResponse.json({ success: true, meal: newMeal }, { status: 201 });
  } catch (error) {
    logError('POST /api/recommendations/add', error);
    return NextResponse.json({ error: 'Error adding meal' }, { status: 500 });
  }
}
