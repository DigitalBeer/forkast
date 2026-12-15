-- Security RLS hardening & missing production indexes.
-- Apply with `npx supabase db push` (never pushed automatically).

-- 1. Harden meal_plan_shares UPDATE policy: verify the target meal_plan_id
--    still belongs to auth.uid(), preventing a user from re-pointing an
--    existing share row at another user's meal plan.
drop policy if exists "Users can update their own meal plan shares" on public.meal_plan_shares;
create policy "Users can update their own meal plan shares" on public.meal_plan_shares
  for update
  to authenticated
  using (created_by = auth.uid())
  with check (
    created_by = auth.uid()
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_shares.meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

-- 2. Harden meal_history INSERT policy: require ownership of the referenced
--    meal so direct PostgREST inserts cannot bypass record_meal_history's
--    ownership check.
drop policy if exists "Users can insert their own meal history" on public.meal_history;
create policy "Users can insert their own meal history" on public.meal_history
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meals m
      where m.id = meal_history.meal_id
        and m.user_id = auth.uid()
    )
  );

-- 3. Add missing indexes for hot user-scoped queries and foreign keys.
create index if not exists idx_meals_user_id_created_at
  on public.meals (user_id, created_at desc);

create index if not exists idx_tags_user_id
  on public.tags (user_id);

create index if not exists idx_meal_plan_shares_created_by
  on public.meal_plan_shares (created_by);

create index if not exists idx_recommendation_dismissals_user_expires
  on public.recommendation_dismissals (user_id, expires_at);

create index if not exists idx_meal_history_user_action_date
  on public.meal_history (user_id, action_date desc);

-- 4. Drop redundant single-column indexes already covered by leading columns
--    of composite or unique indexes.
drop index if exists public.idx_meal_plans_user_id;
drop index if exists public.idx_meal_plan_shares_token;
drop index if exists public.idx_user_staples_user_id;
drop index if exists public.idx_recommendation_dismissals_user_id;
