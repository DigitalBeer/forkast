import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { stripe, STRIPE_PRICE_ID } from '@/lib/stripe';
import { logError } from '@/lib/logger';
import { createRateLimiter, rateLimitResponse } from '@/lib/rate-limit';

const checkoutLimiter = createRateLimiter({ limit: 10, windowMs: 60_000 });

export async function POST(req: NextRequest) {
  try {
    // Use getUser() (not getSession()) here: this route calls Stripe and writes
    // billing columns via getSupabaseAdmin() (which bypasses RLS), so the JWT
    // must be cryptographically verified against Supabase Auth.
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rate = checkoutLimiter.check(user.id);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSec);
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('stripe_customer_id, subscription_status')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      throw profileError;
    }

    if (profile?.subscription_status === 'premium') {
      return NextResponse.json(
        { error: 'You already have an active subscription' },
        { status: 400 },
      );
    }

    let customerId = profile?.stripe_customer_id as string | null | undefined;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { supabase_user_id: user.id },
      });
      customerId = customer.id;

      // Billing columns can only be written by the service role (see
      // migration 20261008000001_lock_down_profiles.sql).
      const { error: saveError } = await getSupabaseAdmin()
        .from('profiles')
        .upsert({ id: user.id, stripe_customer_id: customerId });
      if (saveError) throw saveError;
    }

    // Fixed base URL rather than the client-supplied Origin header.
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: STRIPE_PRICE_ID, quantity: 1 }],
      success_url: `${baseUrl}/account?success=true`,
      cancel_url: `${baseUrl}/pricing?canceled=true`,
      metadata: { supabase_user_id: user.id },
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    logError('POST /api/stripe/checkout', error);
    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 },
    );
  }
}
