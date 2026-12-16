-- Smart Shopping List 2.0: persistent item states, custom items, and shared shopping list flag.
-- Do NOT push automatically; owner applies migrations.

-- 1. Persistent checked & have-it overrides per meal plan item
create table if not exists public.shopping_list_item_states (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  meal_plan_id bigint not null references public.meal_plans(id) on delete cascade,
  item_key text not null,
  is_checked boolean not null default false,
  have_it_override boolean,
  updated_at timestamptz not null default now(),
  unique (meal_plan_id, item_key)
);

create index if not exists idx_shopping_list_item_states_meal_plan_id
  on public.shopping_list_item_states (meal_plan_id);

alter table public.shopping_list_item_states enable row level security;

create policy "Users can view their own shopping list item states"
  on public.shopping_list_item_states
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

create policy "Users can insert their own shopping list item states"
  on public.shopping_list_item_states
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

create policy "Users can update their own shopping list item states"
  on public.shopping_list_item_states
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

create policy "Users can delete their own shopping list item states"
  on public.shopping_list_item_states
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

-- 2. Custom shopping list items per meal plan
create table if not exists public.shopping_list_custom_items (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  meal_plan_id bigint not null references public.meal_plans(id) on delete cascade,
  name text not null,
  quantity numeric not null default 1,
  unit text not null default '',
  category text not null default 'other',
  is_checked boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_shopping_list_custom_items_meal_plan_id
  on public.shopping_list_custom_items (meal_plan_id);

alter table public.shopping_list_custom_items enable row level security;

create policy "Users can view their own custom shopping list items"
  on public.shopping_list_custom_items
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

create policy "Users can insert their own custom shopping list items"
  on public.shopping_list_custom_items
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

create policy "Users can update their own custom shopping list items"
  on public.shopping_list_custom_items
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

create policy "Users can delete their own custom shopping list items"
  on public.shopping_list_custom_items
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meal_plans mp
      where mp.id = meal_plan_id
        and mp.user_id = auth.uid()
    )
  );

-- 3. Shareable shopping list flag on meal_plan_shares
alter table public.meal_plan_shares
  add column if not exists include_shopping_list boolean not null default false;
