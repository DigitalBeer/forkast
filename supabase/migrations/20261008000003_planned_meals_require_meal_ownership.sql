-- The planned_meals INSERT/UPDATE policies only checked that the meal *plan*
-- belonged to the caller, not the *meal*. A user could insert planned_meals
-- rows pointing at other users' meals directly via PostgREST, share the plan,
-- and the (service-role) /api/shared/[token] route would then return those
-- meals' names, ingredients and instructions. Require both.
begin;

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

commit;
