-- Strategic Refactor 4: Scalable, k-anonymous collaborative recommendations.
-- Apply with `npx supabase db push` (never pushed automatically).

begin;

-- Expression index for fast case-insensitive cross-user meal-name matching.
create index if not exists idx_meals_lower_name_user_id
  on public.meals (lower(trim(name)), user_id);

-- Computes recommendations inside Postgres without shipping full meal tables
-- across the wire, and enforces a minimum k-anonymity threshold
-- (`p_min_source_users`, default 3) so a single user's private meal names are
-- never disclosed. Restricted to service_role (invoked by the edge function).
create or replace function public.get_user_recommendations(
  p_user_id uuid,
  p_limit integer default 5,
  p_min_source_users integer default 3
)
returns table (
  meal_name text,
  reason text,
  score numeric,
  source_user_count integer
)
language sql
security definer
set search_path = public
as $$
  with my_meals as (
    select lower(trim(m.name)) as norm_name,
           min(m.name) as display_name
      from public.meals m
     where m.user_id = p_user_id
       and nullif(trim(m.name), '') is not null
     group by lower(trim(m.name))
  ),
  my_count as (
    select count(*)::integer as cnt from my_meals
  ),
  candidate_users as (
    select m.user_id,
           count(distinct lower(trim(m.name)))::integer as shared_count
      from public.meals m
      join my_meals mm on lower(trim(m.name)) = mm.norm_name
     where m.user_id <> p_user_id
     group by m.user_id
     order by shared_count desc
     limit 200
  ),
  candidate_meals as (
    select m.user_id,
           lower(trim(m.name)) as norm_name,
           min(m.name) as display_name
      from public.meals m
      join candidate_users cu on cu.user_id = m.user_id
     where nullif(trim(m.name), '') is not null
     group by m.user_id, lower(trim(m.name))
  ),
  user_stats as (
    select cm.user_id,
           count(*) filter (where mm.norm_name is not null)::integer as shared_count,
           count(*)::integer as their_count,
           (select cnt from my_count) as my_count,
           array_remove(
             array_agg(mm.display_name order by mm.display_name)
               filter (where mm.norm_name is not null),
             null
           ) as common_names
      from candidate_meals cm
      left join my_meals mm on mm.norm_name = cm.norm_name
     group by cm.user_id
  ),
  top_users as (
    select us.user_id,
           (
             us.shared_count::numeric /
             nullif(us.my_count + us.their_count - us.shared_count, 0)
           ) as similarity,
           us.common_names[1:2] as sample_common
      from user_stats us
     where us.shared_count > 0
       and (us.my_count + us.their_count - us.shared_count) > 0
     order by similarity desc
     limit 20
  ),
  active_dismissals as (
    select distinct lower(trim(rd.meal_name)) as norm_name
      from public.recommendation_dismissals rd
     where rd.user_id = p_user_id
       and (rd.expires_at is null or rd.expires_at >= now())
  ),
  scored as (
    select cm.norm_name,
           min(cm.display_name) as meal_name,
           round(sum(tu.similarity), 2) as score,
           count(distinct cm.user_id)::integer as source_user_count,
           (
             select tu2.sample_common
               from top_users tu2
               join candidate_meals cm2
                 on cm2.user_id = tu2.user_id
                and cm2.norm_name = cm.norm_name
              order by tu2.similarity desc
              limit 1
           ) as top_common
      from candidate_meals cm
      join top_users tu on tu.user_id = cm.user_id
     where not exists (select 1 from my_meals mm where mm.norm_name = cm.norm_name)
       and not exists (select 1 from active_dismissals ad where ad.norm_name = cm.norm_name)
     group by cm.norm_name
    having count(distinct cm.user_id) >= greatest(coalesce(p_min_source_users, 3), 1)
  )
  select s.meal_name,
         case
           when coalesce(array_length(s.top_common, 1), 0) > 0
             then 'Users who like ' || array_to_string(s.top_common, ' and ') || ' also enjoy this'
           else 'Based on your overall taste profile'
         end as reason,
         s.score,
         s.source_user_count
    from scored s
   order by s.score desc, s.source_user_count desc, s.meal_name asc
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

revoke all on function public.get_user_recommendations(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.get_user_recommendations(uuid, integer, integer) to service_role;

commit;
