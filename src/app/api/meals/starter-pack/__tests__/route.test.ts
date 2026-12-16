import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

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

import { POST } from '../route';
import { FREE_TIER_MEAL_LIMIT, MEAL_LIMIT_MESSAGE } from '@/lib/subscription';
import { STARTER_MEALS } from '@/lib/data/starter-meals';

function makeRequest(body: unknown) {
  return new NextRequest('http://localhost/api/meals/starter-pack', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function mockTables({
  existingMeals = [],
  existingError = null,
  subscriptionStatus = 'free',
  profileError = null,
  insertResult = null,
  insertError = null,
}: {
  existingMeals?: Array<{ name: string }>;
  existingError?: null | { message: string };
  subscriptionStatus?: string;
  profileError?: null | { message: string };
  insertResult?: unknown[] | null;
  insertError?: null | { message: string };
} = {}) {
  const insertSelectMock = vi.fn().mockResolvedValue({
    data: insertResult,
    error: insertError,
  });
  const insertMock = vi.fn().mockReturnValue({
    select: insertSelectMock,
  });

  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'meals') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({
            data: existingError ? null : existingMeals,
            error: existingError,
          }),
        }),
        insert: insertMock,
      };
    }
    if (table === 'profiles') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: profileError ? null : { subscription_status: subscriptionStatus },
              error: profileError,
            }),
          }),
        }),
      };
    }
    return {};
  });

  return { insertMock };
}

describe('POST /api/meals/starter-pack', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });
  });

  it('returns 401 when unauthenticated', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    const res = await POST(makeRequest({ starterIds: [STARTER_MEALS[0].id] }));
    expect(res.status).toBe(401);
  });

  it('returns 400 on invalid JSON, empty starterIds, unknown IDs, or > 42 IDs', async () => {
    const badJson = await POST(makeRequest('{not-json'));
    expect(badJson.status).toBe(400);

    const empty = await POST(makeRequest({ starterIds: [] }));
    expect(empty.status).toBe(400);

    const unknown = await POST(makeRequest({ starterIds: ['does-not-exist'] }));
    expect(unknown.status).toBe(400);

    const tooMany = await POST(
      makeRequest({
        starterIds: Array.from({ length: FREE_TIER_MEAL_LIMIT + 1 }, (_, i) => `id-${i}`),
      }),
    );
    expect(tooMany.status).toBe(400);
  });

  it('dedupes starterIds, skips existing meals case-insensitively, and returns 201', async () => {
    const mealA = STARTER_MEALS[0];
    const mealB = STARTER_MEALS[1];
    const { insertMock } = mockTables({
      existingMeals: [{ name: mealA.name.toUpperCase() }],
      insertResult: [
        {
          id: 'meal-uuid-1',
          user_id: 'user-1',
          name: mealB.name,
          meal_type: mealB.meal_type,
          description: mealB.description,
          ingredients: mealB.ingredients,
          instructions: mealB.instructions,
          tags: mealB.tags,
        },
      ],
    });

    const res = await POST(makeRequest({ starterIds: [mealA.id, mealB.id, mealB.id] }));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.createdCount).toBe(1);
    expect(json.skippedCount).toBe(1);
    expect(json.meals).toHaveLength(1);
    expect(json.meals[0].id).toBe('meal-uuid-1');
    expect(json.meals[0].ingredients).toEqual(mealB.ingredients);

    expect(insertMock).toHaveBeenCalledTimes(1);
    const insertedRows = insertMock.mock.calls[0][0];
    expect(insertedRows).toHaveLength(1);
    expect(insertedRows[0]).toMatchObject({
      user_id: 'user-1',
      name: mealB.name,
      meal_type: mealB.meal_type,
      ingredients: mealB.ingredients,
      tags: mealB.tags,
    });
  });

  it('returns 201 with createdCount=0 and skips insert when all selected meals already exist', async () => {
    const mealA = STARTER_MEALS[0];
    const { insertMock } = mockTables({
      existingMeals: [{ name: mealA.name }],
    });

    const res = await POST(makeRequest({ starterIds: [mealA.id] }));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json).toEqual({ createdCount: 0, skippedCount: 1, meals: [] });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it('returns 403 MEAL_LIMIT_REACHED when non-premium user would exceed FREE_TIER_MEAL_LIMIT', async () => {
    const existingMeals = Array.from({ length: FREE_TIER_MEAL_LIMIT - 1 }, (_, i) => ({
      name: `Existing Meal ${i}`,
    }));
    const { insertMock } = mockTables({
      existingMeals,
      subscriptionStatus: 'free',
    });

    const res = await POST(
      makeRequest({ starterIds: [STARTER_MEALS[0].id, STARTER_MEALS[1].id] }),
    );
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json).toEqual({ error: MEAL_LIMIT_MESSAGE, code: 'MEAL_LIMIT_REACHED' });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it('allows non-premium user when existingCount + toInsert.length equals FREE_TIER_MEAL_LIMIT', async () => {
    const mealA = STARTER_MEALS[0];
    const existingMeals = Array.from({ length: FREE_TIER_MEAL_LIMIT - 1 }, (_, i) => ({
      name: `Existing Meal ${i}`,
    }));
    mockTables({
      existingMeals,
      subscriptionStatus: 'free',
      insertResult: [
        {
          id: 'meal-42',
          name: mealA.name,
          meal_type: mealA.meal_type,
          ingredients: mealA.ingredients,
          tags: mealA.tags,
        },
      ],
    });

    const res = await POST(makeRequest({ starterIds: [mealA.id] }));
    expect(res.status).toBe(201);
  });

  it('allows premium users to exceed FREE_TIER_MEAL_LIMIT', async () => {
    const mealA = STARTER_MEALS[0];
    const existingMeals = Array.from({ length: FREE_TIER_MEAL_LIMIT }, (_, i) => ({
      name: `Existing Meal ${i}`,
    }));
    mockTables({
      existingMeals,
      subscriptionStatus: 'premium',
      insertResult: [
        {
          id: 'meal-43',
          name: mealA.name,
          meal_type: mealA.meal_type,
          ingredients: mealA.ingredients,
          tags: mealA.tags,
        },
      ],
    });

    const res = await POST(makeRequest({ starterIds: [mealA.id] }));
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.createdCount).toBe(1);
  });

  it('returns 500 when database insert fails', async () => {
    mockTables({
      existingMeals: [],
      insertError: { message: 'insert failed' },
    });

    const res = await POST(makeRequest({ starterIds: [STARTER_MEALS[0].id] }));
    expect(res.status).toBe(500);
  });
});
