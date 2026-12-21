-- =============================================================
-- SPUDS — host review counts were multiplied by parties hosted
--
-- host_stats joins a host's parties and their reviews in one query, so
-- every review was counted once per party: a host with 3 reviews and 4
-- parties showed "12 reviews" on every party page. The average was right
-- (repeating each rating the same number of times doesn't move it); only
-- the count was wrong. Count each review once.
--
-- Same columns and types as before, so the app needs no change.
-- =============================================================

create or replace view public.host_stats as
select
  p.id as host_id,
  count(distinct e.id) filter (where e.status in ('published', 'completed')) as events_hosted,
  coalesce(avg(r.rating), 0)::numeric(3, 2) as avg_rating,
  count(distinct r.id) as review_count
from public.profiles p
left join public.events e on e.host_id = p.id
left join public.reviews r on r.reviewed_user_id = p.id
group by p.id;
