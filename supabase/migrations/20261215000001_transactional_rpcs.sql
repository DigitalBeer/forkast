-- Strategic Refactor 1: Transactional RPCs and data-integrity constraints.
-- Apply with `npx supabase db push` (never pushed automatically).

begin;

-- 1. Deduplicate any existing planned_meals sharing (meal_plan_id, planned_for_date, meal_type)
--    before enforcing slot uniqueness.
with ranked as (
  select id,
         row_number() over (
           partition by meal_plan_id, planned_for_date, meal_type
           order by id desc
         ) as rn
    from public.planned_meals
)
delete from public.planned_meals pm
 using ranked r
 where pm.id = r.id
   and r.rn > 1;

create unique index if not exists planned_meals_plan_date_type_key
  on public.planned_meals (meal_plan_id, planned_for_date, meal_type);

-- 2. Enforce that meals.ingredients (when jsonb) is always NULL or a JSON array.
do $$
declare
  v_data_type text;
begin
  select c.data_type
    into v_data_type
    from information_schema.columns c
   where c.table_schema = 'public'
     and c.table_name = 'meals'
     and c.column_name = 'ingredients';

  if v_data_type = 'jsonb' then
    update public.meals
       set ingredients = '[]'::jsonb
     where ingredients is not null
       and jsonb_typeof(ingredients) <> 'array';

    if not exists (
      select 1
        from pg_constraint
       where conname = 'meals_ingredients_is_array'
         and conrelid = 'public.meals'::regclass
    ) then
      alter table public.meals
        add constraint meals_ingredients_is_array
        check (ingredients is null or jsonb_typeof(ingredients) = 'array');
    end if;
  end if;
end $$;

-- 3. Atomically save a user's week plan, replacing its planned_meals (and
--    optionally recording 'planned' meal_history rows) in a single transaction.
create or replace function public.save_week_plan(
  p_start_date date,
  p_end_date date,
  p_planned_meals jsonb default '[]'::jsonb,
  p_record_history boolean default false
)
returns table (plan_id bigint, created boolean)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_plan_id bigint;
  v_created boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.meal_plans (user_id, start_date, end_date)
  values (v_user_id, p_start_date, p_end_date)
  on conflict (user_id, start_date)
  do update set end_date = excluded.end_date
  returning id, (xmax = 0) into v_plan_id, v_created;

  delete from public.planned_meals
   where meal_plan_id = v_plan_id;

  if p_planned_meals is not null
     and jsonb_typeof(p_planned_meals) = 'array'
     and jsonb_array_length(p_planned_meals) > 0 then
    insert into public.planned_meals (meal_plan_id, meal_id, planned_for_date, meal_type)
    select v_plan_id,
           (elem ->> 'meal_id')::uuid,
           (elem ->> 'planned_for_date')::date,
           elem ->> 'meal_type'
      from jsonb_array_elements(p_planned_meals) as elem
    on conflict (meal_plan_id, planned_for_date, meal_type)
    do update set meal_id = excluded.meal_id;

    if coalesce(p_record_history, false) then
      insert into public.meal_history (user_id, meal_id, action_type, additional_data)
      select v_user_id,
             pm.meal_id,
             'planned',
             jsonb_build_object(
               'date', pm.planned_for_date::text,
               'mealType', pm.meal_type,
               'source', 'meal-plan'
             )
        from public.planned_meals pm
       where pm.meal_plan_id = v_plan_id;
    end if;
  end if;

  return query select v_plan_id, v_created;
end $$;

revoke all on function public.save_week_plan(date, date, jsonb, boolean) from public, anon;
grant execute on function public.save_week_plan(date, date, jsonb, boolean) to authenticated;

-- 4. Atomically replace the authenticated user's pantry staples.
create or replace function public.replace_user_staples(
  p_staples jsonb default '[]'::jsonb
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_staples is null
     or jsonb_typeof(p_staples) <> 'array'
     or jsonb_array_length(p_staples) = 0 then
    delete from public.user_staples
     where user_id = v_user_id;
    return 0;
  end if;

  with incoming as (
    select distinct on (lower(trim(elem ->> 'ingredient_text')))
           lower(trim(elem ->> 'ingredient_text')) as ingredient_text,
           case
             when (elem ->> 'category') in ('spices', 'oils', 'grains', 'dairy', 'condiments', 'other')
               then elem ->> 'category'
             else 'other'
           end as category
      from jsonb_array_elements(p_staples) as elem
     where nullif(trim(elem ->> 'ingredient_text'), '') is not null
  )
  delete from public.user_staples us
   where us.user_id = v_user_id
     and not exists (
       select 1 from incoming i where i.ingredient_text = us.ingredient_text
     );

  with incoming as (
    select distinct on (lower(trim(elem ->> 'ingredient_text')))
           lower(trim(elem ->> 'ingredient_text')) as ingredient_text,
           case
             when (elem ->> 'category') in ('spices', 'oils', 'grains', 'dairy', 'condiments', 'other')
               then elem ->> 'category'
             else 'other'
           end as category
      from jsonb_array_elements(p_staples) as elem
     where nullif(trim(elem ->> 'ingredient_text'), '') is not null
  )
  insert into public.user_staples (user_id, ingredient_text, category)
  select v_user_id, i.ingredient_text, i.category
    from incoming i
  on conflict (user_id, ingredient_text)
  do update set category = excluded.category;

  select count(*)::integer
    into v_count
    from public.user_staples
   where user_id = v_user_id;

  return coalesce(v_count, 0);
end $$;

revoke all on function public.replace_user_staples(jsonb) from public, anon;
grant execute on function public.replace_user_staples(jsonb) to authenticated;

-- 5. Atomically mark a meal as cooked (bump usage_count, set last_prepared,
--    and insert a 'cooked' meal_history row).
create or replace function public.mark_meal_cooked(
  p_meal_id public.meals.id%type,
  p_prepared_at timestamptz default now(),
  p_additional_data jsonb default '{}'::jsonb
)
returns setof public.meals
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_meal public.meals%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  update public.meals
     set last_prepared = coalesce(p_prepared_at, now()),
         usage_count = coalesce(usage_count, 0) + 1
   where id = p_meal_id
     and user_id = v_user_id
  returning * into v_meal;

  if not found then
    raise exception 'meal not found' using errcode = 'P0002';
  end if;

  insert into public.meal_history (user_id, meal_id, action_type, additional_data)
  values (v_user_id, p_meal_id, 'cooked', coalesce(p_additional_data, '{}'::jsonb));

  return next v_meal;
end $$;

revoke all on function public.mark_meal_cooked(public.meals.id%type, timestamptz, jsonb) from public, anon;
grant execute on function public.mark_meal_cooked(public.meals.id%type, timestamptz, jsonb) to authenticated;

commit;
