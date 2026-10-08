# Forkast — Second Review & Remediation Plan

Review date: 2026-10-08 · Branch `remediation/security-and-cleanup` @ `fb7df17`
Baseline at review time: `tsc --noEmit` **clean**, `vitest run` **359/359 pass**, `eslint .` **1 warning**.

This is a follow-up to `REMEDIATION-PLAN.md` (the first pass). That plan is mostly done. This
document covers **what the first pass missed, what it got wrong, and what it left open**. Every
item states **what**, **why it matters**, **how to fix it**, and **how to verify**.

---

## Implementation status (2026-10-08)

All items below were implemented in the same session, **except the database migrations, which
are written but not applied**. The owner must apply them (see "Before deploying").

Checks after implementation: `eslint .` 0 problems, `tsc --noEmit` clean, `vitest run` 360/360,
`next build` succeeds.

### Corrections to this plan, found while implementing

A read-only look at the live schema (PostgREST OpenAPI, plus `supabase migration list`) showed the
production database differs from the migration files far more than assumed:

- **`meals.id` is a `uuid` in production** (so are `planned_meals.meal_id` and
  `meal_history.meal_id`), not `bigint`. The first pass's numeric-id handling (C5) was wrong, and
  `PUT /api/meals/[id]/prepare` rejected **every** real meal with 400 because it required
  `/^\d+$/`. SEC-4's "explicit id breaks the identity sequence" concern doesn't apply (uuid
  ids); the cap bypass did. All ids are now validated as UUIDs (`isValidMealId`).
- `profiles` was **missing** `stripe_customer_id`, `subscription_current_period_end`,
  `disliked_ingredients`, `meal_type_preferences` and `onboarding_completed`, and
  `recommendation_dismissals` **did not exist**, even though all their migrations are recorded as
  applied. So Stripe checkout/webhook, onboarding preferences and dismissing recommendations were
  all failing in production. Migration `20261008000000` adds them.
- `profiles`, `tags` and `suggestions_cache` were **readable with the public anon key**.
- `meals.ingredients` **is `jsonb`** (BUG-10 confirmed).
- `create_meal_plan_with_history` doesn't exist in production; `record_meal_history` takes a uuid.
- The first-pass migrations `20260802000000/1` **are** applied.
- There were 15 duplicate (user, week) meal plans.

### Status by item

| Item | Status | Notes |
|---|---|---|
| SEC-1 | Done | Migration `…0001_lock_down_profiles` (trigger + drops always-true policies so profiles are no longer anon-readable). Checkout writes `stripe_customer_id` via service role |
| SEC-2 | Done | Migration `…0003`; share route filters `meals.user_id = share.created_by` |
| SEC-3 | Done | Migration `…0004` (type follows `meal_history.meal_id%type`) |
| SEC-4 | Done | Create = insert after cap check; edit = update scoped to owner, 404 otherwise |
| SEC-5 | Done | `next@14.2.35`; Swagger removed. Removing `@types/swagger-ui-react` exposed that `@types/react`/`@types/react-dom` were never declared, so they're now explicit devDependencies |
| SEC-6 | Done (adjusted) | One helper `getServiceRoleKey()` in `src/lib/supabase/admin.ts`, reading `SUPABASE_SERVICE_ROLE_KEY` then the deprecated `EDGE_SERVICE_ROLE_KEY` (the owner's `.env.local` only has the latter) |
| SEC-7 | Done | |
| SEC-8 | Done | Form, API and the detail page's link all require http(s) |
| BUG-1 | Done | `src/instrumentation.ts` (must live in `src/`), `withSentryConfig`, `global-error.tsx`; ErrorBoundary deleted |
| BUG-2 | Done (adjusted) | The exchange now runs in the browser (`ConfirmEmailClient`) rather than a route handler: keeps the URL and error UI the e2e tests expect, and the PKCE verifier lives in the browser anyway |
| BUG-3 | Done | |
| BUG-4 | Done | Migration now goes through `POST /api/meals` (so it gets validation + the meal cap) and only removes meals that saved |
| BUG-5 | Done | |
| BUG-6 | Done | |
| BUG-7 | Done | |
| BUG-8 | Done | Also fixed in `WeeklyCalendar`, `MealGroupedView`, `PrintableShoppingList`, `ShoppingListPage` |
| BUG-9 | Done | Function now runs as the user (anon key + JWT, so RLS applies) instead of service role. Ranking moved to `supabase/functions/_shared/suggestions.ts` with real tests; the old "isolation" test only tested a copy of the logic and was deleted. Migration `…0005` drops `suggestions_cache` |
| BUG-10 | Done | `parseIngredients()` in `src/types/meal.ts`; migration `…0006` unwraps string-encoded rows |
| BUG-11a–h | Done | 11e: owner chose "saving a week overwrites it" → `saveWeekPlan()` + migration `…0007` (dedupes, unique index). 11h: `/pricing` is public |
| DB-1 | Partly | Missing objects added by `…0000`; `tags` locked down by `…0002`. A full `supabase db pull` baseline still needs Docker |
| DB-2 | Done | Owner chose: keep recommendations, **names only, never other users' photos** (edge function, API route and card) |
| DEAD-1/2/3 | Done | Also deleted the unused `/api/meal-history` route. `typecheck` script kept: the CI template calls it. One-off `update-*` scripts kept (owner didn't confirm they've run) |
| HYG-1 | Done | CI pinned to `ci-templates@5b644ca`; `packages: write` only on publish. HSTS `preload` left as-is (no answer) |
| HYG-2 | Done | README rewritten, `AGENTS.md` created. `claude.md` is local; not edited |
| HYG-3 | Done for `src/app/api/**` | Remaining `console.*` are in client-side code |
| P4 | Done | Planner split into `usePlannerUrlState`, `useWeekPlan`, `useUndoableEdit`, `usePlannerSuggestions`, `PlannerFilterBar`, `ReplaceMealDialog` and pure `plan-edits.ts` (tested). The `exhaustive-deps` disable is gone; suggestion responses are guarded against arriving out of order |

### Before deploying

1. Apply the migrations, in order: `npx supabase db push`. **`20261008000007` deletes the older
   duplicate plans for each week** (15 rows at review time), keeping the newest, which is the one
   the planner already showed. Share links are moved to the kept plan first.
2. Deploy both edge functions: `npx supabase functions deploy get-meal-suggestions` and
   `npx supabase functions deploy get-user-recommendations`.
3. Make sure the container has `SUPABASE_SERVICE_ROLE_KEY` set (the old name still works for now).
4. The app code and migrations are designed to be deployed together. Deploying the code without
   `…0000` keeps Stripe and onboarding preferences broken, as they already are today.

## Rules for the implementing model (read first)

1. **Do the tiers in order.** One task = one commit. Run the checks below after every task.
2. **Never edit a migration file that has already been applied** (anything dated on or before
   `20260802000001`). Always add a **new** migration file. Name new files
   `supabase/migrations/2026100800000N_<snake_case_description>.sql`, incrementing `N`.
3. **Never push migrations to the live database yourself** (`supabase db push`, SQL editor, etc.).
   Write the file, then tell the user it needs applying. The user applies it.
4. Some items say **"Verify first"**. That means the problem depends on the live database, and
   the migrations folder is known to have drifted from it (see DB-1). Run the given SQL in the
   Supabase SQL editor (read-only `select`s only) or ask the user to run it, and stop if the
   result contradicts this plan.
5. Do not "fix" anything outside the task you are on. If you find something new, add it to the
   end of this file under **Found during implementation**.

Checks to run after every task:

```bash
npm run type-check && npm run lint && npx vitest run
```

---

## Tier 0 — Security (do these first)

### SEC-1. Any signed-in user can make themselves premium, straight from the browser

**Files:** `supabase/migrations/20251219000000_profiles_rls_policies.sql` (policy
`"Users can update their own profile"`), `src/app/api/stripe/checkout/route.ts:41-44`

**Why:** The `profiles` UPDATE policy is `using (auth.uid() = id) with check (auth.uid() = id)`
with no column restriction. The anon key and the user's JWT are both in the browser, so any user
can open devtools and run:

```js
supabase.from('profiles').update({ subscription_status: 'premium' }).eq('id', '<their id>')
```

That bypasses Stripe entirely. The first pass removed the `navigator.webdriver` backdoor (S4) and
added a server-side meal cap, but the cap reads this same column, so it is bypassed too. A user
can also set `stripe_customer_id` to someone else's Stripe customer id.

**Verify first:** in the SQL editor,
```sql
select policyname, cmd, qual, with_check from pg_policies where tablename = 'profiles';
select grantee, privilege_type, column_name
  from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated';
```
If an UPDATE policy for `authenticated` exists and `authenticated` has UPDATE on
`subscription_status`, the hole is real.

**Fix:**
1. New migration that blocks non-service-role writes to the three billing columns with a trigger.
   A trigger is used instead of column grants because the browser legitimately updates other
   `profiles` columns (`ProfileManagement.tsx`, the preferences API), and a trigger cannot break
   those.
   ```sql
   create or replace function public.protect_profile_billing_columns()
   returns trigger language plpgsql as $$
   begin
     if coalesce(auth.role(), '') <> 'service_role' then
       if tg_op = 'INSERT' then
         new.subscription_status := 'free';
         new.stripe_customer_id := null;
         new.subscription_current_period_end := null;
       else
         new.subscription_status := old.subscription_status;
         new.stripe_customer_id := old.stripe_customer_id;
         new.subscription_current_period_end := old.subscription_current_period_end;
       end if;
     end if;
     return new;
   end $$;

   drop trigger if exists protect_profile_billing_columns on public.profiles;
   create trigger protect_profile_billing_columns
     before insert or update on public.profiles
     for each row execute function public.protect_profile_billing_columns();
   ```
2. **Required companion change:** `src/app/api/stripe/checkout/route.ts` writes
   `stripe_customer_id` with the *user's* client (lines 41-44). After step 1 that write is silently
   reverted. Change that one `update` to use a service-role client. Use the shared admin helper
   from SEC-6. Do this in the same commit as the migration.
3. Add a unique index so one Stripe customer can never map to two profiles. The webhook's
   `.single()` lookups depend on this:
   ```sql
   create unique index if not exists profiles_stripe_customer_id_key
     on public.profiles (stripe_customer_id) where stripe_customer_id is not null;
   ```

**Verify:** After the user applies the migration: signed in as a free user, run the devtools
snippet above. The row must still say `free`. Then complete a Stripe test-mode checkout and confirm
the webhook still upgrades the user (the webhook uses service role, so the trigger lets it through).

---

### SEC-2. Share links can leak other users' recipes

**Files:** `supabase/migrations/20251006000000_create_meal_plans_tables.sql` (policies
`"Users can insert their own planned meals"` / `"...update..."`),
`src/app/api/shared/[token]/route.ts:55-74`

**Why:** The `planned_meals` INSERT/UPDATE policies only check that the *meal plan* belongs to the
caller. They never check that the *meal* belongs to the caller. `POST /api/meal-plans` checks
ownership in TypeScript, but the browser can skip the API and insert into `planned_meals`
directly through PostgREST. Meal ids are sequential bigints, so they are easy to guess. The attack
is:
1. Insert `planned_meals` rows pointing at meal ids 1…N into your own plan.
2. Create a share with `include_details: true`.
3. Open the share link. `/api/shared/[token]` uses the **service-role** client, so RLS does not
   apply, and it returns every referenced meal's name, description, tags, ingredients and
   instructions, whoever owns them.

**Fix (both halves, one commit):**
1. New migration replacing the two policies so the meal must also belong to the caller:
   ```sql
   drop policy if exists "Users can insert their own planned meals" on public.planned_meals;
   create policy "Users can insert their own planned meals" on public.planned_meals
     for insert with check (
       exists (select 1 from public.meal_plans mp
                where mp.id = planned_meals.meal_plan_id and mp.user_id = auth.uid())
       and exists (select 1 from public.meals m
                where m.id = planned_meals.meal_id and m.user_id = auth.uid())
     );
   drop policy if exists "Users can update their own planned meals" on public.planned_meals;
   create policy "Users can update their own planned meals" on public.planned_meals
     for update using (
       exists (select 1 from public.meal_plans mp
                where mp.id = planned_meals.meal_plan_id and mp.user_id = auth.uid())
     ) with check (
       exists (select 1 from public.meal_plans mp
                where mp.id = planned_meals.meal_plan_id and mp.user_id = auth.uid())
       and exists (select 1 from public.meals m
                where m.id = planned_meals.meal_id and m.user_id = auth.uid())
     );
   ```
2. Defence in depth in `src/app/api/shared/[token]/route.ts`: add `created_by` to the share
   `select`, add `user_id` inside the `meals!inner(...)` embed, and add
   `.eq('meals.user_id', share.created_by)` to the `planned_meals` query. Even if a bad row exists,
   it is filtered out.

**Verify:** Add a unit test to the shared route (mock pattern: see
`src/app/api/stripe/webhook/__tests__/route.test.ts`) asserting the `planned_meals` query includes
the `meals.user_id` filter. Manually: an existing share link still renders (`e2e/meal-plan-sharing.spec.ts`).

---

### SEC-3. Two `SECURITY DEFINER` database functions trust their caller

**Files:** `supabase/migrations/20250301000000_create_meal_history_table.sql`
(`record_meal_history`), `supabase/migrations/20251210000000_create_batch_meal_plan_function.sql`
(`create_meal_plan_with_history`)

**Why:** `SECURITY DEFINER` functions run as the table owner and **bypass RLS**.
- `create_meal_plan_with_history` inserts `planned_meals` rows for any `meal_id` it is given, so it
  is a second route into SEC-2. **Nothing in the app calls it** (searched `src/`, there is no
  `.rpc('create_meal_plan_with_history')`), but PostgREST exposes every function in `public`.
  `grant execute ... to authenticated` does not revoke the default `PUBLIC` grant either.
- `record_meal_history` inserts a history row for any `p_meal_id`, including other users' meals.
  The suggestions edge function then reads those rows unscoped (see BUG-9), so one user can skew
  another user's suggestions.

**Fix:** New migration:
```sql
drop function if exists public.create_meal_plan_with_history(timestamptz, timestamptz, jsonb);

create or replace function public.record_meal_history(
  p_meal_id bigint, p_action_type text, p_additional_data jsonb default '{}'::jsonb
) returns void language plpgsql security invoker set search_path = public as $$
begin
  if not exists (select 1 from public.meals where id = p_meal_id and user_id = auth.uid()) then
    raise exception 'meal not found' using errcode = 'P0002';
  end if;
  insert into public.meal_history (user_id, meal_id, action_type, additional_data)
  values (auth.uid(), p_meal_id, p_action_type, p_additional_data);
end $$;

revoke all on function public.record_meal_history(bigint, text, jsonb) from public, anon;
grant execute on function public.record_meal_history(bigint, text, jsonb) to authenticated;
```
(`security invoker` is enough: the `meal_history` INSERT policy already allows
`user_id = auth.uid()`.)

**Verify:** Viewing a meal still records a `viewed` row (`select * from meal_history order by id desc limit 5`).

---

### SEC-4. The free-tier meal cap can be bypassed by sending any `id`. Doing so can also break meal creation for every user

**File:** `src/app/api/meals/route.ts:152, 192-216, 218-235`

**Why:** `POST /api/meals` treats "an `id` was sent" as "this is an edit". It skips the cap check
and upserts. A client that sends `{ id: "999999", name: "x" }` for a meal that does not exist
creates a **new** row with that explicit id, without counting against the cap. Worse, `meals.id`
is `generated by default as identity`. Inserting explicit ids does **not** advance the sequence,
so when the sequence later reaches 999999, the next user to create a meal gets a duplicate-key
500. One user can break meal creation for everyone.

**Fix:**
1. If `id` is present: require `/^\d+$/`. Load the meal with
   `.select('id').eq('id', id).eq('user_id', user.id).maybeSingle()`. Return **404** if it is not
   found. Then do an `update(...)`, not an upsert.
2. If `id` is absent: run the cap check, then `insert(...)`, **without** an `id` field.
3. Remove the `upsert` call entirely. Insert and update are different operations with different
   rules.

**Verify:** Extend `src/app/api/meals/__tests__/route.test.ts` with three cases. (a) POST with a
non-existent id returns 404 and never calls insert. (b) POST without an id at the cap returns 403.
(c) POST with an owned id calls update.

---

### SEC-5. Upgrade Next.js and remove Swagger (critical/high advisories)

**Files:** `package.json`, `src/app/api-docs/*`, `src/lib/swagger.ts`

**Why:** `npm audit --omit=dev` reports a **critical** advisory range covering the installed
`next@14.2.30`. The latest 14.x patch is `14.2.35`. The `axios` and `dompurify` high/moderate
advisories come **only** from `swagger-ui-react`, which powers `/api-docs`. That page is useless:
`next-swagger-doc` scans `src/app/api` for `@swagger` JSDoc comments, there are **zero** such
comments in the repo, and in the Docker `standalone` build the `src/` folder does not exist at
runtime anyway. So the page renders an empty spec, ships a very large client bundle, and drags in
vulnerable dependencies.

**Fix:**
1. `npm install next@14.2.35 eslint-config-next@14.2.35`.
2. Delete `src/app/api-docs/` and `src/lib/swagger.ts`. Then
   `npm uninstall next-swagger-doc swagger-ui-react @types/swagger-ui-react`.
3. Re-run `npm audit --omit=dev` and paste the remaining summary into the commit message. Do
   **not** run `npm audit fix --force`.

**Verify:** `npm run build` succeeds; `/api-docs` 404s; the checks pass.

---

### SEC-6. One shared service-role helper (the health check is currently wrong)

**Files:** `src/app/api/shared/[token]/route.ts:5-10` (reads only `EDGE_SERVICE_ROLE_KEY`),
`src/app/api/stripe/webhook/route.ts:8-13` (reads `EDGE_…` then `SUPABASE_…`),
`src/app/api/health/route.ts:22` (checks only `SUPABASE_SERVICE_ROLE_KEY`)

**Why:** Three files read the service-role key three different ways. If only
`SUPABASE_SERVICE_ROLE_KEY` is set, `/api/health` reports healthy but **every share link 500s**.
Service-role code also has no guard against being imported into a client component.

**Fix:**
1. Create `src/lib/supabase/admin.ts`:
   ```ts
   import 'server-only';
   import { createClient } from '@supabase/supabase-js';

   export function getSupabaseAdmin() {
     const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
     const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
     if (!url || !key) throw new Error('Supabase service-role env vars are not set');
     return createClient(url, key, { auth: { persistSession: false } });
   }
   ```
   (`npm install server-only` if not present.)
2. Replace the local `getSupabaseAdmin()` in the shared route and the webhook with this import.
3. Standardise on **`SUPABASE_SERVICE_ROLE_KEY` only**. Remove `EDGE_SERVICE_ROLE_KEY` from
   `.env.example`, `.env.docker.example`, both `docker-compose*.y*ml`, and the scripts in
   `scripts/` (keep the fallback in scripts if you like, but the app must read one name). Update
   the webhook test's `vi.stubEnv` call. **Tell the user** to make sure `SUPABASE_SERVICE_ROLE_KEY`
   is set on the Unraid container before deploying.

**Verify:** `grep -rn EDGE_SERVICE_ROLE_KEY src` returns nothing; checks pass.

---

### SEC-7. Stripe redirect URLs are built from the request's `Origin` header

**Files:** `src/app/api/stripe/checkout/route.ts:66-67`, `src/app/api/stripe/portal/route.ts:37`

**Why:** `Origin` is client-controlled (any non-browser client can set it). Post-payment redirects
should go to a fixed, known host. The share route already does this correctly
(`process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin`).

**Fix:** Use `const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;` in both
files.

---

### SEC-8. `sourceUrl` is rendered as a link without a protocol check

**Files:** `src/components/meals/MealForm.tsx` (`mealSchema.sourceUrl`),
`src/app/meals/[id]/page.tsx:192`, `src/app/api/meals/route.ts` (POST/PATCH `source_url`)

**Why:** The schema prepends `https://` only when the value lacks `://`, so
`javascript://%0aalert(1)` passes unchanged and is rendered into `href`. Today this is self-XSS
only (you can only see your own meals, and share links do not include `source_url`). But it is
one feature away from being real.

**Fix:** In `mealSchema`, after the transform, add
`.refine(v => !v || /^https?:\/\//i.test(v), 'URL must start with http:// or https://')`. In the
API route, drop `source_url` unless it matches the same regex.

---

## Tier 1 — Broken or incoherent behaviour

### BUG-1. Error reporting is completely off in production

**Files:** `src/lib/logger.ts:30-32`, `sentry.client.config.ts`, `sentry.server.config.ts`,
`sentry.edge.config.ts`, `next.config.mjs`, `src/components/common/ErrorBoundary.tsx`

**Why:** The first pass (P5) added `logError()`, which **suppresses `console.error` in
production** on the assumption that Sentry captures it instead. But Sentry is never initialised.
With `@sentry/nextjs` v10 on Next 14, the `sentry.*.config.ts` files are only loaded via an
`instrumentation.ts` hook (server/edge) and the `withSentryConfig` wrapper (client). This repo has
neither. Net effect: every error routed through `logError` in production goes **nowhere**, not
even to `docker logs`. Also, `ErrorBoundary` has **zero importers** (it is never mounted), and
there is no `app/error.tsx` or `app/global-error.tsx`. The logger's comment ("Sentry is already
initialized globally…") is false.

**Fix:**
1. `src/lib/logger.ts`: always `console.error` (keep the safe `message`/`code` extraction). Only
   the Sentry call is conditional on nothing. Logs to stdout are free and are what `docker logs`
   shows.
2. Create `instrumentation.ts` at the project root:
   ```ts
   export async function register() {
     if (process.env.NEXT_RUNTIME === 'nodejs') await import('./sentry.server.config');
     if (process.env.NEXT_RUNTIME === 'edge') await import('./sentry.edge.config');
   }
   ```
   and add `experimental: { instrumentationHook: true }` to `next.config.mjs` (required on
   Next 14).
3. Wrap the export in `next.config.mjs`: `export default withSentryConfig(nextConfig, { silent: true })`
   (import from `@sentry/nextjs`). Do not configure source-map upload; there is no auth token.
4. Add `src/app/global-error.tsx` (client component; calls `Sentry.captureException(error)` in a
   `useEffect`; renders a minimal "Something went wrong" page with its own `<html><body>`). Then
   **delete** `src/components/common/ErrorBoundary.tsx`, since the App Router error files replace it.
5. Remove the `replaysSessionSampleRate`/`replaysOnErrorSampleRate` lines from the client config
   (no Replay integration is configured, so they do nothing) **or** add
   `integrations: [Sentry.replayIntegration()]`. Pick one; recommend removing.

**Verify:** `npm run build` succeeds. With `NEXT_PUBLIC_SENTRY_DSN` unset the app still runs. The
user can confirm delivery by setting the DSN and hitting a route that throws.

---

### BUG-2. Email confirmation page sets cookies from a Server Component (likely throws)

**File:** `src/app/auth/confirm/page.tsx:31-50`

**Why:** `exchangeCodeForSession` calls the `setAll` cookie callback, which calls
`cookieStore.set(...)`. In Next 14, `cookies().set` is only allowed in Route Handlers and Server
Actions; in a page it throws. The shared helper in `src/lib/supabase/server.ts` wraps the same
call in `try/catch` for exactly this reason; this page does not. Either the page errors, or (with a
catch) the session is never stored.

**Fix:** Replace `page.tsx` with `src/app/auth/confirm/route.ts`, exporting `GET(request)`. It
should read `code`/`type` from `request.nextUrl.searchParams`, call
`(await createSupabaseServerClient()).auth.exchangeCodeForSession(code)`, and return
`NextResponse.redirect(new URL(type === 'signup' || type === 'email_change' ? '/onboarding' : '/', request.url))`.
On error, redirect to `/login?reason=confirm_failed`, and make `LoginForm` show a message for that
reason. Update `e2e/auth-confirmation.spec.ts` if its expectations change.

**Verify:** Ask the user whether email confirmation is enabled in the production Supabase
project. If it is, sign up a throwaway address and click the link.

---

### BUG-3. Stripe webhook can permanently drop billing events

**File:** `src/app/api/stripe/webhook/route.ts:49-62, 75-83, 109-118, 139-146`

**Why:** Three problems compound:
1. The event id is written to `stripe_webhook_events` **before** processing. If processing then
   throws, the route returns 500, Stripe retries, and the retry is short-circuited as a
   "duplicate". The event is lost forever.
2. None of the `profiles` `.update(...)` calls check their returned `error`. A failed DB write
   returns 200 and is recorded as processed. The user paid and is not upgraded.
3. `subscription.status === 'active' ? 'premium' : 'free'` downgrades `trialing` and `past_due`
   users immediately.

**Fix:**
1. Destructure `{ error }` from every `.update(...)` and `throw error` if set.
2. In the outer `catch`, before returning 500, delete the ledger row:
   `await supabaseAdmin.from('stripe_webhook_events').delete().eq('id', event.id);`
   (wrap in its own try/catch so it cannot mask the original error).
3. Treat `['active', 'trialing', 'past_due']` as premium. Leave a comment that `past_due` keeps
   access during Stripe's retry window.
4. The `checkout.session.completed` branch with no `supabase_user_id` should `logError` (not
   `logWarn`). That case means a paying customer was not upgraded.

**Verify:** Add tests to `src/app/api/stripe/webhook/__tests__/route.test.ts`. (a) A profile
update error returns 500 **and** deletes the ledger row. (b) A `trialing` subscription sets
`premium`.

---

### BUG-4. Signed-out meal data is never migrated, and the two code paths disagree on its shape

**Files:** `src/lib/migration/anonymousDataMigration.ts:3, 156-165`, `src/lib/data/adapters.ts:9-23, 140-154`,
`src/components/auth/SignUpForm.tsx:29,51`

**Why:**
- `LocalStorageAdapter` stores signed-out meals under the key **`bmad_meals`**. The signup
  migration reads **`anonymous_meals`**, a key nothing ever writes. So "save your meals, then
  sign up to keep them" silently migrates nothing, and the meals stay orphaned in localStorage.
- Even if the key matched: the migration writes `meal_type: 'dinner'` (lowercase; the `meals`
  CHECK constraint expects `Dinner`) and `ingredients` as a string.
- This is the same family as open item **P10** from the first plan. The adapter writes
  `ingredients` as an array and then rejects arrays on read (`z.string()`), so signed-out meals
  with ingredients vanish from the list.

**Fix (one commit):**
1. Export `LOCAL_MEALS_KEY = 'bmad_meals'` from `adapters.ts` and import it in the migration file.
   Delete `MEALS_STORAGE_KEY`.
2. In `localStorageMealSchema`, change `ingredients` to
   `z.union([z.string(), z.array(z.object({ name: z.string(), quantity: z.number().optional(), unit: z.string().optional() }))]).optional()`.
   In `getAll()`, use the array as-is when it is an array, and call `parseIngredients` only for
   legacy strings.
3. In the migration: read through `new LocalStorageAdapter().getAll()` (so it gets the same
   validation and normalisation). Map `meal_type` with `MEAL_TYPES.includes(x) ? x : 'Dinner'`.
   Send `ingredients` as the array.
4. Remove the dead "meal plan drafts" (`meal_plan_` prefix) logic. Nothing writes that prefix
   either.

**Verify:** Add a test in `src/lib/data/adapters.test.ts`: upsert a meal with a 2-item
structured `ingredients` array, `getAll()` returns it with 2 ingredients. Add a test that
`hasAnonymousData()` is true after a `LocalStorageAdapter.upsert`.

---

### BUG-5. An expired session saves meals to localStorage without telling the user

**File:** `src/lib/data/meals.ts:23-30`

**Why:** In the browser, `upsertMeal` first calls `/api/meals`. On 401 it falls back to
localStorage and returns `success: true`. A signed-in user whose session expired sees "saved".
The meal is actually stored only in this browser, invisible on their account and on other
devices.

**Fix:** Only fall back to localStorage when `useAuthStore.getState().user` is `null`. If the
store has a user and the API returns 401, return
`{ success: false, error: 'Your session has expired. Please sign in again.' }`.

---

### BUG-6. Saving pantry staples can wipe them all

**File:** `src/app/api/staples/route.ts:107-140`

**Why:** POST deletes all of the user's staples, then inserts the new list. The insert fails if
two names collide after `.toLowerCase().trim()` (UNIQUE `(user_id, ingredient_text)`) or if a
`category` is not one of the CHECK values. When it fails, the user is left with **no** staples.

**Fix:** Before deleting: lowercase/trim names, **dedupe** by name, and map any category not in
`['spices','oils','grains','dairy','condiments','other']` to `'other'`. Then replace delete+insert
with: `upsert(rows, { onConflict: 'user_id,ingredient_text' })`, followed by a delete of rows
whose `ingredient_text` is **not** in the new list (`.not('ingredient_text', 'in', \`(${quoted})\`)`).

**Verify:** Unit test: POST `[{name:'Salt',category:'spices'},{name:'salt ',category:'bad'}]`
results in one upsert row with category `spices`, and no unconditional delete.

---

### BUG-7. Preferences PUT resets fields the caller did not send

**File:** `src/app/api/profile/preferences/route.ts:71-86`

**Why:** Missing body fields default to `[]`/`{}`/`false`, then the whole row is upserted. Any
caller that sends only some fields wipes the others, including `onboarding_completed: false`,
which sends the user back to onboarding. Today only `OnboardingWizard` calls it (and sends
everything), so this is a trap waiting for the next caller.

**Fix:** Build the update object only from keys present in `body` (same pattern as the PATCH in
`src/app/api/meals/route.ts`). Validate types (arrays of strings, boolean). Use `update` + `eq('id', user.id)`.

---

### BUG-8. Dates shift by a day depending on timezone

**Files:** `src/hooks/useMeals.ts:57`, `src/app/planner/page.tsx:65-68` (and the `addMeal`
`days` loop ~line 460), `src/app/api/meal-plans/seed/route.ts:23,55`

**Why:** Two bug patterns:
- `someLocalDate.toISOString().split('T')[0]` converts to **UTC** first. In the UK during BST
  between 00:00 and 01:00, Monday becomes Sunday.
- `new Date('2026-10-05')` parses as **UTC midnight**, and `format()` then reads it in local
  time. West of UTC that is the previous day.

**Fix:** Use `date-fns` consistently. Use `format(date, 'yyyy-MM-dd')` instead of
`toISOString().split('T')[0]`, and `parseISO('2026-10-05')` instead of `new Date('2026-10-05')`.
In `useMeals.addMealToPlan`, use
`format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd')`. Also validate the planner's
`start` URL param with `/^\d{4}-\d{2}-\d{2}$/` and fall back to the current week. An invalid
value currently makes `format()` throw `RangeError` and crashes the page.

**Verify:** Add a unit test for any extracted helper using `vi.setSystemTime` at
`2026-10-05T23:30:00Z` with `TZ` irrelevant (pure date-fns on parsed strings).

---

### BUG-9. Suggestion edge function: dead cache layer, unscoped history reads, debug noise

**File:** `supabase/functions/get-meal-suggestions/index.ts`, `src/lib/services/suggestionService.ts`,
`supabase/migrations/20250812170019_create_suggestions_cache.sql`

**Why:**
- The only caller (`planner/page.tsx:356`) always passes `skipCache: true`, and cache reads and
  writes are both gated on `!skipCache`. The **`suggestions_cache` table is never read or
  written**. Its RLS also lets *anyone* read/write rows with `user_id = 'anon'`. And its
  migration uses `create policy if not exists`, which is **not valid PostgreSQL**, so a fresh
  `supabase db reset` fails on it.
- The "legacy" path (no filters) is only reachable via `getMealSuggestions()`, which has no
  callers.
- `fetchLastPreparedMap`/`fetchPreferenceScoreMap` query `meal_history` by `meal_id` with the
  service-role client and **no `user_id` filter**.
- `days` is accepted and ignored. Every suggestion gets `date: startDate`.
- `console.log('[VERSION] 2024-12-12-v3 …')` and about 8 `[DEBUG]` logs run on every request.

**Fix:**
1. Delete the cache functions (`stableStringify`, `sha256Hex`, `buildCacheKey`, `tryGetCacheJson`,
   `trySetCacheJson`), the legacy branch, and `skipCache` handling. Delete `getMealSuggestions`
   from `suggestionService.ts` and drop `skipCache` from `getFilteredMealSuggestions`.
2. Add `.eq('user_id', userId)` to both `meal_history` queries.
3. Remove `days`/`date` from the request/response types (`src/types/meal.ts`
   `MealSuggestionRequest`/`MealSuggestionResponse`) and from the planner call.
4. Remove all `[DEBUG]`/`[VERSION]` logs.
5. New migration: `drop table if exists public.suggestions_cache;`
6. Replace `serve` from `deno.land/std@0.177.0` with the built-in `Deno.serve`.

**Verify:** Planner still loads suggestions. `npx vitest run src/lib/services` passes (update
`mealSuggestionsIsolation.test.ts` if it references removed fields). Tell the user to redeploy
the function (`npx supabase functions deploy get-meal-suggestions`).

---

### BUG-10. Ingredients are stored in two encodings

**Files:** `src/app/api/meals/route.ts:166-171` (`JSON.stringify(array)`),
`src/lib/data/adapters.ts:82` (writes the raw array), readers in
`src/app/api/meal-plans/[id]/route.ts:83-94`, `src/lib/shopping/aggregate.ts`, the meal
detail/edit pages

**Why:** Migration `20251229000000` treats `meals.ingredients` as `jsonb`. The create-table
migration says `text`, so production has drifted (see DB-1). If the column is `jsonb`,
`JSON.stringify(array)` stores a JSON **string** containing an array (double-encoded), while
`duplicateMeal` → `SupabaseAdapter.upsert` stores a real array. That is why several readers carry
their own "if it's a string, `JSON.parse` it" branch.

**Verify first:**
```sql
select data_type from information_schema.columns
 where table_schema='public' and table_name='meals' and column_name='ingredients';
select jsonb_typeof(ingredients) t, count(*) from public.meals group by 1;  -- only if jsonb
```

**Fix (only if the column is `jsonb`):**
1. In `POST /api/meals`, send the array (`Array.isArray(x) ? x : []`), with no `JSON.stringify`.
2. Add `export function parseIngredients(value: unknown): Ingredient[]` to `src/types/meal.ts`. It
   should handle an array, a JSON string, or `null`. Replace every ad-hoc parse with it (search
   `JSON.parse(` and `ingredients` under `src/`).
3. New migration normalising old rows:
   `update public.meals set ingredients = (ingredients #>> '{}')::jsonb where jsonb_typeof(ingredients) = 'string';`
4. Narrow `Meal.ingredients` to `Ingredient[]` and fix the type errors that surface.

If the column is `text`, stop and report back. The fix is different (keep stringify everywhere,
including the adapter).

---

### BUG-11. Smaller correctness issues (one commit each, or batch as "BUG-11 a–h")

a. **`src/lib/shopping/aggregate.ts:113-116`.** Partial matching uses raw substring checks both
   ways, so `"ham"` matches `"graham crackers"` (meat) and `"corn"` matches `"cornflour"`
   (produce). Any very short ingredient name matches almost everything via
   `ingredient.includes(key)`. Fix: match whole words only. Build
   `new RegExp(\`\\b${escape(ingredient)}s?\\b\`)` and drop the `ingredient.includes(key)` direction.
   Add tests for the two examples.

b. **`src/app/account/page.tsx:101,132,139,172,181`.** The literals `42`, `35` and `£4.99` are
   hardcoded. Import `FREE_TIER_MEAL_LIMIT` from `@/lib/subscription`. Derive the warning
   threshold as `FREE_TIER_MEAL_LIMIT - 7`, and move the price to a constant beside it.

c. **`src/components/auth/ProfileManagement.tsx:117-150`.** Contains a "column might not exist,
   retry with fewer fields" ladder, the same anti-pattern the first pass deleted from
   `/api/meals`. The columns exist (migration `20251218000000`). Delete the retry branch: one
   update, one error path. Also `full_name` appears in no migration (see DB-1).

d. **`src/app/api/meal-plans/route.ts:108-121`.** The "check tables exist" query is an extra round
   trip on every save, and its error message tells end users to run `supabase db push`. Delete it.
   Also stop returning raw `planError.message`/`mealsError.message` to the client (lines 139-145,
   164-169); log them and return a generic message.

e. **`src/app/api/meal-plans/route.ts`.** Every save **inserts a new `meal_plans` row**, even for
   a week that already has one. GET picks the newest by `created_at`, so the UI looks right, but
   history fills with duplicates. **Ask the user** before changing this. Recommended: a unique
   index on `(user_id, start_date)`, and on save, replace the existing plan's `planned_meals`
   instead of creating a new plan.

f. **`src/app/api/meal-history/route.ts:6-7`.** `limit` is unbounded and NaN-unsafe. Clamp it
   like `meal-plans/history` does (`Math.min(Math.max(parseInt(x)||50,1),100)`). Validate
   `actionTypes` against the four allowed values.

g. **`src/app/api/meal-plans/[id]/share/route.ts:26`.** `includeDetails` and `expiresAt` are not
   validated. Require `typeof includeDetails === 'boolean'`, and require `expiresAt` to be `null` or
   a parseable future ISO date. Otherwise return 400.

h. **`src/middleware.ts:53-62`.** `'/minimal'` and `'/debug'` are public routes that no longer
   exist. Remove them. **Ask the user** whether `/pricing` should be public. It is currently
   login-only, which is unusual for a pricing page.

---

## Tier 2 — Dead code, duplication, and unused dependencies

### DEAD-1. Delete unused source files

Each file below has **zero importers** (verified by grep across `src/ e2e/ tests/ scripts/`).
Re-run `grep -rn "<FileName>" src e2e tests scripts` before each delete.

| File | Note |
|---|---|
| `src/components/suggestions/` (whole folder: `MealSuggestionCard`, `MealSuggestionFilters`, `MealSuggestionList`, `SuggestMealButton`) | Only import each other. Superseded by the planner page's suggestion panel |
| `src/components/plan/SavePlanButton.tsx` | |
| `src/components/profile/ProfileForm.tsx` | Duplicate of `auth/ProfileManagement.tsx` |
| `src/components/providers/ReactQueryProvider.tsx` | `Providers.tsx` creates its own `QueryClient` |
| `src/components/ui/Doodle.tsx` | |
| `src/lib/data/recommendation.service.ts` | Calls `/api/recommendations`; nobody calls it |
| `src/lib/recommendations/engine.ts` | Only imported by the dead service above |
| `src/components/common/ErrorBoundary.tsx` | Delete as part of BUG-1 |

Also:
- `src/lib/recommendations/__tests__/similarity.test.ts` **defines its own copy** of
  `calculateJaccardSimilarity` and tests that copy. It tests nothing in the app. Delete it (the
  real function lives in the edge function, which vitest does not cover).
- `src/hooks/useMeals.ts`: `deleteMeal`/`handleDeleteMeal` goes through the client adapter, but
  the only consumer (`MealsList.tsx:43`) never uses it; it deletes via the `deleteMealAction`
  server action. Remove `handleDeleteMeal` from the hook and `deleteMeal` from
  `src/lib/data/meals.ts`.
- `src/lib/data/meal-history.service.ts` (377 lines). Keep only `recordMealAction` (rename from
  `_recordMealAction`) and `getMealHistory`, if used. Delete `withLoading`, the module-level
  `loadingStates` map, the `*WithLoading` variants, and `withRetry`. The retry adds 1s + 2s of delay
  to a fire-and-forget "viewed" event. Also: `upsertMealSupabase` records a **`planned`** event when
  a meal is **edited** (`meals.ts:94-105`), which is semantically wrong and only runs on the
  server path. Delete that block.

### DEAD-2. Remove unused dependencies and scripts

- `npm uninstall ts-node tsconfig-paths cross-env @stripe/stripe-js`. None are referenced. The
  first pass already noted `@stripe/stripe-js`. Then delete the `"ts-node"` block from
  `tsconfig.json`.
- `package.json` scripts: delete `typecheck` (duplicate of `type-check`), `diagnostic`, and
  `test:shopping-list-api` (alias of `test:shopping-list:api`).
- `scripts/test-api.js`, `scripts/test-shopping-list-api.js`, `scripts/test-shopping-aggregate.ts`,
  `scripts/test-measurement-conversions.ts`: these duplicate vitest coverage or hit
  `localhost:3000` without auth. Check each. If it is covered by a vitest file, delete it and its
  npm script.
- `scripts/update-meal-types.ts`, `scripts/update-last-prepared-dates.ts`,
  `scripts/update-meal-ingredients.ts`: one-off data fixes. **Ask the user** if they have been run.
  If yes, delete them and their npm scripts.
- `scripts/setup-user-meals.ts:5-6,114` hardcodes the owner's personal email address as a default.
  Make the argument required (`process.argv[2]` or exit with usage).

### DEAD-3. Unify duplicated logic

- **Supabase auth boilerplate** is copy-pasted in about 25 route handlers (~8 lines each). Add
  `src/lib/supabase/require-user.ts`:
  ```ts
  export async function requireUser() {
    const supabase = await createSupabaseServerClient();
    const { data: { session } } = await supabase.auth.getSession();
    return { supabase, user: session?.user ?? null };
  }
  ```
  Then convert routes one folder per commit:
  `const { supabase, user } = await requireUser(); if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });`.
  Keep `getSession()`. The first pass documented why (S3).
- **Meal row → API shape mapping** (`id.toString()`, `tags ?? []`, `source_url → sourceUrl`) is
  written three times in `src/app/api/meals/route.ts` (GET, PATCH, POST). Extract a
  `toApiMeal(row)` function at the top of the file.
- **Profile preference writes** happen in two places: `ProfileManagement.tsx` (direct browser
  update) and `/api/profile/preferences` (onboarding). Make `ProfileManagement` use the API route
  after BUG-7.

---

## Tier 3 — Database schema hygiene

### DB-1. The migrations folder cannot rebuild the production database

**Why:** Code reads/writes tables and columns that **no migration creates**: the `profiles` table
itself (only `ALTER`ed), `profiles.full_name`, `profiles.stripe_customer_id`,
`profiles.subscription_current_period_end`, and the `tags` table (used by `src/hooks/useTags.ts`,
whose RLS is unknown). `20250812170019` has invalid syntax (BUG-9).
`meals.ingredients` type is ambiguous (BUG-10). A fresh `supabase db reset` would fail, and nobody
can be sure what production looks like.

**Fix (needs Docker. Ask the user to run it, or to grant you access):**
1. `npx supabase db pull` against the linked project. This writes a migration capturing the live
   schema. Commit it as-is.
2. Read the generated file and confirm the RLS policy on `tags`. If it does not scope `select` by
   `user_id`, add a migration that does, and add `.eq('user_id', user.id)` to the `useTags` query.
3. Confirm the two first-pass migrations (`20260802000000`, `20260802000001`) are applied. The
   webhook dedupe depends on `stripe_webhook_events`.

### DB-2. Recommendations expose other users' meals without consent

**File:** `supabase/functions/get-user-recommendations/index.ts:55-72`

**Why:** This function reads **every other user's** meal names and image URLs with service role,
to recommend "meals similar users cook". Its own comment mentions a `public_recommendations`
opt-out that was never built. For a family app with a handful of users, that means each person
sees what others cook, and their meal photos.

**Fix:** **Ask the user** which they want: (a) keep it, and add a `profiles.share_for_recommendations boolean default false`
column that is checked in step 3; (b) restrict it to users in the same household (needs a
households concept); or (c) remove the feature (`RecommendedMealsCard`, `/api/recommendations*`,
the edge function, `recommendation_dismissals`). Do not change it without an answer.

---

## Tier 4 — Tooling, config, docs

### HYG-1. Config files

- `tsconfig.json`: `"typeRoots"` sits **outside** `compilerOptions`, so it is ignored, and it
  points at a nonexistent `./__tests__/types`. Delete it. Delete the `"ts-node"` block (DEAD-2).
- `.eslintrc.cjs`: `env.jest: true`, but the project uses Vitest. Remove it (`vitest-env.d.ts`
  already provides globals). Add `supabase/functions/**` to `ignorePatterns` or to an override
  with `no-unused-vars` relaxed. It is Deno code and is currently the only lint warning.
- `next.config.mjs`: remove `X-XSS-Protection` (deprecated; modern browsers ignore it, and old ones
  can be harmed by it). **Ask the user** before keeping `preload` in HSTS: it is effectively
  permanent and applies to all subdomains. Consider adding a basic `Content-Security-Policy`
  later; that is a separate task.
- `Dockerfile:42-44`: the comment justifying `--no-lint` is stale (lint now covers tests). Keep the
  flag (CI lints), but fix the comment.
- `.dockerignore`: add `.agent/`, `.agents/`, `.claude/`, `.pi/`, `.pi-orchestrator/`,
  `.switchboard/`, `.zencoder/`, `.swc/`, `.ruff_cache/`, `web-bundles/`, `claude.md`, `.mcp.json`,
  `nul`. They are copied into the builder stage today. They do not end up in the final image, but
  they slow every build and expose local tool config to the build context.
- `.gitignore`: add `.pi/` (currently only `.pi/npm/` is ignored, so `.pi/` shows as untracked) and
  `nul`. Then delete the stray empty `nul` file in the repo root (a Windows `> nul` accident).
- `.github/workflows/ci.yml`: the reusable workflows are referenced at `@master`. Pin them to a
  commit SHA. Move `packages: write` from the workflow-level `permissions` into the `publish` job
  only.
- `playwright.config.ts:6-25`: hand-rolls a `.env` parser, while scripts use `.env.local` and the
  docs mention `.env.test`. Replace it with `import 'dotenv/config'` plus
  `dotenv.config({ path: '.env.test' })`, and document one file. **Ask the user** whether e2e runs
  against the production Supabase project. `e2e/meal-history.spec.ts` deletes rows, so it should
  not.
- `VERSION` duplicates `package.json` `version`. Delete `VERSION`, and have the build pass
  `NEXT_PUBLIC_APP_VERSION=$(node -p "require('./package.json').version")`, or leave it with a CI
  check. Pick one.

### HYG-2. Docs that are wrong

- `README.md` says `cp .env.local.example .env.local`. That file does not exist; it is
  `.env.example`. The README also omits migrations, the service-role key, Stripe, and how to run
  tests. Rewrite the setup section from `.env.example` and `DOCKER_DEPLOY.md`.
- `claude.md` (local, gitignored) imports `@AGENTS.md`, which does not exist, and its `ask-friend`
  examples use `--cwd "C:\My Work\Projects\BMAD - Meal Planner"`, the project's old path. Either
  create `AGENTS.md` (copy the conventions from the first plan, e.g. "Next 14: route `params` are
  sync"), or remove the import. Fix the paths. (Local file: tell the user, don't commit it.)
- `REMEDIATION-PLAN.md` claims two things that are not true: that Sentry is initialised
  (P5/logger comment) and that ErrorBoundary was "wired up". After BUG-1 is done, add a one-line
  correction under P5 pointing to this file.
- (Line endings are fine: `.gitattributes` already enforces LF in the index. Some working-copy
  files are CRLF, but git normalises them on commit. No action needed.)

### HYG-3. Logging (finishes first-pass P5)

After BUG-1, convert the remaining ~130 `console.error/warn` calls in `src/app/api/**` and
`src/lib/**` to `logError`/`logWarn`. **Do not** pass raw Supabase error objects to
`console.error` (they can contain query fragments). Do one folder per commit. Leave client
components' `console.*` for last; they are less important.

---

## Still open from the first plan (not repeated above)

| ID | Status | Note |
|---|---|---|
| P4 | Not started | `planner/page.tsx` (914 lines, complexity ~129). Extraction plan in the first plan is still right. Do it **after** BUG-8/BUG-9, which touch the same file. The remaining `exhaustive-deps` disable at line 428 also hides a race: suggestion fetches are not cancelled when filters change, so a slow earlier response can overwrite a newer one. Add an `AbortController` or a "latest request id" ref when extracting |
| D5 | Optional | `.git` history bloat from committed Playwright reports |
| S6 | Partially addressed | SEC-2 above closes the real leak; rate limiting still absent |
| P9 | Partially | No `AGENTS.md` (see HYG-2) |

---

## Suggested execution order

| Batch | Tasks | Notes |
|---|---|---|
| 1 | SEC-1, SEC-2, SEC-3 | DB migrations + small route changes. User must apply migrations |
| 2 | SEC-4, SEC-6, SEC-7, SEC-8 | App-only security fixes |
| 3 | SEC-5, BUG-1 | Dependency upgrade + observability. Run `npm run build` |
| 4 | BUG-3, BUG-2 | Billing and auth flows |
| 5 | BUG-4, BUG-5, BUG-6, BUG-7 | Data-loss bugs |
| 6 | DB-1, then BUG-10 | Needs schema pulled first |
| 7 | BUG-8, BUG-9, BUG-11 | Correctness polish |
| 8 | DEAD-1, DEAD-2, DEAD-3 | Pure deletion/refactor |
| 9 | HYG-1, HYG-2, HYG-3, then P4 | Hygiene, then the big refactor last |
| — | DB-2, BUG-11e, BUG-11h | **Need a decision from the user**. Ask, don't guess |

## Found during implementation

All fixed in the same pass:

- **Mark-as-prepared rejected every real meal** (uuid ids vs a numeric-only check). See the
  corrections above.
- **Duplicating a meal skipped the free-tier cap** (`duplicateMealAction` inserted directly), and
  so did "Add to My Meals" on recommendations. Both now use `hasReachedMealLimit()`.
- **`MealsList` showed "duplicated successfully" even when it failed**, and added a fake copy
  with a random id. Signed-out users could not delete or duplicate their local meals at all (the
  server actions returned Unauthorized).
- **Editing a meal erased its recipe source URL**: the edit form never loaded `sourceUrl`, and
  `SupabaseAdapter.get` returned the raw `source_url` row, so the detail page never showed the
  source link for signed-in users either.
- **Editing a meal deleted any ingredient without a unit** (e.g. "2 eggs"): the edit page's
  normaliser required a non-empty unit.
- **Share page showed ingredients as raw JSON.**
- **The pricing page's "Upgrade to Premium" button was a GET link to a POST-only endpoint**
  (405). It now starts checkout for signed-in users and sends everyone else to sign-up.
- **`/api/health` was pre-rendered at build time.** It returned a frozen build-time result, and
  the Docker image is built without runtime secrets. Now `force-dynamic`, as are the other
  argument-less GET routes.
- The suggestion edge function's preference scoring never worked: it filtered ids with
  `Number.isFinite(Number(id))`, which drops every uuid.
- `useTags` read the `tags` table without a user filter.
- Image uploads trusted the browser-supplied MIME type. The route now checks the file's magic bytes.
- `src/lib/recommendations/__tests__/similarity.test.ts` and
  `src/lib/services/__tests__/mealSuggestionsIsolation.test.ts` only tested copies of the logic
  defined inside the test files. Both deleted; the real logic now has real tests.

Not done / needs the owner:

- The e2e suite runs against the production Supabase project (every `.env*` points at it) and
  deletes data. A separate test project is recommended; `playwright.config.ts` now says so.
- `ask-friend` (the doc-delegation tool named in `claude.md`) is broken on this machine: it points
  at a missing `D:\aitools\...` script. `extract-chat` needs `PYTHONUTF8=1` on Windows.
- `claude.md` still has `--cwd "C:\My Work\Projects\BMAD - Meal Planner"` in its examples.
- The persisted Zustand auth store (`forkast-auth-state-v1`) was left as-is. It works, because
  `AuthProvider` reconciles it on load, but it keeps a copy of the Supabase user object in localStorage.
