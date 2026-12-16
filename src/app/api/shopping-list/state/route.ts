import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import {
  categorizeIngredient,
  type CustomShoppingItem,
} from '@/lib/shopping/aggregate';
import { parseJsonBody, parsePositiveIntId } from '@/lib/validation/api';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set([
  'produce',
  'dairy',
  'meat',
  'seafood',
  'bakery',
  'pantry',
  'other',
]);

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === '42P01' || code === 'PGRST205';
}

const putStateSchema = z
  .object({
    mealPlanId: z.number().int().positive('mealPlanId must be a positive integer'),
    itemKey: z.string().trim().min(1, 'itemKey is required').max(300),
    isChecked: z.boolean().optional(),
    haveItOverride: z.boolean().nullable().optional(),
  })
  .refine(
    (data) => data.isChecked !== undefined || data.haveItOverride !== undefined,
    { message: 'At least one of isChecked or haveItOverride is required' },
  );

const postCustomItemSchema = z.object({
  mealPlanId: z.number().int().positive('mealPlanId must be a positive integer'),
  name: z.string().trim().min(1, 'name is required').max(200),
  quantity: z.number().finite().positive('quantity must be positive').optional().default(1),
  unit: z.string().trim().max(50).optional().default(''),
  category: z.string().trim().max(50).optional(),
});

const patchCustomItemSchema = z
  .object({
    id: z.number().int().positive('id must be a positive integer'),
    mealPlanId: z.number().int().positive('mealPlanId must be a positive integer'),
    isChecked: z.boolean().optional(),
    name: z.string().trim().min(1).max(200).optional(),
    quantity: z.number().finite().positive().optional(),
    unit: z.string().trim().max(50).optional(),
    category: z.string().trim().min(1).max(50).optional(),
  })
  .refine(
    (data) =>
      data.isChecked !== undefined ||
      data.name !== undefined ||
      data.quantity !== undefined ||
      data.unit !== undefined ||
      data.category !== undefined,
    { message: 'At least one field to update is required' },
  );

type SupabaseClient = Awaited<ReturnType<typeof requireUser>>['supabase'];

async function verifyMealPlanOwnership(
  supabase: SupabaseClient,
  userId: string,
  mealPlanId: number,
  context: string,
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const { data: plan, error } = await supabase
    .from('meal_plans')
    .select('id, user_id')
    .eq('id', mealPlanId)
    .maybeSingle();

  if (error) {
    logError(context, error);
    return {
      ok: false,
      response: NextResponse.json({ error: 'Failed to verify meal plan' }, { status: 500 }),
    };
  }
  if (!plan) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Meal plan not found' }, { status: 404 }),
    };
  }
  if (plan.user_id !== userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    };
  }
  return { ok: true };
}

function formatCustomItem(row: {
  id: number;
  meal_plan_id: number;
  name: string;
  quantity: number | string;
  unit: string | null;
  category: string | null;
  is_checked: boolean;
  created_at?: string;
}): CustomShoppingItem {
  const numericQty = Number(row.quantity);
  return {
    id: row.id,
    mealPlanId: row.meal_plan_id,
    name: row.name,
    quantity: Number.isFinite(numericQty) && numericQty > 0 ? numericQty : 1,
    unit: row.unit ?? '',
    category: row.category || 'other',
    isChecked: Boolean(row.is_checked),
    ...(row.created_at ? { createdAt: row.created_at } : {}),
  };
}

/**
 * GET /api/shopping-list/state?mealPlanId=N
 * Returns persisted item states (checked, have-it override) and custom items for a meal plan.
 */
export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawMealPlanId = new URL(req.url).searchParams.get('mealPlanId');
    if (!rawMealPlanId) {
      return NextResponse.json({ error: 'mealPlanId is required' }, { status: 400 });
    }
    const mealPlanId = parsePositiveIntId(rawMealPlanId);
    if (mealPlanId === null) {
      return NextResponse.json({ error: 'mealPlanId must be a positive integer' }, { status: 400 });
    }

    const ownership = await verifyMealPlanOwnership(
      supabase,
      user.id,
      mealPlanId,
      'GET /api/shopping-list/state (plan)',
    );
    if (!ownership.ok) return ownership.response;

    const { data: stateRows, error: statesError } = await supabase
      .from('shopping_list_item_states')
      .select('item_key, is_checked, have_it_override')
      .eq('meal_plan_id', mealPlanId)
      .eq('user_id', user.id);

    if (statesError) {
      if (isMissingTableError(statesError)) {
        return NextResponse.json(
          { states: {}, customItems: [], storageUnavailable: true },
          { status: 200 },
        );
      }
      logError('GET /api/shopping-list/state (states)', statesError);
      return NextResponse.json({ error: 'Failed to load shopping list state' }, { status: 500 });
    }

    const { data: customRows, error: customError } = await supabase
      .from('shopping_list_custom_items')
      .select('id, meal_plan_id, name, quantity, unit, category, is_checked, created_at')
      .eq('meal_plan_id', mealPlanId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });

    if (customError) {
      if (isMissingTableError(customError)) {
        return NextResponse.json(
          { states: {}, customItems: [], storageUnavailable: true },
          { status: 200 },
        );
      }
      logError('GET /api/shopping-list/state (customItems)', customError);
      return NextResponse.json({ error: 'Failed to load custom items' }, { status: 500 });
    }

    const states: Record<string, { isChecked: boolean; haveItOverride: boolean | null }> = {};
    for (const row of stateRows ?? []) {
      states[row.item_key] = {
        isChecked: Boolean(row.is_checked),
        haveItOverride:
          typeof row.have_it_override === 'boolean' ? row.have_it_override : null,
      };
    }

    const customItems = (customRows ?? []).map(formatCustomItem);

    return NextResponse.json({ states, customItems }, { status: 200 });
  } catch (error) {
    logError('GET /api/shopping-list/state', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * PUT /api/shopping-list/state
 * Upserts checked or have-it override state for a shopping list item.
 */
export async function PUT(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = await parseJsonBody(req, putStateSchema);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { mealPlanId, itemKey, isChecked, haveItOverride } = parsed.data;

    const ownership = await verifyMealPlanOwnership(
      supabase,
      user.id,
      mealPlanId,
      'PUT /api/shopping-list/state (plan)',
    );
    if (!ownership.ok) return ownership.response;

    const upsertPayload: {
      user_id: string;
      meal_plan_id: number;
      item_key: string;
      updated_at: string;
      is_checked?: boolean;
      have_it_override?: boolean | null;
    } = {
      user_id: user.id,
      meal_plan_id: mealPlanId,
      item_key: itemKey,
      updated_at: new Date().toISOString(),
    };

    if (isChecked !== undefined) {
      upsertPayload.is_checked = isChecked;
    }
    if (haveItOverride !== undefined) {
      upsertPayload.have_it_override = haveItOverride;
    }

    const { data, error } = await supabase
      .from('shopping_list_item_states')
      .upsert(upsertPayload, { onConflict: 'meal_plan_id,item_key' })
      .select('item_key, is_checked, have_it_override')
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { error: 'Shopping list storage unavailable', storageUnavailable: true },
          { status: 503 },
        );
      }
      logError('PUT /api/shopping-list/state', error);
      return NextResponse.json({ error: 'Failed to save item state' }, { status: 500 });
    }

    return NextResponse.json(
      {
        itemKey: data.item_key,
        isChecked: Boolean(data.is_checked),
        haveItOverride:
          typeof data.have_it_override === 'boolean' ? data.have_it_override : null,
      },
      { status: 200 },
    );
  } catch (error) {
    logError('PUT /api/shopping-list/state', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * POST /api/shopping-list/state
 * Adds a custom item to a meal plan's shopping list.
 */
export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = await parseJsonBody(req, postCustomItemSchema);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { mealPlanId, name, quantity, unit, category } = parsed.data;

    const ownership = await verifyMealPlanOwnership(
      supabase,
      user.id,
      mealPlanId,
      'POST /api/shopping-list/state (plan)',
    );
    if (!ownership.ok) return ownership.response;

    const normalizedCategory = category?.toLowerCase();
    const resolvedCategory =
      normalizedCategory && VALID_CATEGORIES.has(normalizedCategory)
        ? normalizedCategory
        : categorizeIngredient(name);

    const { data, error } = await supabase
      .from('shopping_list_custom_items')
      .insert({
        user_id: user.id,
        meal_plan_id: mealPlanId,
        name,
        quantity,
        unit,
        category: resolvedCategory,
        is_checked: false,
      })
      .select('id, meal_plan_id, name, quantity, unit, category, is_checked, created_at')
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { error: 'Shopping list storage unavailable', storageUnavailable: true },
          { status: 503 },
        );
      }
      logError('POST /api/shopping-list/state', error);
      return NextResponse.json({ error: 'Failed to add custom item' }, { status: 500 });
    }

    return NextResponse.json({ item: formatCustomItem(data) }, { status: 201 });
  } catch (error) {
    logError('POST /api/shopping-list/state', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * PATCH /api/shopping-list/state
 * Updates a custom shopping list item (e.g. toggling isChecked).
 */
export async function PATCH(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = await parseJsonBody(req, patchCustomItemSchema);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { id, mealPlanId, isChecked, name, quantity, unit, category } = parsed.data;

    const ownership = await verifyMealPlanOwnership(
      supabase,
      user.id,
      mealPlanId,
      'PATCH /api/shopping-list/state (plan)',
    );
    if (!ownership.ok) return ownership.response;

    const updates: Record<string, unknown> = {};
    if (isChecked !== undefined) updates.is_checked = isChecked;
    if (name !== undefined) updates.name = name;
    if (quantity !== undefined) updates.quantity = quantity;
    if (unit !== undefined) updates.unit = unit;
    if (category !== undefined) {
      const lower = category.toLowerCase();
      updates.category = VALID_CATEGORIES.has(lower) ? lower : 'other';
    }

    const { data, error } = await supabase
      .from('shopping_list_custom_items')
      .update(updates)
      .eq('id', id)
      .eq('meal_plan_id', mealPlanId)
      .eq('user_id', user.id)
      .select('id, meal_plan_id, name, quantity, unit, category, is_checked, created_at')
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { error: 'Shopping list storage unavailable', storageUnavailable: true },
          { status: 503 },
        );
      }
      logError('PATCH /api/shopping-list/state', error);
      return NextResponse.json({ error: 'Failed to update custom item' }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: 'Custom item not found' }, { status: 404 });
    }

    return NextResponse.json({ item: formatCustomItem(data) }, { status: 200 });
  } catch (error) {
    logError('PATCH /api/shopping-list/state', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * DELETE /api/shopping-list/state?id=N&mealPlanId=N
 * Deletes a custom shopping list item.
 */
export async function DELETE(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const params = new URL(req.url).searchParams;
    const rawId = params.get('id');
    const rawMealPlanId = params.get('mealPlanId');
    if (!rawId || !rawMealPlanId) {
      return NextResponse.json(
        { error: 'id and mealPlanId are required' },
        { status: 400 },
      );
    }

    const id = parsePositiveIntId(rawId);
    const mealPlanId = parsePositiveIntId(rawMealPlanId);
    if (id === null || mealPlanId === null) {
      return NextResponse.json(
        { error: 'id and mealPlanId must be positive integers' },
        { status: 400 },
      );
    }

    const ownership = await verifyMealPlanOwnership(
      supabase,
      user.id,
      mealPlanId,
      'DELETE /api/shopping-list/state (plan)',
    );
    if (!ownership.ok) return ownership.response;

    const { error } = await supabase
      .from('shopping_list_custom_items')
      .delete()
      .eq('id', id)
      .eq('meal_plan_id', mealPlanId)
      .eq('user_id', user.id);

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { error: 'Shopping list storage unavailable', storageUnavailable: true },
          { status: 503 },
        );
      }
      logError('DELETE /api/shopping-list/state', error);
      return NextResponse.json({ error: 'Failed to delete custom item' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    logError('DELETE /api/shopping-list/state', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
