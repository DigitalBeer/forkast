import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { stripe, STRIPE_WEBHOOK_SECRET } from '@/lib/stripe';
import Stripe from 'stripe';
import { logError, logWarn } from '@/lib/logger';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Stripe statuses that keep premium access. `past_due` keeps access while
// Stripe retries the payment; it moves to `canceled`/`unpaid` if that fails.
const PREMIUM_STATUSES: Stripe.Subscription.Status[] = [
  'active',
  'trialing',
  'past_due',
];

type SupabaseAdmin = ReturnType<typeof getSupabaseAdmin>;

async function findProfileIdByCustomer(
  supabaseAdmin: SupabaseAdmin,
  customerId: string,
): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('stripe_customer_id', customerId)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

async function updateProfile(
  supabaseAdmin: SupabaseAdmin,
  profileId: string,
  updates: Record<string, unknown>,
) {
  // Upsert, not update: an update on a missing profile row matches nothing
  // and "succeeds", which silently left paying users on the free plan.
  const { error } = await supabaseAdmin
    .from('profiles')
    .upsert({ id: profileId, ...updates });
  if (error) throw error;
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  const signature = headers().get('stripe-signature');

  if (!signature) {
    return NextResponse.json(
      { error: 'No signature provided' },
      { status: 400 },
    );
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    logError('POST /api/stripe/webhook (signature)', err);
    return NextResponse.json(
      { error: 'Webhook signature verification failed' },
      { status: 400 },
    );
  }

  const supabaseAdmin = getSupabaseAdmin();

  // Idempotency: Stripe retries webhook deliveries on timeout/5xx. Record
  // this event id before processing; a unique-violation means it was
  // already handled (e.g. a retried subscription.deleted arriving after
  // the user already re-subscribed must not re-downgrade them). If
  // processing fails below, the record is removed again so Stripe's retry
  // is processed rather than skipped.
  const { error: dedupeError } = await supabaseAdmin
    .from('stripe_webhook_events')
    .insert({ id: event.id, type: event.type });

  if (dedupeError) {
    if (dedupeError.code === '23505') {
      console.info(`Ignoring already-processed Stripe event ${event.id}`);
      return NextResponse.json({ received: true, duplicate: true });
    }
    // Fail open on infra errors unrelated to duplication -- dropping a
    // real event because the ledger write hiccuped is worse than a rare
    // double-processing.
    logError('POST /api/stripe/webhook (dedupe)', dedupeError);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.supabase_user_id;

        if (session.mode !== 'subscription') {
          logWarn(
            'POST /api/stripe/webhook',
            `Ignoring non-subscription checkout session ${session.id} (mode: ${session.mode})`,
          );
          break;
        }

        if (
          session.payment_status !== 'paid' &&
          session.payment_status !== 'no_payment_required'
        ) {
          logWarn(
            'POST /api/stripe/webhook',
            `Ignoring unpaid checkout session ${session.id} (payment_status: ${session.payment_status})`,
          );
          break;
        }

        if (!userId) {
          // A customer paid but cannot be matched to a user -- needs a human.
          logError(
            'POST /api/stripe/webhook',
            new Error(
              `checkout.session.completed ${session.id} has no supabase_user_id in metadata`,
            ),
          );
          break;
        }

        await updateProfile(supabaseAdmin, userId, {
          subscription_status: 'premium',
          stripe_customer_id: session.customer as string,
        });

        console.info(`Subscription activated for user ${userId}`);
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const profileId = await findProfileIdByCustomer(
          supabaseAdmin,
          subscription.customer as string,
        );

        if (!profileId) {
          logWarn(
            'POST /api/stripe/webhook',
            `No profile found for Stripe customer ${subscription.customer}`,
          );
          break;
        }

        const status = PREMIUM_STATUSES.includes(subscription.status)
          ? 'premium'
          : 'free';

        // Top-level on older API versions (acacia); moved onto subscription
        // items on 2025-03-31.basil+. Webhook endpoints use their own Dashboard
        // API version, so support both shapes.
        const periodEnd =
          (subscription as unknown as { current_period_end?: number })
            .current_period_end ??
          (
            subscription.items?.data?.[0] as unknown as
              | { current_period_end?: number }
              | undefined
          )?.current_period_end;

        await updateProfile(supabaseAdmin, profileId, {
          subscription_status: status,
          subscription_current_period_end: periodEnd
            ? new Date(periodEnd * 1000).toISOString()
            : null,
        });

        console.info(`Subscription updated for user ${profileId}: ${status}`);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const profileId = await findProfileIdByCustomer(
          supabaseAdmin,
          subscription.customer as string,
        );

        if (!profileId) {
          logWarn(
            'POST /api/stripe/webhook',
            `No profile found for Stripe customer ${subscription.customer}`,
          );
          break;
        }

        await updateProfile(supabaseAdmin, profileId, {
          subscription_status: 'free',
          subscription_current_period_end: null,
        });

        console.info(`Subscription canceled for user ${profileId}`);
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const profileId = await findProfileIdByCustomer(
          supabaseAdmin,
          invoice.customer as string,
        );

        if (profileId) {
          logWarn('POST /api/stripe/webhook', `Payment failed for user ${profileId}`);
        }
        break;
      }

      default:
        console.info(`Unhandled Stripe event type: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    logError('POST /api/stripe/webhook', error);

    // Un-record the event so Stripe's retry is processed instead of being
    // short-circuited as a duplicate.
    try {
      const { error: cleanupError } = await supabaseAdmin
        .from('stripe_webhook_events')
        .delete()
        .eq('id', event.id);
      if (cleanupError) {
        logError('POST /api/stripe/webhook (dedupe cleanup)', cleanupError);
      }
    } catch (cleanupError) {
      logError('POST /api/stripe/webhook (dedupe cleanup)', cleanupError);
    }

    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 },
    );
  }
}
