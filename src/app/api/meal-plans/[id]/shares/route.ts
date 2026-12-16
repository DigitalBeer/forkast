import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const mealPlanId = parseInt(params.id);
    if (isNaN(mealPlanId)) {
      return NextResponse.json({ error: 'Invalid meal plan ID' }, { status: 400 });
    }

    // Verify user owns the meal plan
    const { data: mealPlan, error: planError } = await supabase
      .from('meal_plans')
      .select('id, user_id')
      .eq('id', mealPlanId)
      .eq('user_id', user.id)
      .single();

    if (planError || !mealPlan) {
      return NextResponse.json({ error: 'Meal plan not found' }, { status: 404 });
    }

    // Get all shares for this meal plan
    const { data: shares, error: sharesError } = await supabase
      .from('meal_plan_shares')
      .select('*')
      .eq('meal_plan_id', mealPlanId)
      .eq('created_by', user.id)
      .order('created_at', { ascending: false });

    if (sharesError) {
      logError('Error fetching shares', sharesError);
      return NextResponse.json({ error: 'Failed to fetch shares' }, { status: 500 });
    }

    // Generate share URLs and filter out expired shares
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    const now = new Date();
    
    const activeShares = shares
      .filter(share => !share.expires_at || new Date(share.expires_at) > now)
      .map(share => ({
        id: share.id,
        shareToken: share.share_token,
        shareUrl: `${baseUrl}/shared/${share.share_token}`,
        includeDetails: share.include_details,
        includeShoppingList: Boolean(share.include_shopping_list),
        expiresAt: share.expires_at,
        createdAt: share.created_at
      }));

    return NextResponse.json({ shares: activeShares });

  } catch (error) {
    logError('Error in shares list', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
