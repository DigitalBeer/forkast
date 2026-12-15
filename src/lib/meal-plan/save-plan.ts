import type { SupabaseClient } from '@supabase/supabase-js';

export interface PlannedMealInput {
  meal_id: string;
  planned_for_date: string; // YYYY-MM-DD
  meal_type: 'breakfast' | 'lunch' | 'dinner';
}

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

async function findPlanForWeek(
  supabase: SupabaseClient,
  userId: string,
  startDate: string,
): Promise<number | null> {
  const { data, error } = await supabase
    .from('meal_plans')
    .select('id')
    .eq('user_id', userId)
    .eq('start_date', startDate)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data?.id as number | undefined) ?? null;
}

/**
 * Save a week's plan. There is one plan per user per week (unique index
 * meal_plans_user_id_start_date_key): saving a week that already has a plan
 * replaces that plan's meals rather than creating a second plan, and keeps
 * the plan id so existing share links keep working.
 *
 * New meals are inserted before the old ones are removed, so if the insert
 * fails the previous plan is left intact.
 */
export async function saveWeekPlan(
  supabase: SupabaseClient,
  userId: string,
  week: { startDate: string; endDate: string },
  plannedMeals: PlannedMealInput[],
): Promise<{ planId: number; created: boolean }> {
  let planId = await findPlanForWeek(supabase, userId, week.startDate);
  let created = false;

  if (planId === null) {
    const { data, error } = await supabase
      .from('meal_plans')
      .insert({
        user_id: userId,
        start_date: week.startDate,
        end_date: week.endDate,
      })
      .select('id')
      .single();

    if (error?.code === '23505') {
      // Another request created this week's plan first -- use that one.
      planId = await findPlanForWeek(supabase, userId, week.startDate);
      if (planId === null) throw error;
    } else if (error) {
      throw error;
    } else {
      planId = data.id as number;
      created = true;
    }
  } else {
    const { error } = await supabase
      .from('meal_plans')
      .update({ end_date: week.endDate })
      .eq('id', planId);
    if (error) throw error;
  }

  const { data: oldRows, error: oldRowsError } = await supabase
    .from('planned_meals')
    .select('id')
    .eq('meal_plan_id', planId);
  if (oldRowsError) throw oldRowsError;

  if (plannedMeals.length > 0) {
    const { error: insertError } = await supabase
      .from('planned_meals')
      .insert(plannedMeals.map(m => ({ ...m, meal_plan_id: planId })));

    if (insertError) {
      // Don't leave an empty plan behind for a week that had none.
      if (created) await supabase.from('meal_plans').delete().eq('id', planId);
      throw insertError;
    }
  }

  const oldIds = (oldRows ?? []).map(row => row.id as number);
  if (oldIds.length > 0) {
    const { error: deleteError } = await supabase
      .from('planned_meals')
      .delete()
      .in('id', oldIds);
    if (deleteError) throw deleteError;
  }

  return { planId: planId as number, created };
}
