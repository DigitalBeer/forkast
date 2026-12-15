import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/require-user';
import { scrapeRecipe, ScrapingErrorCode, ScrapingErrorMessages } from '@/lib/scraping/recipe-scraper';
import { logError } from '@/lib/logger';
import { createRateLimiter, rateLimitResponse } from '@/lib/rate-limit';
import { parseJsonBody, scrapeRecipeSchema } from '@/lib/validation/api';

const scrapeLimiter = createRateLimiter({ limit: 10, windowMs: 60_000 });

/**
 * POST /api/recipes/scrape
 * Scrapes recipe data from a URL (Premium feature)
 */
export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rate = scrapeLimiter.check(user.id);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSec);
    }

    // Check premium subscription status
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_status')
      .eq('id', user.id)
      .single();

    const isPremium = profile?.subscription_status === 'premium';

    if (!isPremium) {
      return NextResponse.json(
        {
          error: ScrapingErrorMessages[ScrapingErrorCode.PREMIUM_REQUIRED],
          code: ScrapingErrorCode.PREMIUM_REQUIRED,
        },
        { status: 403 }
      );
    }

    // Parse request body
    const parsed = await parseJsonBody(req, scrapeRecipeSchema);
    if (!parsed.ok) {
      return NextResponse.json(
        {
          error: ScrapingErrorMessages[ScrapingErrorCode.INVALID_URL],
          code: ScrapingErrorCode.INVALID_URL,
        },
        { status: 400 }
      );
    }
    const { url } = parsed.data;

    // Scrape the recipe
    const result = await scrapeRecipe(url);

    if (!result.success || !result.recipe) {
      const errorCode = result.error?.code || ScrapingErrorCode.PARSING_FAILED;
      return NextResponse.json(
        {
          error: result.error?.message || ScrapingErrorMessages[errorCode],
          code: errorCode,
        },
        { status: 422 }
      );
    }

    // Return the scraped recipe data
    return NextResponse.json(
      {
        success: true,
        recipe: result.recipe,
      },
      { status: 200 }
    );
  } catch (error) {
    logError('Error in POST /api/recipes/scrape', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        code: ScrapingErrorCode.NETWORK_ERROR,
      },
      { status: 500 }
    );
  }
}
