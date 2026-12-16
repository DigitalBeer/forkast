begin;

alter table public.meals
  add column if not exists prep_time_minutes integer check (prep_time_minutes is null or prep_time_minutes >= 0),
  add column if not exists cook_time_minutes integer check (cook_time_minutes is null or cook_time_minutes >= 0),
  add column if not exists servings integer check (servings is null or servings > 0);

commit;
