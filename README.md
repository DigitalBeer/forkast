# Forkast

A family meal planner: keep a repertoire of meals, plan the week by drag and
drop, and turn a plan into a shopping list.

## Tech stack

- **Frontend**: [Next.js 14](https://nextjs.org/) (App Router) with TypeScript
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) with [shadcn/ui](https://ui.shadcn.com/)
- **State**: [Zustand](https://zustand-demo.pmnd.rs/) and TanStack Query
- **Backend**: [Supabase](https://supabase.com/) (Auth, Postgres, Storage, Edge Functions)
- **Payments**: Stripe (premium tier)
- **Error tracking**: Sentry (optional)

## Getting started

```bash
npm install
```

Copy the environment template and fill it in:

```bash
cp .env.example .env.local
```

The variables that matter:

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Required. Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only (share links, Stripe webhook, scripts). `EDGE_SERVICE_ROLE_KEY` is a deprecated alias that is still read if this is unset |
| `NEXT_PUBLIC_APP_URL` | Base URL used for share links and Stripe redirects |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | Only needed for the premium tier |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional. Leave blank to disable Sentry |

Then start the dev server:

```bash
npm run dev
```

and open <http://localhost:3000>.

## Database

Migrations live in `supabase/migrations`. Apply new ones to the linked
project with:

```bash
npx supabase db push
```

The migrations folder has historically drifted from production (for example
`meals.id` is a `uuid` in production while the early migrations say
`bigint`), so a fresh `supabase db reset` is not guaranteed to reproduce the
live schema. Capture a baseline with `npx supabase db pull` (needs Docker)
before relying on a from-scratch rebuild.

## Edge functions

- `supabase/functions/get-meal-suggestions`: ranks the user's own meals for
  the planner. Its ranking logic lives in `supabase/functions/_shared/suggestions.ts`
  and is unit-tested by Vitest.
- `supabase/functions/get-user-recommendations`: suggests meal names cooked
  by users with similar repertoires (names only, never photos).

Deploy a function with:

```bash
npx supabase functions deploy get-meal-suggestions
```

## Testing

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run type-check
```

(CI runs `npm run typecheck`, an identical alias.)

End-to-end tests use Playwright and read `TEST_USER_EMAIL` /
`TEST_USER_PASSWORD` from `.env`:

```bash
npm run test:e2e
```

> **Warning:** the e2e tests sign in as a real user and create and delete
> data. Point `.env` at a separate test Supabase project, not the one your
> family uses.

## Deployment

See [DOCKER_DEPLOY.md](DOCKER_DEPLOY.md) for building the Docker image and
running it on Unraid.
