-- record_meal_history was SECURITY DEFINER (bypasses RLS) and accepted any
-- meal id, so a user could write history rows against other users' meals,
-- which the suggestions edge function then read. create_meal_plan_with_history
-- had the same problem for planned_meals and is not called by the app.
--
-- The parameter type follows meal_history.meal_id (uuid in production, bigint
-- in the original migrations), so this works against either.
begin;

-- Drop every overload of both functions, whatever their argument types.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('record_meal_history', 'create_meal_plan_with_history')
  loop
    execute format('drop function %s', f.sig);
  end loop;
end $$;

create function public.record_meal_history(
  p_meal_id public.meal_history.meal_id%type,
  p_action_type text,
  p_additional_data jsonb default '{}'::jsonb
) returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.meals where id = p_meal_id and user_id = auth.uid()
  ) then
    raise exception 'meal not found' using errcode = 'P0002';
  end if;

  insert into public.meal_history (user_id, meal_id, action_type, additional_data)
  values (auth.uid(), p_meal_id, p_action_type, coalesce(p_additional_data, '{}'::jsonb));
end $$;

revoke all on function public.record_meal_history from public, anon;
grant execute on function public.record_meal_history to authenticated;

commit;
