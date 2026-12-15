import { NextRequest, NextResponse } from 'next/server';
import { isValid, parseISO } from 'date-fns';
import { requireUser } from '@/lib/supabase/require-user';
import { isMissingRpcError } from '@/lib/supabase/rpc-errors';
import { isValidMealId } from '@/lib/utils';
import { logError } from '@/lib/logger';

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { id } = params;
    const body = (await request.json().catch(() => ({}))) as {
      date?: unknown;
      details?: unknown;
    };

    // Meal ids are uuids in the live database.
    if (!isValidMealId(id)) {
      return NextResponse.json(
        { error: 'Meal ID is required' },
        { status: 400 },
      );
    }

    let preparedAt = new Date().toISOString();
    if (body.date !== undefined) {
      const parsed =
        typeof body.date === 'string' ? parseISO(body.date) : new Date(NaN);
      if (!isValid(parsed)) {
        return NextResponse.json({ error: 'Invalid date' }, { status: 400 });
      }
      preparedAt = parsed.toISOString();
    }

    const details =
      body.details &&
      typeof body.details === 'object' &&
      !Array.isArray(body.details)
        ? (body.details as Record<string, unknown>)
        : {};

    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (typeof supabase.rpc === 'function') {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        'mark_meal_cooked',
        {
          p_meal_id: id,
          p_prepared_at: preparedAt,
          p_additional_data: details,
        },
      );

      if (!rpcError) {
        const meal = Array.isArray(rpcData) ? rpcData[0] : rpcData;
        if (!meal) {
          return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
        }
        return NextResponse.json({ success: true, data: meal });
      }

      if (rpcError.code === 'P0002') {
        return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
      }

      if (!isMissingRpcError(rpcError)) {
        logError('PUT /api/meals/[id]/prepare (rpc)', rpcError);
        return NextResponse.json(
          { error: 'Failed to update meal' },
          { status: 500 },
        );
      }
    }

    const { data: current, error: readError } = await supabase
      .from('meals')
      .select('usage_count')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (readError) {
      logError('PUT /api/meals/[id]/prepare (read)', readError);
      return NextResponse.json({ error: 'Failed to update meal' }, { status: 500 });
    }
    if (!current) {
      return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
    }

    // Records that the meal was cooked: drives "Last made", the "Last
    // Prepared"/"Most Used" sorts and suggestion rotation.
    const { data, error } = await supabase
      .from('meals')
      .update({
        last_prepared: preparedAt,
        usage_count: (current.usage_count ?? 0) + 1,
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .maybeSingle();

    if (error) {
      logError('PUT /api/meals/[id]/prepare', error);
      return NextResponse.json(
        { error: 'Failed to update meal' },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
    }

    // Best-effort cooked history in non-RPC fallback mode.
    const { error: historyError } = await supabase.from('meal_history').insert({
      user_id: user.id,
      meal_id: id,
      action_type: 'cooked',
      additional_data: details,
    });
    if (historyError) {
      logError('PUT /api/meals/[id]/prepare (history)', historyError);
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    logError('PUT /api/meals/[id]/prepare', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
