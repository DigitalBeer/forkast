import { corsHeaders } from '../_shared/cors.ts';
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Recommendations are built from other users' meals, so only meal *names*
// leave this function -- never other users' photos or any other details.
// Minimum number of distinct users who must share a meal before it can be
// recommended (k-anonymity guard).
const MIN_SOURCE_USERS = 3;

interface RecommendedMeal {
  id: string;
  name: string;
  reason: string;
  score: number;
  sourceUserCount: number;
}

interface RpcRecommendationRow {
  meal_name: string;
  reason: string;
  score: number | string;
  source_user_count: number;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status,
  });
}

function calculateJaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 && setB.size === 0) return 0;
  const intersection = new Set([...setA].filter(x => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  return union.size === 0 ? 0 : intersection.size / union.size;
}

function isMissingRpc(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST202' || error?.code === '42883';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { fetch, headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const body = (await req.json().catch(() => ({}))) as { limit?: unknown };
    const parsedLimit = typeof body.limit === 'number' ? body.limit : Number(body.limit ?? 5);
    const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? Math.trunc(parsedLimit) : 5, 1), 20);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, { global: { fetch } });

    // Primary path: single SQL RPC with expression index and k-anonymity enforcement.
    const { data: rpcRows, error: rpcError } = await adminClient.rpc(
      'get_user_recommendations',
      {
        p_user_id: user.id,
        p_limit: limit,
        p_min_source_users: MIN_SOURCE_USERS,
      },
    );

    if (!rpcError && Array.isArray(rpcRows)) {
      const recommendations: RecommendedMeal[] = (rpcRows as RpcRecommendationRow[]).map(
        (row, i) => ({
          id: `rec-${i}`,
          name: row.meal_name,
          reason: row.reason,
          score: Math.round(Number(row.score) * 100) / 100,
          sourceUserCount: row.source_user_count,
        }),
      );
      return jsonResponse(recommendations);
    }

    if (rpcError && !isMissingRpc(rpcError)) {
      console.error('get_user_recommendations RPC failed:', rpcError);
      return jsonResponse({ error: 'Internal server error' }, 500);
    }

    // Fallback path when deployed ahead of migration 20261215000002.
    const { data: currentMeals } = await adminClient
      .from('meals')
      .select('name')
      .eq('user_id', user.id);
    if (!currentMeals || currentMeals.length === 0) {
      return jsonResponse([]);
    }

    const validCurrentNames = currentMeals
      .map(m => (typeof m.name === 'string' ? m.name.trim() : ''))
      .filter(Boolean);
    if (validCurrentNames.length === 0) {
      return jsonResponse([]);
    }

    const currentMealNames = new Set(validCurrentNames.map(name => name.toLowerCase()));

    const { data: sharingUsers } = await adminClient
      .from('meals')
      .select('user_id')
      .in('name', validCurrentNames)
      .neq('user_id', user.id)
      .limit(500);

    if (!sharingUsers || sharingUsers.length === 0) {
      return jsonResponse([]);
    }

    const candidateUserIds = Array.from(new Set(sharingUsers.map(u => u.user_id))).slice(0, 200);

    const { data: candidateMeals } = await adminClient
      .from('meals')
      .select('user_id, name')
      .in('user_id', candidateUserIds)
      .limit(5000);

    if (!candidateMeals) return jsonResponse([]);

    const userMealsMap = new Map<string, Set<string>>();
    const userObjectMap = new Map<string, Array<{ name: string }>>();

    candidateMeals.forEach(m => {
      if (typeof m.name !== 'string' || !m.name.trim()) return;
      if (!userMealsMap.has(m.user_id)) {
        userMealsMap.set(m.user_id, new Set());
        userObjectMap.set(m.user_id, []);
      }
      userMealsMap.get(m.user_id)!.add(m.name.trim().toLowerCase());
      userObjectMap.get(m.user_id)!.push({ name: m.name.trim() });
    });

    const similarities: Array<{ userId: string; similarity: number }> = [];
    userMealsMap.forEach((mealNames, userId) => {
      const sim = calculateJaccardSimilarity(currentMealNames, mealNames);
      if (sim > 0) similarities.push({ userId, similarity: sim });
    });

    similarities.sort((a, b) => b.similarity - a.similarity);
    const topUsers = similarities.slice(0, 20);

    const mealScores = new Map<
      string,
      { name: string; score: number; sourceUsers: Set<string>; common: string[] }
    >();

    const { data: dismissals, error: dismissalsError } = await adminClient
      .from('recommendation_dismissals')
      .select('meal_name')
      .eq('user_id', user.id)
      .gte('expires_at', new Date().toISOString());

    if (dismissalsError) {
      console.error('[WARN] Failed to fetch dismissals, continuing without filtering:', dismissalsError);
    }
    const dismissed = new Set(
      (dismissals ?? [])
        .map(d => (typeof d.meal_name === 'string' ? d.meal_name.trim().toLowerCase() : ''))
        .filter(Boolean),
    );

    topUsers.forEach(u => {
      const meals = userObjectMap.get(u.userId) ?? [];
      const common = Array.from(currentMealNames)
        .filter(name => userMealsMap.get(u.userId)?.has(name))
        .slice(0, 2);

      meals.forEach(m => {
        const nameLower = m.name.toLowerCase();
        if (currentMealNames.has(nameLower) || dismissed.has(nameLower)) return;

        const existing = mealScores.get(nameLower);
        if (existing) {
          if (!existing.sourceUsers.has(u.userId)) {
            existing.sourceUsers.add(u.userId);
            existing.score += u.similarity;
          }
        } else {
          mealScores.set(nameLower, {
            name: m.name,
            score: u.similarity,
            sourceUsers: new Set([u.userId]),
            common,
          });
        }
      });
    });

    const recommendations: RecommendedMeal[] = Array.from(mealScores.values())
      .filter(m => m.sourceUsers.size >= MIN_SOURCE_USERS)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((m, i) => ({
        id: `rec-${i}`,
        name: m.name,
        sourceUserCount: m.sourceUsers.size,
        score: Math.round(m.score * 100) / 100,
        reason:
          m.common.length > 0
            ? `Users who like ${m.common.join(' and ')} also enjoy this`
            : 'Based on your overall taste profile',
      }));

    return jsonResponse(recommendations);
  } catch (err) {
    console.error('get-user-recommendations failed:', err);
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
});
