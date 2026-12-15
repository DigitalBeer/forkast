-- Two problems with public.profiles, both visible from the browser using
-- only the public anon key:
--
-- 1. Profiles were readable by anonymous requests (an anon-key HEAD request
--    returned every row), exposing email, full_name and subscription status.
--    Usually this is Supabase's starter policy
--    "Public profiles are viewable by everyone" (using (true)).
-- 2. A signed-in user could UPDATE their own row's subscription_status (and
--    stripe_customer_id), i.e. grant themselves premium without paying.
--
-- Fix: drop any always-true policy, make sure the own-row policies exist,
-- and add a trigger so only privileged roles (service_role from the Stripe
-- webhook, or the dashboard/SQL editor) can change the billing columns.
begin;

alter table public.profiles enable row level security;

-- Drop every policy on profiles that grants access unconditionally.
do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = 'profiles'
       and (coalesce(qual, '') = 'true' or coalesce(with_check, '') = 'true')
  loop
    execute format('drop policy %I on public.profiles', p.policyname);
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'profiles' and policyname = 'Users can view their own profile') then
    create policy "Users can view their own profile" on public.profiles
      for select to authenticated using (auth.uid() = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'profiles' and policyname = 'Users can insert their own profile') then
    create policy "Users can insert their own profile" on public.profiles
      for insert to authenticated with check (auth.uid() = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'profiles' and policyname = 'Users can update their own profile') then
    create policy "Users can update their own profile" on public.profiles
      for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
  end if;
end $$;

-- Billing columns may only be changed by privileged roles. API requests run
-- as `anon` or `authenticated`; the webhook runs as `service_role`; the
-- dashboard SQL editor runs as `postgres`.
create or replace function public.protect_profile_billing_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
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

-- One Stripe customer maps to at most one profile (the webhook looks profiles
-- up by customer id with .single()).
create unique index if not exists profiles_stripe_customer_id_key
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

commit;
