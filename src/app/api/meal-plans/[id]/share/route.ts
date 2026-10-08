import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const mealPlanId = Number.parseInt(params.id, 10);
    if (!Number.isFinite(mealPlanId)) {
      return NextResponse.json({ error: 'Invalid meal plan ID' }, { status: 400 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      includeDetails?: unknown;
      expiresAt?: unknown;
    };

    const includeDetails = body.includeDetails ?? false;
    if (typeof includeDetails !== 'boolean') {
      return NextResponse.json({ error: 'includeDetails must be a boolean' }, { status: 400 });
    }

    let expiresAt: string | null = null;
    if (body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== '') {
      const parsed =
        typeof body.expiresAt === 'string' ? new Date(body.expiresAt) : new Date(NaN);
      if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
        return NextResponse.json(
          { error: 'expiresAt must be a future date' },
          { status: 400 },
        );
      }
      expiresAt = parsed.toISOString();
    }

    const { data: mealPlan, error: planError } = await supabase
      .from('meal_plans')
      .select('id')
      .eq('id', mealPlanId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (planError) {
      logError('POST /api/meal-plans/[id]/share (plan)', planError);
      return NextResponse.json({ error: 'Failed to create share' }, { status: 500 });
    }
    if (!mealPlan) {
      return NextResponse.json({ error: 'Meal plan not found' }, { status: 404 });
    }

    const { data: share, error: shareError } = await supabase
      .from('meal_plan_shares')
      .insert({
        meal_plan_id: mealPlanId,
        include_details: includeDetails,
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select('*')
      .single();

    if (shareError) {
      logError('POST /api/meal-plans/[id]/share', shareError);
      return NextResponse.json({ error: 'Failed to create share' }, { status: 500 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

    return NextResponse.json({
      id: share.id,
      shareToken: share.share_token,
      shareUrl: `${baseUrl}/shared/${share.share_token}`,
      includeDetails: share.include_details,
      expiresAt: share.expires_at,
      createdAt: share.created_at,
    });
  } catch (error) {
    logError('POST /api/meal-plans/[id]/share', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
