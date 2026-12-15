-- Saving a week used to insert a brand-new meal_plans row every time, so the
-- same week could have many plans (the UI always showed the newest). Saving
-- now overwrites the existing plan for that week, and this enforces it.
--
-- NOTE: this deletes the older duplicate plans for a week (their
-- planned_meals cascade). Only the newest plan per (user, week) is kept --
-- the one the planner was already showing. Any share links pointing at an
-- older duplicate are moved to the kept plan first so they keep working.
begin;

with ranked as (
  select id, user_id, start_date,
         first_value(id) over (partition by user_id, start_date
                               order by created_at desc, id desc) as keep_id
    from public.meal_plans
)
update public.meal_plan_shares s
   set meal_plan_id = r.keep_id
  from ranked r
 where s.meal_plan_id = r.id
   and r.id <> r.keep_id;

with ranked as (
  select id,
         row_number() over (partition by user_id, start_date
                            order by created_at desc, id desc) as rn
    from public.meal_plans
)
delete from public.meal_plans p
 using ranked r
 where p.id = r.id
   and r.rn > 1;

create unique index if not exists meal_plans_user_id_start_date_key
  on public.meal_plans (user_id, start_date);

commit;
