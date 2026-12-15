import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockGetSession = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { getSession: mockGetSession },
  })),
}));

vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');

import { GET } from '../route';

function makeRequest(url = 'http://localhost/api/recommendations?limit=5') {
  return {
    nextUrl: new URL(url),
  } as unknown as import('next/server').NextRequest;
}

describe('GET /api/recommendations', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns 200 [] when user is signed out', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });

    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it('strips unexpected fields (such as images) and forwards clamped limit', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'u1' }, access_token: 'tok-1' } },
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: 'rec-0',
            name: 'Pad Thai',
            reason: 'Popular',
            score: 0.9,
            sourceUserCount: 4,
            image_url: 'https://other-user-photo.jpg',
          },
          {
            id: 'rec-1',
            name: 'Ramen',
            reason: 'Popular',
            score: 0.8,
            sourceUserCount: 3,
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    global.fetch = fetchMock;

    const res = await GET(makeRequest('http://localhost/api/recommendations?limit=1'));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual([
      {
        id: 'rec-0',
        name: 'Pad Thai',
        reason: 'Popular',
        score: 0.9,
        sourceUserCount: 4,
      },
    ]);
    expect(JSON.stringify(json)).not.toContain('other-user-photo.jpg');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://test.supabase.co/functions/v1/get-user-recommendations',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ limit: 1 }),
      }),
    );
  });

  it('returns 200 [] gracefully when edge function returns non-ok or non-array', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'u1' }, access_token: 'tok-1' } },
    });

    global.fetch = vi.fn().mockResolvedValue(new Response('error', { status: 500 }));
    const resErr = await GET(makeRequest());
    expect(resErr.status).toBe(200);
    expect(await resErr.json()).toEqual([]);

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
    );
    const resObj = await GET(makeRequest());
    expect(resObj.status).toBe(200);
    expect(await resObj.json()).toEqual([]);
  });
});
