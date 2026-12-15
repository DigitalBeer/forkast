-- public.tags has no migration of its own and was readable with the public
-- anon key (an anon-key HEAD request returned every user's tags). Tags are
-- per-user (src/hooks/useTags.ts inserts user_id), so scope every operation
-- to the owner.
begin;

alter table public.tags enable row level security;

do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = 'tags'
       and (coalesce(qual, '') = 'true' or coalesce(with_check, '') = 'true')
  loop
    execute format('drop policy %I on public.tags', p.policyname);
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'tags' and policyname = 'Users can view their own tags') then
    create policy "Users can view their own tags" on public.tags
      for select to authenticated using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'tags' and policyname = 'Users can insert their own tags') then
    create policy "Users can insert their own tags" on public.tags
      for insert to authenticated with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'tags' and policyname = 'Users can update their own tags') then
    create policy "Users can update their own tags" on public.tags
      for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'tags' and policyname = 'Users can delete their own tags') then
    create policy "Users can delete their own tags" on public.tags
      for delete to authenticated using (auth.uid() = user_id);
  end if;
end $$;

commit;
