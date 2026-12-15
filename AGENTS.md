# Notes for AI coding agents

Conventions that are easy to get wrong in this repo. See README.md for setup
and REMEDIATION-PLAN-2.md for the history behind most of these.

## Next.js

- This is **Next 14**. Route handler `params` are a plain object
  (`{ params }: { params: { id: string } }`), not a Promise. This flips when
  the project moves to Next 15.
- `src/instrumentation.ts` (Sentry server/edge init) only runs because
  `experimental.instrumentationHook` is enabled in `next.config.mjs`.
- Server Components cannot set cookies. Anything that creates a session
  (e.g. the email-confirmation code exchange) must run in a Route Handler,
  a Server Action, or the browser.

## Supabase

- Route handlers authenticate with `requireUser()` from
  `src/lib/supabase/require-user.ts`. It uses `getSession()` on purpose
  (`getUser()` caused 429 rate limits); Row Level Security is the real guard.
- The service-role client (`getSupabaseAdmin()` in `src/lib/supabase/admin.ts`)
  bypasses RLS. Use it only where there is no user session (Stripe webhook,
  public share links) or to write billing columns, and scope every query by hand.
- `meals.id` is a **uuid** in production. Validate ids with `isValidMealId()`
  from `src/lib/utils.ts`; never assume numeric ids.
- `meals.ingredients` is **jsonb** holding an array. Read it through
  `parseIngredients()` in `src/types/meal.ts`; never `JSON.stringify` before
  saving.
- `profiles.subscription_status`, `stripe_customer_id` and
  `subscription_current_period_end` can only be changed by the service role
  (trigger `protect_profile_billing_columns`). Client writes to them are
  silently reverted.
- There is one meal plan per user per week (`saveWeekPlan()` in
  `src/lib/meal-plan/save-plan.ts`). Saving a week overwrites it.
- Never edit a migration that has already been applied; add a new one.
  Don't push migrations to the live database. Leave that to the owner.

- A trigger (`on_auth_user_created`) creates the `profiles` row at sign-up.
  Service-role writes to `profiles` still upsert by `id` rather than update.

## Product conventions

- Diets: one list, `DIETARY_TYPES` / `DIETARY_OPTIONS` in
  `src/lib/data/dietary-options.ts`. Store the lowercase ids; read stored
  values through `normalizeDietaryPreferences()` (older rows hold labels).
- "Cooked" = `markMealCooked()` in `src/lib/data/meals.ts` (sets
  `last_prepared`, bumps `usage_count`, adds a history row). Views are not
  recorded.
- The planner must stay usable without drag and drop: tap-to-place lives in
  `src/components/plan/PlannerSelection.tsx`.
- Feature lists shown to users come from `FREE_FEATURES` / `PREMIUM_FEATURES`
  in `src/lib/subscription.ts`. Only list what exists.
- Pages use `PaperPage`; keep anything wide behind the `sm:` breakpoint.

## Dates

- Parse `yyyy-MM-dd` strings with `parseISO` from date-fns, never
  `new Date('2026-10-05')` (that is UTC midnight and shifts a day west of UTC).
- Format local dates with `format(date, 'yyyy-MM-dd')`, never
  `toISOString().split('T')[0]` (that converts to UTC first).

## Logging

- Server code logs with `logError` / `logWarn` from `src/lib/logger.ts`.
  These always write to the console (what `docker logs` shows) and to
  Sentry when a DSN is configured. Never log raw Supabase error objects.

## Checks

```bash
npm run lint && npm run type-check && npm test
```
