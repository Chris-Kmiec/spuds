-- =============================================================
-- SPUDS — host_stats: aggregate parties and reviews separately
--
-- host_stats joined a host's parties and their reviews in one query and
-- then de-duplicated with count(distinct ...). That is a cross join per
-- host: a host with 500 parties and 1,200 reviews makes 600,000 joined
-- rows (and a sort that spills to disk) to produce one row of three
-- numbers. Measured on local data at that scale: ~400 ms for one host and
-- ~400 ms for the 60-host lookup Discover does; under 1 ms each rewritten.
-- On today's live data (3 reviews) both already take under a millisecond,
-- so the rows the view returns must not change, and they don't.
--
-- Same view name, same columns, same types, same rows:
--   host_id       uuid          one row per profile, as before
--   events_hosted bigint        parties with status published or completed
--   avg_rating    numeric(3,2)  average rating, 0.00 with no reviews
--   review_count  bigint        each review counted once (migration 00030)
--
-- Each side is aggregated on its own, per host, with a lateral subquery,
-- so a host's parties never meet their reviews row by row, and asking for
-- one host or sixty costs one index lookup per host per table instead of a
-- pass over every review. Still a security-definer view on purpose (public
-- ratings; HANDOFF.md "Launch audit"): `create or replace` keeps the
-- owner, options and grants. Safe to run more than once.
-- =============================================================

create or replace view public.host_stats as
select
  p.id as host_id,
  coalesce(e.events_hosted, 0)::bigint as events_hosted,
  coalesce(r.avg_rating, 0)::numeric(3, 2) as avg_rating,
  coalesce(r.review_count, 0)::bigint as review_count
from public.profiles p
left join lateral (
  select count(*) as events_hosted
  from public.events ev
  where ev.host_id = p.id and ev.status in ('published', 'completed')
) e on true
left join lateral (
  select avg(rv.rating) as avg_rating, count(*) as review_count
  from public.reviews rv
  where rv.reviewed_user_id = p.id
) r on true;

comment on view public.host_stats is
  'Per-host party count and review average. Parties and reviews are aggregated separately per host; never join them to each other row by row.';
