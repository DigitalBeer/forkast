import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock next/headers before any imports that use it
vi.mock('next/headers', () => ({
  cookies: vi.fn(() => Promise.resolve({ getAll: () => [], set: vi.fn() })),
}));

// Mock @supabase/ssr
const mockSupabase = {
  auth: { getSession: vi.fn() },
  from: vi.fn(),
};
vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => mockSupabase),
}));

// Mock environment
vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-key');

import { GET, POST, PATCH } from '../route';

function mockSelectChain(
  data: unknown,
  error: null | { code?: string; message: string },
) {
  return {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        order: vi.fn().mockResolvedValue({ data, error }),
      }),
    }),
  };
}

const MEAL_ID = '11111111-1111-4111-8111-111111111111';

// update().eq('id').eq('user_id').select().maybeSingle() -- the edit path.
function mockEditChain(
  data: unknown,
  error: null | { code?: string; message: string } = null,
) {
  return {
    insert: vi.fn(),
    update: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data, error }),
          }),
        }),
      }),
    }),
  };
}

function mockProfileChain(data: unknown, error: null | { message: string } = null) {
  return {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data, error }),
      }),
    }),
  };
}

// Combined chain for the `meals` table on the create path: supports both the
// free-tier count check (`select().eq()`) and the write (`insert().select().single()`).
function mockMealsCreateChain({
  count = 0,
  upsertData,
  upsertError = null,
}: {
  count?: number;
  upsertData?: unknown;
  upsertError?: null | { code?: string; message: string };
}) {
  return {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ count, error: null }),
    }),
    insert: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: upsertData, error: upsertError }),
      }),
    }),
  };
}

function mockFromByTable(
  chains: Record<string, unknown>,
  fallback: unknown,
) {
  return (table: string) => chains[table] ?? fallback;
}

describe('GET /api/meals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 for unauthenticated users', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    const response = await GET();
    const json = await response.json();
    expect(response.status).toBe(401);
    expect(json.error).toBe('Unauthorized');
  });

  it('returns meals for authenticated users', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const mealsData = [
      {
        id: 1,
        name: 'Pasta',
        tags: ['vegan'],
        source_url: 'https://example.com',
      },
    ];
    mockSupabase.from.mockReturnValue(mockSelectChain(mealsData, null));

    const response = await GET();
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json).toHaveLength(1);
    expect(json[0].name).toBe('Pasta');
    expect(json[0].tags).toEqual(['vegan']);
    expect(json[0].sourceUrl).toBe('https://example.com');
  });

  it('returns 500 on database error', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi
            .fn()
            .mockResolvedValue({ data: null, error: { message: 'db error' } }),
        }),
      }),
    });

    const response = await GET();
    expect(response.status).toBe(500);
  });
});

describe('POST /api/meals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 for unauthenticated users', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test Meal' }),
    });
    // Cast to NextRequest-like
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(401);
  });

  it('returns 400 when name is empty', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ name: '' }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error).toBe('Name is required');
  });

  it('creates a meal successfully', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const returnedMeal = {
      id: 42,
      name: 'Test Meal',
      tags: ['vegan'],
      source_url: null,
    };
    mockSupabase.from.mockImplementation(
      mockFromByTable(
        { profiles: mockProfileChain({ subscription_status: 'free' }) },
        mockMealsCreateChain({ count: 5, upsertData: returnedMeal }),
      ),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test Meal', tags: ['vegan'] }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.name).toBe('Test Meal');
    expect(json.id).toBe('42');
    expect(json.tags).toEqual(['vegan']);
  });

  it('returns 500 on insert error', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    mockSupabase.from.mockImplementation(
      mockFromByTable(
        { profiles: mockProfileChain({ subscription_status: 'free' }) },
        mockMealsCreateChain({
          count: 5,
          upsertError: { code: '23505', message: 'duplicate key' },
        }),
      ),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test Meal' }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(500);
  });

  it('returns 403 when a free-tier user has reached the meal limit', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    mockSupabase.from.mockImplementation(
      mockFromByTable(
        { profiles: mockProfileChain({ subscription_status: 'free' }) },
        mockMealsCreateChain({ count: 42 }),
      ),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ name: 'One Too Many' }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    const json = await response.json();
    expect(response.status).toBe(403);
    expect(json.code).toBe('MEAL_LIMIT_REACHED');
  });

  it('does not enforce the meal limit for premium users', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const returnedMeal = {
      id: 43,
      name: 'Premium Meal',
      tags: [],
      source_url: null,
    };
    mockSupabase.from.mockImplementation(
      mockFromByTable(
        { profiles: mockProfileChain({ subscription_status: 'premium' }) },
        mockMealsCreateChain({ count: 100, upsertData: returnedMeal }),
      ),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ name: 'Premium Meal' }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(200);
  });

  it('does not check the meal limit when editing an existing meal', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const returnedMeal = {
      id: 42,
      name: 'Edited Meal',
      tags: [],
      source_url: null,
    };
    const profileChain = mockProfileChain({ subscription_status: 'free' });
    const editChain = mockEditChain(returnedMeal);
    mockSupabase.from.mockImplementation(
      mockFromByTable({ profiles: profileChain }, editChain),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ id: MEAL_ID, name: 'Edited Meal' }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(200);
    // profiles should never be queried on the edit path
    expect(profileChain.select).not.toHaveBeenCalled();
    expect(editChain.insert).not.toHaveBeenCalled();
  });

  it('returns 404 (and never inserts) when editing a meal the user does not own', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const editChain = mockEditChain(null);
    mockSupabase.from.mockImplementation(
      mockFromByTable({ profiles: mockProfileChain({ subscription_status: 'free' }) }, editChain),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ id: MEAL_ID, name: 'Sneaky' }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(404);
    expect(editChain.insert).not.toHaveBeenCalled();
  });

  it('returns 400 for a malformed meal id', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ id: '999999', name: 'Sneaky' }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(400);
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it('stores ingredients as an array and drops non-http source URLs', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const chain = mockMealsCreateChain({ count: 0, upsertData: { id: MEAL_ID, name: 'X' } });
    mockSupabase.from.mockImplementation(
      mockFromByTable({ profiles: mockProfileChain({ subscription_status: 'free' }) }, chain),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({
        name: 'X',
        ingredients: [{ name: 'Eggs', quantity: 2, unit: '' }],
        sourceUrl: 'javascript://%0aalert(1)',
      }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(200);
    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.ingredients).toEqual([{ name: 'Eggs', quantity: 2, unit: '' }]);
    expect(inserted.source_url).toBeNull();
    expect(inserted).not.toHaveProperty('prep_time_minutes');
    expect(inserted).not.toHaveProperty('cook_time_minutes');
    expect(inserted).not.toHaveProperty('servings');
  });

  it('persists prep_time_minutes, cook_time_minutes, and servings when provided', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const returnedMeal = {
      id: MEAL_ID,
      name: 'Roast Chicken',
      tags: [],
      source_url: null,
      prep_time_minutes: 15,
      cook_time_minutes: 60,
      servings: 4,
    };
    const chain = mockMealsCreateChain({ count: 0, upsertData: returnedMeal });
    mockSupabase.from.mockImplementation(
      mockFromByTable({ profiles: mockProfileChain({ subscription_status: 'free' }) }, chain),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Roast Chicken',
        prep_time_minutes: 15,
        cook_time_minutes: 60,
        servings: 4,
      }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    const json = await response.json();
    expect(response.status).toBe(200);
    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.prep_time_minutes).toBe(15);
    expect(inserted.cook_time_minutes).toBe(60);
    expect(inserted.servings).toBe(4);
    expect(json.prep_time_minutes).toBe(15);
    expect(json.cook_time_minutes).toBe(60);
    expect(json.servings).toBe(4);
  });

  it('returns 400 on invalid recipe metadata numbers', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const req = new Request('http://localhost/api/meals', {
      method: 'POST',
      body: JSON.stringify({ name: 'Bad Servings', servings: 0 }),
    });
    const response = await POST(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(400);
  });
});

function mockUpdateChain(data: unknown, error: null | { message: string }) {
  return {
    update: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data, error }),
          }),
        }),
      }),
    }),
  };
}

describe('PATCH /api/meals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 for unauthenticated users', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    const req = new Request('http://localhost/api/meals', {
      method: 'PATCH',
      body: JSON.stringify({ id: MEAL_ID, image_url: null }),
    });
    const response = await PATCH(
      req as unknown as import('next/server').NextRequest,
    );
    const json = await response.json();
    expect(response.status).toBe(401);
    expect(json.error).toBe('Unauthorized');
  });

  it('returns 400 when meal id is missing', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const req = new Request('http://localhost/api/meals', {
      method: 'PATCH',
      body: JSON.stringify({ image_url: null }),
    });
    const response = await PATCH(
      req as unknown as import('next/server').NextRequest,
    );
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error).toBe('Meal ID is required');
  });

  it('updates image_url to null successfully', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const updatedMeal = {
      id: MEAL_ID,
      name: 'Pasta',
      image_url: null,
      tags: [],
      source_url: null,
    };
    mockSupabase.from.mockReturnValue(mockUpdateChain(updatedMeal, null));

    const req = new Request('http://localhost/api/meals', {
      method: 'PATCH',
      body: JSON.stringify({ id: MEAL_ID, image_url: null }),
    });
    const response = await PATCH(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.image_url).toBeNull();
    expect(json.id).toBe(MEAL_ID);
  });

  it('returns 500 on database update error', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    mockSupabase.from.mockReturnValue(
      mockUpdateChain(null, { message: 'update failed' }),
    );

    const req = new Request('http://localhost/api/meals', {
      method: 'PATCH',
      body: JSON.stringify({ id: MEAL_ID, image_url: null }),
    });
    const response = await PATCH(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(500);
  });

  it('omits name from body to avoid stale-overwrite race', async () => {
    // Verify that the PATCH handler does not require name
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const updatedMeal = {
      id: MEAL_ID,
      name: 'Pasta',
      image_url: null,
      tags: [],
      source_url: null,
    };
    const mockFrom = mockUpdateChain(updatedMeal, null);
    mockSupabase.from.mockReturnValue(mockFrom);

    const req = new Request('http://localhost/api/meals', {
      method: 'PATCH',
      // Only id and image_url — no name
      body: JSON.stringify({ id: MEAL_ID, image_url: null }),
    });
    const response = await PATCH(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(200);

    // Verify update was called with only image_url (no name)
    const updateCalls = mockFrom.update.mock.calls;
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0][0]).toEqual({ image_url: null });
  });

  it('updates and clears prep_time_minutes, cook_time_minutes, and servings', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const updatedMeal = {
      id: MEAL_ID,
      name: 'Pasta',
      tags: [],
      source_url: null,
      prep_time_minutes: 10,
      cook_time_minutes: null,
      servings: 2,
    };
    const mockFrom = mockUpdateChain(updatedMeal, null);
    mockSupabase.from.mockReturnValue(mockFrom);

    const req = new Request('http://localhost/api/meals', {
      method: 'PATCH',
      body: JSON.stringify({
        id: MEAL_ID,
        prep_time_minutes: 10,
        cook_time_minutes: null,
        servings: 2,
      }),
    });
    const response = await PATCH(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(200);
    expect(mockFrom.update).toHaveBeenCalledWith({
      prep_time_minutes: 10,
      cook_time_minutes: null,
      servings: 2,
    });

    const json = await response.json();
    expect(json.prep_time_minutes).toBe(10);
    expect(json.cook_time_minutes).toBeUndefined();
    expect(json.servings).toBe(2);
  });

  it('returns 400 when PATCH receives invalid metadata values', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    });

    const req = new Request('http://localhost/api/meals', {
      method: 'PATCH',
      body: JSON.stringify({ id: MEAL_ID, prep_time_minutes: -5 }),
    });
    const response = await PATCH(
      req as unknown as import('next/server').NextRequest,
    );
    expect(response.status).toBe(400);
  });
});
