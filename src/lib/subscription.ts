import type { SupabaseClient } from '@supabase/supabase-js';

// Shared subscription/tier constants. Keep enforcement server-side (see
// POST /api/meals and duplicateMealAction) -- client-side checks are for UI
// affordance only.
export const FREE_TIER_MEAL_LIMIT = 42;

/** Show the "running low" warning this many meals before the cap. */
export const FREE_TIER_WARNING_THRESHOLD = FREE_TIER_MEAL_LIMIT - 7;

export const PREMIUM_PRICE_LABEL = '£4.99/month';

/**
 * True when a free-tier user already has FREE_TIER_MEAL_LIMIT meals, i.e.
 * creating another one must be refused. Premium users never hit the limit.
 */
export async function hasReachedMealLimit(
  supabase: SupabaseClient,
  userId: string,
): Promise<boolean> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_status')
    .eq('id', userId)
    .single();

  if (profile?.subscription_status === 'premium') return false;

  const { count } = await supabase
    .from('meals')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  return (count || 0) >= FREE_TIER_MEAL_LIMIT;
}

export const MEAL_LIMIT_MESSAGE = `Free plan is limited to ${FREE_TIER_MEAL_LIMIT} meals. Upgrade to premium to add more.`;

// What each plan actually includes. Keep these true: they are shown on the
// pricing and account pages.
export const FREE_FEATURES = [
  `Up to ${FREE_TIER_MEAL_LIMIT} meals`,
  'Weekly planner and saved plans',
  'Shopping lists with pantry staples',
  'Share plans with family',
  'Meal suggestions',
];

export const PREMIUM_FEATURES = [
  'Unlimited meals',
  'Import recipes from a web page',
];
