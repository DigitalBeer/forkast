import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { logError } from '@/lib/logger';
import { parseJsonBody, recommendationDismissSchema } from '@/lib/validation/api';

export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = await parseJsonBody(req, recommendationDismissSchema);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { mealName } = parsed.data;

    // Calculate expiry (30 days from now)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    // Insert or update dismissal record
    const { error: insertError } = await supabase
      .from('recommendation_dismissals')
      .upsert({
        user_id: user.id,
        meal_name: mealName,
        dismissed_at: new Date().toISOString(),
        expires_at: expiresAt.toISOString(),
      }, {
        onConflict: 'user_id,meal_name',
      });

    if (insertError) {
      logError('POST /api/recommendations/dismiss', insertError);
      return NextResponse.json({ error: 'Failed to dismiss recommendation' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });

  } catch (error) {
    logError('POST /api/recommendations/dismiss', error);
    return NextResponse.json({ error: 'Error dismissing recommendation' }, { status: 500 });
  }
}
