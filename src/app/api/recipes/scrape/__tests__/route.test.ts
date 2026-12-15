import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockRequireUser, mockScrapeRecipe } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockScrapeRecipe: vi.fn(),
}));

vi.mock('@/lib/supabase/require-user', () => ({
  requireUser: mockRequireUser,
}));

vi.mock('@/lib/scraping/recipe-scraper', async () => {
  const actual = await vi.importActual<typeof import('@/lib/scraping/recipe-scraper')>(
    '@/lib/scraping/recipe-scraper',
  );
  return {
    ...actual,
    scrapeRecipe: mockScrapeRecipe,
  };
});

import { POST } from '../route';
import { ScrapingErrorCode } from '@/lib/scraping/types';

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/recipes/scrape', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as import('next/server').NextRequest;
}

function mockProfileStatus(status: 'free' | 'premium') {
  mockRequireUser.mockResolvedValue({
    user: { id: 'user-1' },
    supabase: {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { subscription_status: status },
              error: null,
            }),
          }),
        }),
      }),
    },
  });
}

describe('POST /api/recipes/scrape', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    mockRequireUser.mockResolvedValue({ supabase: {}, user: null });

    const res = await POST(makeRequest({ url: 'https://example.com/recipe' }));
    expect(res.status).toBe(401);
    expect(mockScrapeRecipe).not.toHaveBeenCalled();
  });

  it('returns 403 for free-tier users', async () => {
    mockProfileStatus('free');

    const res = await POST(makeRequest({ url: 'https://example.com/recipe' }));
    const json = await res.json();
    expect(res.status).toBe(403);
    expect(json.code).toBe(ScrapingErrorCode.PREMIUM_REQUIRED);
    expect(mockScrapeRecipe).not.toHaveBeenCalled();
  });

  it('returns 400 when url is missing or blank', async () => {
    mockProfileStatus('premium');

    const res = await POST(makeRequest({ url: '   ' }));
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.code).toBe(ScrapingErrorCode.INVALID_URL);
  });

  it('returns 422 when scraper cannot extract a recipe', async () => {
    mockProfileStatus('premium');
    mockScrapeRecipe.mockResolvedValue({
      success: false,
      error: { code: ScrapingErrorCode.PARSING_FAILED, message: 'No recipe found' },
    });

    const res = await POST(makeRequest({ url: 'https://example.com/blog' }));
    const json = await res.json();
    expect(res.status).toBe(422);
    expect(json.code).toBe(ScrapingErrorCode.PARSING_FAILED);
  });

  it('returns 200 with scraped recipe for premium user', async () => {
    mockProfileStatus('premium');
    const recipe = {
      name: 'Garlic Pasta',
      sourceUrl: 'https://example.com/pasta',
      ingredients: ['200g pasta', '2 cloves garlic'],
      instructions: '1. Boil pasta.',
    };
    mockScrapeRecipe.mockResolvedValue({ success: true, recipe });

    const res = await POST(makeRequest({ url: 'https://example.com/pasta' }));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json).toEqual({ success: true, recipe });
  });
});
