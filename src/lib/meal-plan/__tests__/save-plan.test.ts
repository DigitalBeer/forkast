import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { saveWeekPlan, type PlannedMealInput } from '../save-plan';
import { createFakeSupabase } from '../../../../tests/helpers/fake-supabase';

const week = { startDate: '2026-10-05', endDate: '2026-10-11' };
const meals: PlannedMealInput[] = [
  { meal_id: 'meal-a', planned_for_date: '2026-10-05', meal_type: 'dinner' },
];

describe('saveWeekPlan', () => {
  it('creates a plan when the week has none', async () => {
    const fake = createFakeSupabase({
      meal_plans: [{ data: null }, { data: { id: 7 } }],
      planned_meals: [{ data: [] }, { error: null }],
    });

    const result = await saveWeekPlan(fake.client as unknown as SupabaseClient, 'user-1', week, meals);

    expect(result).toEqual({ planId: 7, created: true });
    expect(fake.calls('meal_plans', 'insert')[0][0]).toEqual({
      user_id: 'user-1',
      start_date: '2026-10-05',
      end_date: '2026-10-11',
    });
    expect(fake.calls('planned_meals', 'insert')[0][0]).toEqual([
      { ...meals[0], meal_plan_id: 7 },
    ]);
    expect(fake.calls('planned_meals', 'delete')).toHaveLength(0);
  });

  it('overwrites the existing plan for the week, keeping its id', async () => {
    const fake = createFakeSupabase({
      meal_plans: [{ data: { id: 3 } }, { error: null }],
      planned_meals: [{ data: [{ id: 11 }, { id: 12 }] }, { error: null }, { error: null }],
    });

    const result = await saveWeekPlan(fake.client as unknown as SupabaseClient, 'user-1', week, meals);

    expect(result).toEqual({ planId: 3, created: false });
    expect(fake.calls('meal_plans', 'insert')).toHaveLength(0);
    expect(fake.calls('planned_meals', 'insert')[0][0]).toEqual([
      { ...meals[0], meal_plan_id: 3 },
    ]);
    // Old rows removed only after the new ones were inserted.
    expect(fake.calls('planned_meals', 'in')).toEqual([['id', [11, 12]]]);
  });

  it('leaves the old plan intact when inserting the new meals fails', async () => {
    const fake = createFakeSupabase({
      meal_plans: [{ data: { id: 3 } }, { error: null }],
      planned_meals: [{ data: [{ id: 11 }] }, { error: { message: 'boom' } }],
    });

    await expect(
      saveWeekPlan(fake.client as unknown as SupabaseClient, 'user-1', week, meals),
    ).rejects.toEqual({ message: 'boom' });
    expect(fake.calls('planned_meals', 'delete')).toHaveLength(0);
  });

  it('uses the plan another request created first (unique violation)', async () => {
    const fake = createFakeSupabase({
      meal_plans: [
        { data: null },
        { data: null, error: { code: '23505', message: 'duplicate' } },
        { data: { id: 9 } },
      ],
      planned_meals: [{ data: [] }, { error: null }],
    });

    const result = await saveWeekPlan(fake.client as unknown as SupabaseClient, 'user-1', week, meals);
    expect(result).toEqual({ planId: 9, created: false });
  });
});
