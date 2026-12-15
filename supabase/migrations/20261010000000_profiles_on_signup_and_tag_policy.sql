-- 1. Every user gets a profile row at sign-up.
--
-- Nothing created public.profiles rows automatically, so a user who never
-- opened the profile page had none. The Stripe webhook then updated zero rows
-- (no error) and a paying user stayed on the free plan; the meal cap and
-- premium checks also read a missing row as "free".
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill users who signed up before this trigger existed.
insert into public.profiles (id, email)
select u.id, u.email
  from auth.users u
 where not exists (select 1 from public.profiles p where p.id = u.id);

-- 2. "Tags_Insert" let any signed-in user insert a tag with any user_id
-- (policies are OR'd, so the stricter "Users can insert their own tags"
-- policy did not help). Drop it.
drop policy if exists "Tags_Insert" on public.tags;
