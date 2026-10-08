import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isValidMealId } from '@/lib/utils';
import { logError } from '@/lib/logger';

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { id } = params;
    const body = (await request.json().catch(() => ({}))) as { date?: unknown };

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
        typeof body.date === 'string' ? new Date(body.date) : new Date(NaN);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json({ error: 'Invalid date' }, { status: 400 });
      }
      preparedAt = parsed.toISOString();
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('meals')
      .update({ last_prepared: preparedAt })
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

    return NextResponse.json({ success: true, data });
  } catch (error) {
    logError('PUT /api/meals/[id]/prepare', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
