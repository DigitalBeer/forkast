import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { createRateLimiter, rateLimitResponse } from '@/lib/rate-limit';
import { createShareSchema, parsePositiveIntId } from '@/lib/validation/api';

const shareCreateLimiter = createRateLimiter({ limit: 15, windowMs: 60_000 });

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rate = shareCreateLimiter.check(user.id);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSec);
    }

    const mealPlanId = parsePositiveIntId(params.id);
    if (mealPlanId === null) {
      return NextResponse.json({ error: 'Invalid meal plan ID' }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const parsed = createShareSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid request body' },
        { status: 400 },
      );
    }

    const { includeDetails, includeShoppingList, expiresAt: rawExpiresAt } = parsed.data;

    let expiresAt: string | null = null;
    if (rawExpiresAt !== undefined && rawExpiresAt !== null && rawExpiresAt !== '') {
      const parsedDate = new Date(rawExpiresAt);
      if (Number.isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
        return NextResponse.json(
          { error: 'expiresAt must be a future date' },
          { status: 400 },
        );
      }
      expiresAt = parsedDate.toISOString();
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

    let { data: share, error: shareError } = await supabase
      .from('meal_plan_shares')
      .insert({
        meal_plan_id: mealPlanId,
        include_details: includeDetails,
        include_shopping_list: includeShoppingList,
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select('*')
      .single();

    // Graceful fallback if include_shopping_list column is not yet migrated in DB
    if (shareError && (shareError.code === '42703' || shareError.code === 'PGRST204')) {
      const fallback = await supabase
        .from('meal_plan_shares')
        .insert({
          meal_plan_id: mealPlanId,
          include_details: includeDetails,
          expires_at: expiresAt,
          created_by: user.id,
        })
        .select('*')
        .single();
      share = fallback.data;
      shareError = fallback.error;
    }

    if (shareError || !share) {
      logError('POST /api/meal-plans/[id]/share', shareError);
      return NextResponse.json({ error: 'Failed to create share' }, { status: 500 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

    return NextResponse.json({
      id: share.id,
      shareToken: share.share_token,
      shareUrl: `${baseUrl}/shared/${share.share_token}`,
      includeDetails: share.include_details,
      includeShoppingList: Boolean(share.include_shopping_list),
      expiresAt: share.expires_at,
      createdAt: share.created_at,
    });
  } catch (error) {
    logError('POST /api/meal-plans/[id]/share', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
