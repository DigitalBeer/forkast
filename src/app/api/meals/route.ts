import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { hasReachedMealLimit, MEAL_LIMIT_MESSAGE } from '@/lib/subscription';
import { isHttpUrl, isValidMealId } from '@/lib/utils';
import { logError } from '@/lib/logger';
import { MEAL_TYPES, parseIngredients, type MealType } from '@/types/meal';

export const dynamic = 'force-dynamic';

/** Convert a `meals` row into the shape the client expects. */
function toApiMeal(row: Record<string, unknown>) {
  const { source_url, prep_time_minutes, cook_time_minutes, servings, ...rest } = row;
  return {
    ...rest,
    id: String(row.id),
    tags: Array.isArray(row.tags) ? row.tags : [],
    ingredients: parseIngredients(row.ingredients),
    sourceUrl: typeof source_url === 'string' ? source_url : undefined,
    ...(typeof prep_time_minutes === 'number' ? { prep_time_minutes } : {}),
    ...(typeof cook_time_minutes === 'number' ? { cook_time_minutes } : {}),
    ...(typeof servings === 'number' ? { servings } : {}),
  };
}

function parseMealType(value: unknown): MealType | undefined {
  return typeof value === 'string' && (MEAL_TYPES as readonly string[]).includes(value)
    ? (value as MealType)
    : undefined;
}

function parseTags(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((t): t is string => typeof t === 'string')
    : [];
}

/** Only http(s) URLs are stored, so they are safe to render as links/images. */
function parseHttpUrl(value: unknown): string | null {
  return isHttpUrl(value) ? value : null;
}

const METADATA_INT_FIELDS = [
  { key: 'prep_time_minutes', min: 0 },
  { key: 'cook_time_minutes', min: 0 },
  { key: 'servings', min: 1 },
] as const;

type MetadataParseResult =
  | { status: 'omitted' }
  | { status: 'cleared' }
  | { status: 'invalid' }
  | { status: 'value'; value: number };

function parseMetadataInt(value: unknown, min: number): MetadataParseResult {
  if (value === undefined) return { status: 'omitted' };
  if (value === null || value === '') return { status: 'cleared' };
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  if (!Number.isInteger(num) || num < min) return { status: 'invalid' };
  return { status: 'value', value: num };
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: meals, error } = await supabase
      .from('meals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      logError('GET /api/meals', error);
      return NextResponse.json(
        { error: 'Failed to fetch meals' },
        { status: 500 },
      );
    }

    return NextResponse.json((meals || []).map(toApiMeal), { status: 200 });
  } catch (error) {
    logError('GET /api/meals', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as Record<string, unknown>;

    if (!body.id) {
      return NextResponse.json(
        { error: 'Meal ID is required' },
        { status: 400 },
      );
    }
    if (!isValidMealId(body.id)) {
      return NextResponse.json({ error: 'Invalid meal ID' }, { status: 400 });
    }

    // Partial update -- only fields present in the body, each type-checked.
    const updates: Record<string, unknown> = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        return NextResponse.json({ error: 'Name is required' }, { status: 400 });
      }
      updates.name = body.name;
    }
    if (body.description !== undefined) {
      updates.description =
        typeof body.description === 'string' ? body.description : null;
    }
    if (body.meal_type !== undefined) {
      const mealType = parseMealType(body.meal_type);
      if (!mealType) {
        return NextResponse.json({ error: 'Invalid meal type' }, { status: 400 });
      }
      updates.meal_type = mealType;
    }
    if (body.tags !== undefined) updates.tags = parseTags(body.tags);
    if (body.sourceUrl !== undefined) {
      updates.source_url = parseHttpUrl(body.sourceUrl);
    }
    if (body.image_url !== undefined) {
      updates.image_url = parseHttpUrl(body.image_url);
    }

    for (const { key, min } of METADATA_INT_FIELDS) {
      const parsed = parseMetadataInt(body[key], min);
      if (parsed.status === 'invalid') {
        return NextResponse.json({ error: `Invalid ${key}` }, { status: 400 });
      }
      if (parsed.status === 'cleared') {
        updates[key] = null;
      } else if (parsed.status === 'value') {
        updates[key] = parsed.value;
      }
    }

    const { data: meal, error: updateError } = await supabase
      .from('meals')
      .update(updates)
      .eq('id', body.id)
      .eq('user_id', user.id)
      .select('*')
      .maybeSingle();

    if (updateError) {
      logError('PATCH /api/meals', updateError);
      return NextResponse.json(
        { error: 'Failed to update meal' },
        { status: 500 },
      );
    }

    if (!meal) {
      return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
    }

    return NextResponse.json(toApiMeal(meal), { status: 200 });
  } catch (error) {
    logError('PATCH /api/meals', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}

/**
 * Create a meal (no `id`) or replace an existing one the caller owns (`id`).
 * Creating counts against the free-tier cap; editing does not.
 */
export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as Record<string, unknown>;

    const id = body.id;
    if (id !== undefined && id !== null && id !== '' && !isValidMealId(id)) {
      return NextResponse.json({ error: 'Invalid meal ID' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name : '';
    if (!name.trim()) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    const fields: Record<string, unknown> = {
      name,
      meal_type: parseMealType(body.meal_type) ?? 'Dinner',
      description:
        typeof body.description === 'string' ? body.description : null,
      ingredients: parseIngredients(body.ingredients),
      instructions:
        typeof body.instructions === 'string' ? body.instructions : null,
      tags: parseTags(body.tags),
      source_url: parseHttpUrl(body.sourceUrl),
      ...(body.image_url !== undefined
        ? { image_url: parseHttpUrl(body.image_url) }
        : {}),
    };

    for (const { key, min } of METADATA_INT_FIELDS) {
      const parsed = parseMetadataInt(body[key], min);
      if (parsed.status === 'invalid') {
        return NextResponse.json({ error: `Invalid ${key}` }, { status: 400 });
      }
      if (parsed.status === 'value') {
        fields[key] = parsed.value;
      }
    }

    if (isValidMealId(id)) {
      // Edit: only ever touches a row the caller already owns. A made-up id
      // is a 404, never a silent insert that bypasses the meal cap.
      const { data: meal, error: updateError } = await supabase
        .from('meals')
        .update(fields)
        .eq('id', id)
        .eq('user_id', user.id)
        .select('*')
        .maybeSingle();

      if (updateError) {
        logError('POST /api/meals (update)', updateError);
        return NextResponse.json(
          { error: 'Failed to save meal' },
          { status: 500 },
        );
      }
      if (!meal) {
        return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
      }
      return NextResponse.json(toApiMeal(meal), { status: 200 });
    }

    // Create: enforce the free-tier meal cap server-side.
    if (await hasReachedMealLimit(supabase, user.id)) {
      return NextResponse.json(
        { error: MEAL_LIMIT_MESSAGE, code: 'MEAL_LIMIT_REACHED' },
        { status: 403 },
      );
    }

    const { data: meal, error: insertError } = await supabase
      .from('meals')
      .insert({ ...fields, user_id: user.id })
      .select('*')
      .single();

    if (insertError) {
      logError('POST /api/meals (insert)', insertError);
      return NextResponse.json(
        { error: 'Failed to save meal' },
        { status: 500 },
      );
    }

    return NextResponse.json(toApiMeal(meal), { status: 200 });
  } catch (error) {
    logError('POST /api/meals', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
