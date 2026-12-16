import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { logError } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export interface UserRecommendation {
  id: string;
  name: string;
  reason: string;
  score: number;
  sourceUserCount: number;
}

export async function GET(req: NextRequest) {
  try {
    // The session (not just the user) is needed: its access token is
    // forwarded to the edge function.
    const supabase = await createSupabaseServerClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    // Signed-out visitors simply get no recommendations.
    if (!session?.user) {
      return NextResponse.json([], { status: 200 });
    }

    const limitParam = parseInt(req.nextUrl.searchParams.get('limit') || '5', 10);
    const limit = Math.min(Math.max(Number.isFinite(limitParam) ? limitParam : 5, 1), 20);

    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/get-user-recommendations`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ limit }),
        signal: AbortSignal.timeout(8000),
      },
    );

    if (!response.ok) {
      logError(
        'GET /api/recommendations (edge function)',
        new Error(`get-user-recommendations returned ${response.status}`),
      );
      // Recommendations are optional -- show none rather than an error.
      return NextResponse.json([], { status: 200 });
    }

    const raw = (await response.json()) as unknown;
    if (!Array.isArray(raw)) {
      return NextResponse.json([], { status: 200 });
    }
    const recommendations = raw as UserRecommendation[];

    // Only the fields the UI needs. In particular, never pass through other
    // users' meal photos, even if an older edge function returns them.
    return NextResponse.json(
      recommendations.slice(0, limit).map(({ id, name, reason, score, sourceUserCount }) => ({
        id,
        name,
        reason,
        score,
        sourceUserCount,
      })),
      { status: 200 },
    );
  } catch (error) {
    logError('GET /api/recommendations', error);
    return NextResponse.json({ error: 'Error fetching recommendations' }, { status: 500 });
  }
}
