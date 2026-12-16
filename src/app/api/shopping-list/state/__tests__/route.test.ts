import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: vi.fn(() => Promise.resolve({ getAll: () => [], set: vi.fn() })),
}));

const mockSupabase = {
  auth: { getSession: vi.fn() },
  from: vi.fn(),
};

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => mockSupabase),
}));

vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-key');

import { GET, PUT, POST, PATCH, DELETE } from '../route';

function makeJsonRequest(method: string, body: unknown, url = 'http://localhost/api/shopping-list/state') {
  return {
    method,
    url,
    json: () => Promise.resolve(body),
  } as unknown as import('next/server').NextRequest;
}

function makeQueryRequest(method: string, url: string) {
  return {
    method,
    url,
  } as unknown as import('next/server').NextRequest;
}

function mockPlanOwnership(userId: string | null, planUserId: string | null = 'user-1') {
  mockSupabase.auth.getSession.mockResolvedValue({
    data: { session: userId ? { user: { id: userId } } : null },
    error: null,
  });

  if (!planUserId) {
    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
    };
  }

  return {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: { id: 10, user_id: planUserId },
          error: null,
        }),
      }),
    }),
  };
}

describe('/api/shopping-list/state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns 401 when unauthenticated', async () => {
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: null,
      });

      const res = await GET(makeQueryRequest('GET', 'http://localhost/api/shopping-list/state?mealPlanId=10'));
      expect(res.status).toBe(401);
    });

    it('returns 400 when mealPlanId is missing or invalid', async () => {
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { user: { id: 'user-1' } } },
        error: null,
      });

      const res1 = await GET(makeQueryRequest('GET', 'http://localhost/api/shopping-list/state'));
      expect(res1.status).toBe(400);

      const res2 = await GET(makeQueryRequest('GET', 'http://localhost/api/shopping-list/state?mealPlanId=abc'));
      expect(res2.status).toBe(400);
    });

    it('returns 403 when meal plan belongs to another user', async () => {
      const planChain = mockPlanOwnership('user-1', 'other-user');
      mockSupabase.from.mockReturnValueOnce(planChain);

      const res = await GET(makeQueryRequest('GET', 'http://localhost/api/shopping-list/state?mealPlanId=10'));
      expect(res.status).toBe(403);
    });

    it('returns storageUnavailable=true (HTTP 200) when table does not exist (42P01 / PGRST205)', async () => {
      const planChain = mockPlanOwnership('user-1', 'user-1');
      let call = 0;
      mockSupabase.from.mockImplementation(() => {
        call++;
        if (call === 1) return planChain;
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: null,
                error: { code: 'PGRST205', message: 'Could not find table' },
              }),
            }),
          }),
        };
      });

      const res = await GET(makeQueryRequest('GET', 'http://localhost/api/shopping-list/state?mealPlanId=10'));
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json).toEqual({ states: {}, customItems: [], storageUnavailable: true });
    });

    it('returns persisted states and custom items for owner', async () => {
      const planChain = mockPlanOwnership('user-1', 'user-1');
      let call = 0;
      mockSupabase.from.mockImplementation(() => {
        call++;
        if (call === 1) return planChain;
        if (call === 2) {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({
                  data: [
                    { item_key: 'tomatoes|', is_checked: true, have_it_override: false },
                  ],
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
                        id: 5,
                        meal_plan_id: 10,
                        name: 'paper towels',
                        quantity: 2,
                        unit: 'rolls',
                        category: 'other',
                        is_checked: false,
                        created_at: '2026-12-16T00:00:00Z',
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

      const res = await GET(makeQueryRequest('GET', 'http://localhost/api/shopping-list/state?mealPlanId=10'));
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.states).toEqual({
        'tomatoes|': { isChecked: true, haveItOverride: false },
      });
      expect(json.customItems).toEqual([
        {
          id: 5,
          mealPlanId: 10,
          name: 'paper towels',
          quantity: 2,
          unit: 'rolls',
          category: 'other',
          isChecked: false,
          createdAt: '2026-12-16T00:00:00Z',
        },
      ]);
    });
  });

  describe('PUT', () => {
    it('validates body with Zod and upserts item state', async () => {
      const planChain = mockPlanOwnership('user-1', 'user-1');

      const badRes = await PUT(
        makeJsonRequest('PUT', { mealPlanId: 10, itemKey: 'tomatoes|' }),
      );
      expect(badRes.status).toBe(400);

      const upsertMock = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { item_key: 'tomatoes|', is_checked: true, have_it_override: null },
            error: null,
          }),
        }),
      });

      let call = 0;
      mockSupabase.from.mockImplementation(() => {
        call++;
        if (call === 1) return planChain;
        return { upsert: upsertMock };
      });

      const res = await PUT(
        makeJsonRequest('PUT', { mealPlanId: 10, itemKey: 'tomatoes|', isChecked: true }),
      );
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json).toEqual({
        itemKey: 'tomatoes|',
        isChecked: true,
        haveItOverride: null,
      });
      expect(upsertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: 'user-1',
          meal_plan_id: 10,
          item_key: 'tomatoes|',
          is_checked: true,
        }),
        { onConflict: 'meal_plan_id,item_key' },
      );
    });
  });

  describe('POST', () => {
    it('adds a custom item and auto-categorizes when category is omitted', async () => {
      const planChain = mockPlanOwnership('user-1', 'user-1');
      const insertMock = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 7,
              meal_plan_id: 10,
              name: 'bananas',
              quantity: 3,
              unit: '',
              category: 'produce',
              is_checked: false,
              created_at: '2026-12-16T00:00:00Z',
            },
            error: null,
          }),
        }),
      });

      let call = 0;
      mockSupabase.from.mockImplementation(() => {
        call++;
        if (call === 1) return planChain;
        return { insert: insertMock };
      });

      const res = await POST(
        makeJsonRequest('POST', { mealPlanId: 10, name: 'bananas', quantity: 3 }),
      );
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'bananas',
          quantity: 3,
          unit: '',
          category: 'produce',
        }),
      );
      expect(json.item).toMatchObject({
        id: 7,
        name: 'bananas',
        quantity: 3,
        category: 'produce',
      });
    });
  });

  describe('PATCH', () => {
    it('updates a custom item isChecked state', async () => {
      const planChain = mockPlanOwnership('user-1', 'user-1');
      let call = 0;
      mockSupabase.from.mockImplementation(() => {
        call++;
        if (call === 1) return planChain;
        return {
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  select: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: {
                        id: 7,
                        meal_plan_id: 10,
                        name: 'bananas',
                        quantity: 3,
                        unit: '',
                        category: 'produce',
                        is_checked: true,
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      });

      const res = await PATCH(
        makeJsonRequest('PATCH', { id: 7, mealPlanId: 10, isChecked: true }),
      );
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.item.isChecked).toBe(true);
    });
  });

  describe('DELETE', () => {
    it('deletes a custom item', async () => {
      const planChain = mockPlanOwnership('user-1', 'user-1');
      let call = 0;
      mockSupabase.from.mockImplementation(() => {
        call++;
        if (call === 1) return planChain;
        return {
          delete: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null }),
              }),
            }),
          }),
        };
      });

      const res = await DELETE(
        makeQueryRequest('DELETE', 'http://localhost/api/shopping-list/state?id=7&mealPlanId=10'),
      );
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json).toEqual({ success: true });
    });
  });
});
