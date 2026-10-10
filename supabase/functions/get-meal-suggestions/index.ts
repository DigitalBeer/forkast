import { corsHeaders } from '../_shared/cors.ts';
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  buildSuggestions,
  type HistoryRow,
  type SuggestionFilters,
  type SuggestionMeal,
} from '../_shared/suggestions.ts';

// Suggests the caller's own meals for the planner, least recently prepared
// first. Runs entirely as the calling user (anon key + their JWT), so Row
// Level Security guarantees it can only ever read that user's data.

const HISTORY_LOOKBACK_DAYS = 90;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status,
  });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !anonKey) {
      console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY');
      return json({ error: 'Internal server error' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData?.user) {
      return json({ error: 'Unauthorized' }, 401);
    }
    const userId = userData.user.id;

    const body = (await req.json().catch(() => ({}))) as { filters?: SuggestionFilters };

    // Disliked ingredients and favourite styles come from the user's own
    // profile (collected during onboarding), not from the request.
    const { data: profile } = await supabase
      .from('profiles')
      .select('disliked_ingredients, meal_type_preferences')
      .eq('id', userId)
      .maybeSingle();
    const styles = Object.values(
      (profile?.meal_type_preferences ?? {}) as Record<string, unknown>,
    ).flatMap(value => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []));

    const filters: SuggestionFilters = {
      mealTypes: Array.isArray(body.filters?.mealTypes) ? body.filters.mealTypes : [],
      dietaryTypes: Array.isArray(body.filters?.dietaryTypes) ? body.filters.dietaryTypes : [],
      excludeIngredients: Array.isArray(profile?.disliked_ingredients) ? profile.disliked_ingredients : [],
      preferredStyles: styles,
    };

    const { data: mealRows, error: mealsError } = await supabase
      .from('meals')
      .select('id, name, image_url, tags, meal_type, last_prepared, ingredients')
      .eq('user_id', userId);

    if (mealsError) {
      console.error('Failed to fetch meals:', mealsError.message);
      return json({ error: 'Failed to fetch meals' }, 500);
    }

    const meals: SuggestionMeal[] = (mealRows ?? []).map(m => ({
      id: String(m.id),
      name: m.name,
      image_url: m.image_url || '',
      tags: m.tags || [],
      meal_type: m.meal_type,
      last_prepared: m.last_prepared,
      ingredient_names: Array.isArray(m.ingredients)
        ? m.ingredients
            .map((i: { name?: unknown }) => (typeof i?.name === 'string' ? i.name : ''))
            .filter(Boolean)
        : [],
    }));

    if (meals.length === 0) return json([]);

    const since = new Date();
    since.setDate(since.getDate() - HISTORY_LOOKBACK_DAYS);
    const { data: historyRows, error: historyError } = await supabase
      .from('meal_history')
      .select('meal_id, action_type')
      .eq('user_id', userId)
      .gte('action_date', since.toISOString());

    if (historyError) {
      // Preference scores only break ties; suggest without them.
      console.error('Failed to fetch meal history:', historyError.message);
    }

    const history: HistoryRow[] = (historyRows ?? []).map(h => ({
      meal_id: String(h.meal_id),
      action_type: h.action_type,
    }));

    return json(buildSuggestions(meals, filters, history));
  } catch (error) {
    console.error('get-meal-suggestions failed:', error instanceof Error ? error.message : error);
    return json({ error: 'Internal server error' }, 500);
  }
});
