import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createFakeSupabase } from '../../../../../../../tests/helpers/fake-supabase';

const { requireUserMock } = vi.hoisted(() => ({ requireUserMock: vi.fn() }));
vi.mock('@/lib/supabase/require-user', () => ({ requireUser: requireUserMock }));

import { PUT } from '../route';

const MEAL_UUID = '11111111-2222-4333-8444-555555555555';

function makeRequest(body?: unknown) {
  return new Request(`http://localhost/api/meals/${MEAL_UUID}/prepare`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }) as unknown as import('next/server').NextRequest;
}

describe('PUT /api/meals/[id]/prepare', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns 400 for an invalid meal UUID', async () => {
    const res = await PUT(makeRequest({}), { params: { id: 'not-a-uuid' } });
    expect(res.status).toBe(400);
    expect(requireUserMock).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid date', async () => {
    const res = await PUT(makeRequest({ date: 'not-a-date' }), {
      params: { id: MEAL_UUID },
    });
    expect(res.status).toBe(400);
  });

  it('returns 401 when unauthenticated', async () => {
    requireUserMock.mockResolvedValue({ supabase: {}, user: null });
    const res = await PUT(makeRequest({}), { params: { id: MEAL_UUID } });
    expect(res.status).toBe(401);
  });

  it('uses mark_meal_cooked RPC and forwards details as p_additional_data', async () => {
    const updatedMeal = { id: MEAL_UUID, name: 'Pasta', usage_count: 4 };
    const fake = createFakeSupabase(
      {},
      { mark_meal_cooked: [{ data: [updatedMeal] }] },
    );
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const res = await PUT(
      makeRequest({ details: { date: '2026-10-05', mealType: 'Dinner', source: 'meal-plan' } }),
      { params: { id: MEAL_UUID } },
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ success: true, data: updatedMeal });
    expect(fake.rpcCalls('mark_meal_cooked')).toEqual([
      [
        {
          p_meal_id: MEAL_UUID,
          p_prepared_at: expect.any(String),
          p_additional_data: { date: '2026-10-05', mealType: 'Dinner', source: 'meal-plan' },
        },
      ],
    ]);
    expect(fake.calls('meals', 'update')).toHaveLength(0);
  });

  it('returns 404 when mark_meal_cooked raises P0002', async () => {
    const fake = createFakeSupabase(
      {},
      { mark_meal_cooked: [{ error: { code: 'P0002', message: 'meal not found' } }] },
    );
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const res = await PUT(makeRequest({}), { params: { id: MEAL_UUID } });
    expect(res.status).toBe(404);
  });

  it('falls back to meals update + meal_history insert when RPC is missing', async () => {
    const updatedMeal = { id: MEAL_UUID, name: 'Pasta', usage_count: 2 };
    const fake = createFakeSupabase(
      {
        meals: [{ data: { usage_count: 1 } }, { data: updatedMeal }],
        meal_history: [{ error: null }],
      },
      { mark_meal_cooked: [{ error: { code: 'PGRST202', message: 'missing' } }] },
    );
    requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'u1' } });

    const res = await PUT(
      makeRequest({ details: { source: 'meal-detail' } }),
      { params: { id: MEAL_UUID } },
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ success: true, data: updatedMeal });
    expect(fake.calls('meals', 'update')[0][0]).toMatchObject({ usage_count: 2 });
    expect(fake.calls('meal_history', 'insert')[0][0]).toEqual({
      user_id: 'u1',
      meal_id: MEAL_UUID,
      action_type: 'cooked',
      additional_data: { source: 'meal-detail' },
    });
  });
});
