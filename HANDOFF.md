# Handoff — Forkast

Project: Forkast family meal planner (Next.js 14 + Supabase), `C:\My Work\Projects\forkast`
Branch: `remediation/security-and-cleanup`

## Goal
Review and fix the codebase (security, data-loss bugs, dead code, UX), then test it signed in.

## State (as of 2026-10-12)
- Working tree clean. 7 local commits not pushed (`origin` is at `fb7df17`). No open PRs.
- Lint 0 problems, `tsc` clean, Vitest 368/368, `next build` OK.
- Flows checked by hand in the browser against a local Supabase copy, as two test users, desktop and phone width.
- Not run: the Playwright e2e suite (selectors in 3 specs were updated but never executed).
- Not run against real Stripe: checkout and the webhook (unit tests only).
- Production already had the `20261008*` migrations (seen in a schema-only dump on 2026-10-10).
- Not known whether `supabase/migrations/20261010000000_profiles_on_signup_and_tag_policy.sql`
  has been applied to production.

## Next steps
1. Push and open a PR into `main` (needs user approval for push):
   `git push origin remediation/security-and-cleanup`
2. Apply the new migration to production — **needs user**: `npx supabase db push`
3. Redeploy the changed edge function — **needs user**: `npx supabase functions deploy get-meal-suggestions`
4. Make sure the container env sets `SUPABASE_SERVICE_ROLE_KEY` (the old `EDGE_SERVICE_ROLE_KEY` name is still read as a fallback) — **needs user**.
5. Point e2e at a separate test Supabase project before running `npm run test:e2e`. Every `.env*` currently targets the production project, and the e2e suite deletes data — **needs user**.
6. Optional: delete the unreachable "signed-out meals in localStorage" mode
   (the middleware blocks signed-out users from meal pages). Decision — **needs user**.
7. Optional: rename `sentry.client.config.ts` to `instrumentation-client.ts` (Sentry deprecation warning at build).

## To resume
- Docker Desktop must be running.
- Local database (production schema, no real data):
  `npx supabase start --workdir .local-supabase`
- The dev server uses the local database while `.env.development.local` exists. Delete that file to use the real project.
- Start: `npm run dev` (or preview config `next-dev`), then open http://localhost:3000
- Local test logins: `.local-supabase/TEST_USER.md` (gitignored, local stack only).
- Allowed: sign in and create accounts only on the local stack.
- Never: read or write the production database, or push migrations or functions, without the user's approval.

## Do not redo
- Keep `getSession()`, not `getUser()`, in routes: `getUser()` caused 429 rate limits. RLS is the real guard.
- `meals.id` is a uuid in production; the early migration files are wrong. Read `.local-supabase/`'s baseline dump, not the old migrations.
- One plan per user per week: saving a week overwrites it. Duplicate copies into the next free week.
- Recommendations share meal names only, never other users' photos (owner's decision).
- `/pricing` is public (owner's decision).
- Python scripts that write regexes mangle backslashes on this machine. Use the Edit tool for regex edits.

## Pointers
- `REMEDIATION-PLAN-2.md`: the review, implementation status and deploy steps.
- `REMEDIATION-PLAN.md`: the earlier first-pass plan.
- `AGENTS.md`: conventions (dates, ids, ingredients, diets, billing columns, tap-to-place).
- `README.md`: setup, database, edge functions and testing.
