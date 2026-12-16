import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createFakeSupabase } from '../../../../../../tests/helpers/fake-supabase';

const { requireUserMock, saveWeekPlanMock } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  saveWeekPlanMock: vi.fn(),
}));

vi.mock('@/lib/supabase/require-user', () => ({ requireUser: requireUserMock }));
vi.mock('@/lib/meal-plan/save-plan', () => ({ saveWeekPlan: saveWeekPlanMock }));

import { POST } from '../route';

function signedInWith(results: Parameters<typeof createFakeSupabase>[0]) {
  const fake = createFakeSupabase(results);
  requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'user-1' } });
  return fake;
}

describe('POST /api/meal-plans/seed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // Wednesday 3 January 2024, local time -> week of Monday 1 January.
    vi.setSystemTime(new Date(2024, 0, 3, 12, 0, 0));
    saveWeekPlanMock.mockResolvedValue({ planId: 101, created: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns 401 for unauthenticated users', async () => {
    requireUserMock.mockResolvedValue({ supabase: {}, user: null });
    const response = await POST();
    expect(response.status).toBe(401);
  });

  it('does not overwrite a plan that already exists for this week', async () => {
    signedInWith({ meal_plans: [{ data: { id: 55 } }] });

    const response = await POST();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({ success: true, planId: 55, existing: true });
    expect(saveWeekPlanMock).not.toHaveBeenCalled();
  });

  it('skips creating an empty plan when the user has no meals', async () => {
    signedInWith({ meal_plans: [{ data: null }], meals: [{ data: [] }] });

    const response = await POST();
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json).toEqual({ success: true, skipped: true, reason: 'no_meals' });
    expect(saveWeekPlanMock).not.toHaveBeenCalled();
  });

  it('fills each day from the matching meal-type pool', async () => {
    signedInWith({
      meal_plans: [{ data: null }],
      meals: [
        {
          data: [
            { id: 'b1', name: 'Oatmeal', meal_type: 'Breakfast' },
            { id: 'd1', name: 'Pasta', meal_type: 'Dinner' },
            { id: 'd2', name: 'Curry', meal_type: 'Dinner' },
          ],
        },
      ],
    });

    await POST();

    const planned = saveWeekPlanMock.mock.calls[0][3] as Array<{
      meal_id: string;
      planned_for_date: string;
      meal_type: string;
    }>;
    expect(planned).toHaveLength(14); // 7 breakfasts + 7 dinners, no lunches
    expect(planned.filter(p => p.meal_type === 'lunch')).toHaveLength(0);
    expect(planned[0]).toEqual({
      meal_id: 'b1',
      planned_for_date: '2024-01-01',
      meal_type: 'breakfast',
    });
    expect(planned.find(p => p.planned_for_date === '2024-01-02' && p.meal_type === 'dinner')?.meal_id)
      .toBe('d2');
  });

  it('returns 500 when meal fetch fails', async () => {
    signedInWith({ meal_plans: [{ data: null }], meals: [{ error: { message: 'db' } }] });
    const response = await POST();
    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe('Failed to fetch meals');
  });

  it('returns 500 when saving the plan fails', async () => {
    signedInWith({
      meal_plans: [{ data: null }],
      meals: [{ data: [{ id: 'd1', name: 'Pasta', meal_type: 'Dinner' }] }],
    });
    saveWeekPlanMock.mockRejectedValue({ message: 'insert failed' });
    const response = await POST();
    expect(response.status).toBe(500);
  });
});
