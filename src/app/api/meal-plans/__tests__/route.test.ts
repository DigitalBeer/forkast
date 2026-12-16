import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createFakeSupabase } from '../../../../../tests/helpers/fake-supabase';

const { requireUserMock, saveWeekPlanMock } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  saveWeekPlanMock: vi.fn(),
}));

vi.mock('@/lib/supabase/require-user', () => ({ requireUser: requireUserMock }));
vi.mock('@/lib/meal-plan/save-plan', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/meal-plan/save-plan')>()),
  saveWeekPlan: saveWeekPlanMock,
}));

import { GET, POST } from '../route';

function signedInWith(results: Parameters<typeof createFakeSupabase>[0]) {
  const fake = createFakeSupabase(results);
  requireUserMock.mockResolvedValue({ supabase: fake.client, user: { id: 'user-1' } });
  return fake;
}

function post(body: unknown) {
  const req = new Request('http://localhost/api/meal-plans', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return POST(req as unknown as import('next/server').NextRequest);
}

const week = { startDate: '2024-01-01', endDate: '2024-01-07' };

describe('POST /api/meal-plans', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveWeekPlanMock.mockResolvedValue({ planId: 1, created: true });
  });

  it('returns 401 for unauthenticated users', async () => {
    requireUserMock.mockResolvedValue({ supabase: {}, user: null });
    const response = await post({ ...week, meals: {} });
    expect(response.status).toBe(401);
  });

  it('returns 400 for malformed dates', async () => {
    signedInWith({});
    const response = await post({ startDate: 'next week', endDate: '2024-01-07', meals: {} });
    expect(response.status).toBe(400);
    expect(saveWeekPlanMock).not.toHaveBeenCalled();
  });

  it('returns 201 when a new week is saved (empty plan allowed)', async () => {
    signedInWith({});
    const response = await post({ ...week, meals: {} });
    expect(response.status).toBe(201);
    expect(saveWeekPlanMock).toHaveBeenCalledWith(expect.anything(), 'user-1', week, []);
  });

  it('returns 200 when an existing week is overwritten', async () => {
    signedInWith({});
    saveWeekPlanMock.mockResolvedValue({ planId: 4, created: false });
    const response = await post({ ...week, meals: {} });
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.mealPlanId).toBe(4);
  });

  it('saves owned meals, deduplicating ids for the ownership check', async () => {
    const fake = signedInWith({ meals: [{ data: [{ id: 'meal-1' }] }] });

    const response = await post({
      ...week,
      meals: {
        '2024-01-01': { breakfast: { id: 'meal-1', name: 'Oats' } },
        '2024-01-02': { breakfast: { id: 'meal-1', name: 'Oats' } },
      },
    });

    expect(response.status).toBe(201);
    expect(fake.calls('meals', 'in')).toEqual([['id', ['meal-1']]]);
    expect(saveWeekPlanMock.mock.calls[0][3]).toEqual([
      { meal_id: 'meal-1', planned_for_date: '2024-01-01', meal_type: 'breakfast' },
      { meal_id: 'meal-1', planned_for_date: '2024-01-02', meal_type: 'breakfast' },
    ]);
  });

  it('returns 403 listing meals the user does not own, and saves nothing', async () => {
    signedInWith({ meals: [{ data: [{ id: 'meal-1' }] }] });

    const response = await post({
      ...week,
      meals: {
        '2024-01-01': {
          breakfast: { id: 'meal-1', name: 'Oats' },
          dinner: { id: 'foreign-meal', name: 'Stolen' },
        },
      },
    });
    const json = await response.json();

    expect(response.status).toBe(403);
    expect(json.invalidMealIds).toEqual(['foreign-meal']);
    expect(saveWeekPlanMock).not.toHaveBeenCalled();
  });

  it('returns 500 with a generic message when saving fails', async () => {
    signedInWith({});
    saveWeekPlanMock.mockRejectedValue({ message: 'relation "x" does not exist' });
    const response = await post({ ...week, meals: {} });
    const json = await response.json();
    expect(response.status).toBe(500);
    expect(json.error).toBe('Failed to save meal plan');
  });
});

function get(url = 'http://localhost/api/meal-plans') {
  const req = { nextUrl: new URL(url) } as unknown as import('next/server').NextRequest;
  return GET(req);
}

describe('GET /api/meal-plans', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // Wednesday 2024-01-10
    vi.setSystemTime(new Date(2024, 0, 10, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('prefers the plan covering today over newer plans for future weeks', async () => {
    const fake = signedInWith({
      meal_plans: [
        { data: { id: 10, start_date: '2024-01-08', end_date: '2024-01-14' } },
      ],
      planned_meals: [{ data: [] }],
    });

    const res = await get();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.id).toBe('10');
    expect(fake.calls('meal_plans', 'lte')).toEqual([['start_date', '2024-01-10']]);
    expect(fake.calls('meal_plans', 'gte')).toEqual([['end_date', '2024-01-10']]);
  });

  it('falls back to nearest upcoming plan when no plan covers today', async () => {
    const fake = signedInWith({
      meal_plans: [
        { data: null },
        { data: { id: 22, start_date: '2024-01-15', end_date: '2024-01-21' } },
      ],
      planned_meals: [{ data: [] }],
    });

    const res = await get();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.id).toBe('22');
    expect(fake.calls('meal_plans', 'gt')).toEqual([['start_date', '2024-01-10']]);
  });

  it('falls back to most recent past plan when neither current nor upcoming exist', async () => {
    const fake = signedInWith({
      meal_plans: [
        { data: null },
        { data: null },
        { data: { id: 5, start_date: '2024-01-01', end_date: '2024-01-07' } },
      ],
      planned_meals: [{ data: [] }],
    });

    const res = await get();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.id).toBe('5');
    expect(fake.calls('meal_plans', 'lt')).toEqual([['start_date', '2024-01-10']]);
  });

  it('looks up exact weekStart when provided', async () => {
    const fake = signedInWith({
      meal_plans: [
        { data: { id: 33, start_date: '2024-02-05', end_date: '2024-02-11' } },
      ],
      planned_meals: [{ data: [] }],
    });

    const res = await get('http://localhost/api/meal-plans?weekStart=2024-02-05');
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.id).toBe('33');
    expect(fake.calls('meal_plans', 'eq')).toContainEqual(['start_date', '2024-02-05']);
  });
});
