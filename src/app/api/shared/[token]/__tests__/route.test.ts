import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockSupabaseAdmin } = vi.hoisted(() => ({
  mockSupabaseAdmin: { from: vi.fn() },
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => mockSupabaseAdmin),
}));

import { GET } from '../route';

const VALID_TOKEN = '11111111-2222-3333-4444-555555555555';

function makeRequest() {
  return new Request(`http://localhost/api/shared/${VALID_TOKEN}`) as unknown as import('next/server').NextRequest;
}

describe('GET /api/shared/[token]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 404 without querying DB for non-UUID tokens', async () => {
    const res = await GET(makeRequest(), { params: { token: 'not-a-uuid' } });
    expect(res.status).toBe(404);
    expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
  });

  it('returns 410 when share has expired', async () => {
    mockSupabaseAdmin.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 1,
              meal_plan_id: 10,
              include_details: false,
              expires_at: '2020-01-01T00:00:00.000Z',
              created_at: '2019-12-01T00:00:00.000Z',
              created_by: 'owner-1',
              meal_plans: {
                id: 10,
                user_id: 'owner-1',
                start_date: '2020-01-06',
                end_date: '2020-01-12',
                created_at: '2019-12-01T00:00:00.000Z',
              },
            },
            error: null,
          }),
        }),
      }),
    });

    const res = await GET(makeRequest(), { params: { token: VALID_TOKEN } });
    expect(res.status).toBe(410);
  });

  it('returns 404 when meal_plan owner does not match share creator (cross-tenant guard)', async () => {
    mockSupabaseAdmin.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 1,
              meal_plan_id: 99,
              include_details: true,
              expires_at: null,
              created_at: '2026-01-01T00:00:00.000Z',
              created_by: 'attacker-1',
              meal_plans: {
                id: 99,
                user_id: 'victim-2',
                start_date: '2026-01-05',
                end_date: '2026-01-11',
                created_at: '2026-01-01T00:00:00.000Z',
              },
            },
            error: null,
          }),
        }),
      }),
    });

    const res = await GET(makeRequest(), { params: { token: VALID_TOKEN } });
    expect(res.status).toBe(404);
    // Must stop before querying planned_meals
    expect(mockSupabaseAdmin.from).toHaveBeenCalledTimes(1);
  });

  it('returns sanitized meal plan with parsed ingredients when include_details is true', async () => {
    let call = 0;
    mockSupabaseAdmin.from.mockImplementation(() => {
      call++;
      if (call === 1) {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 1,
                  meal_plan_id: 10,
                  include_details: true,
                  expires_at: null,
                  created_at: '2026-01-01T00:00:00.000Z',
                  created_by: 'owner-1',
                  meal_plans: {
                    id: 10,
                    user_id: 'owner-1',
                    start_date: '2026-01-05',
                    end_date: '2026-01-11',
                    created_at: '2026-01-01T00:00:00.000Z',
                  },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 100,
                      planned_for_date: '2026-01-05',
                      meal_type: 'dinner',
                      meals: {
                        id: 'meal-uuid-1',
                        user_id: 'owner-1',
                        name: 'Pasta',
                        description: 'Quick dinner',
                        ingredients: JSON.stringify([{ name: 'pasta', quantity: 200, unit: 'g' }]),
                        instructions: 'Boil water',
                        tags: ['italian'],
                      },
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      };
    });

    const res = await GET(makeRequest(), { params: { token: VALID_TOKEN } });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.mealPlan).toMatchObject({
      id: 10,
      weekStartDate: '2026-01-05',
      includeDetails: true,
    });
    expect(json.meals['2026-01-05'].dinner).toMatchObject({
      id: 'meal-uuid-1',
      name: 'Pasta',
      ingredients: [{ name: 'pasta', quantity: 200, unit: 'g' }],
      instructions: 'Boil water',
    });
  });
});
