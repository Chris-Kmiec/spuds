-- =============================================================
-- SPUDS — host analytics: party page views
-- One row per (party, viewer): signed-in viewers are keyed by user id,
-- logged-out visitors by a random id kept in their browser. So counts are
-- unique viewers, not raw page loads. The host's own visits never count.
--
-- The table has RLS on and no policies: nobody reads or writes it
-- directly. Writes go through record_party_view(); hosts read aggregates
-- for their own parties through host_party_views().
-- =============================================================

create table if not exists public.party_views (
  event_id uuid not null references public.events (id) on delete cascade,
  viewer_key text not null check (char_length(viewer_key) between 8 and 64),
  user_id uuid references public.profiles (id) on delete set null,
  first_viewed_at timestamptz not null default now(),
  primary key (event_id, viewer_key)
);

alter table public.party_views enable row level security;
revoke all on public.party_views from anon, authenticated;

create or replace function public.record_party_view(p_event_id uuid, p_visitor_id text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  key text;
begin
  -- Hosts looking at their own party aren't audience.
  if exists (select 1 from events where id = p_event_id and host_id = uid) then
    return;
  end if;
  if not exists (select 1 from events where id = p_event_id and status in ('published', 'completed')) then
    return;
  end if;

  key := coalesce('u:' || uid::text, 'a:' || left(p_visitor_id, 60));
  if key is null or char_length(key) < 8 then
    return;
  end if;

  insert into party_views (event_id, viewer_key, user_id)
  values (p_event_id, key, uid)
  on conflict do nothing;
end;
$$;

create or replace function public.host_party_views()
returns table (event_id uuid, viewers bigint)
language sql
stable
security definer set search_path = public
as $$
  select v.event_id, count(*)::bigint
  from party_views v
  join events e on e.id = v.event_id
  where e.host_id = auth.uid()
  group by v.event_id;
$$;

revoke all on function public.record_party_view(uuid, text) from public;
revoke all on function public.host_party_views() from public;
grant execute on function public.record_party_view(uuid, text) to anon, authenticated;
grant execute on function public.host_party_views() to authenticated;
