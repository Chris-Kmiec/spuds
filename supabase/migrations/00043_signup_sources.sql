-- =============================================================
-- SPUDS — who brought each new member
--
-- Party links carry "?from=<username>" ("Dana invited you"), and that
-- survives sign-up, but it was never saved. So there was no way to tell
-- which links and which hosts bring people in.
--
-- signup_sources keeps one row per new member: the first party page they
-- opened after joining, and who invited them if the link said. It is
-- written once, by record_signup_source(), and never changed.
--
-- Only someone in their first week counts as new: after that, opening a
-- friend's link is just opening a link.
--
-- Each member can read their own row. Nobody else can, the inviter
-- included; the founder's numbers page reads totals through its own
-- admin-only function.
-- =============================================================

create table if not exists public.signup_sources (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  invited_by     uuid references public.profiles (id) on delete set null,
  first_event_id uuid references public.events (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists signup_sources_invited_by_idx on public.signup_sources (invited_by) where invited_by is not null;
create index if not exists signup_sources_first_event_idx on public.signup_sources (first_event_id) where first_event_id is not null;
alter table public.signup_sources enable row level security;

drop policy if exists "people can see their own signup source" on public.signup_sources;
create policy "people can see their own signup source" on public.signup_sources
  for select to authenticated
  using (user_id = auth.uid());
revoke all on public.signup_sources from anon, authenticated;
grant select on public.signup_sources to authenticated;

-- Called by the party page for a signed-in member in their first week.
-- Does nothing if they already have a row, aren't new, or there is nothing
-- real to record.
create or replace function public.record_signup_source(p_event uuid, p_from text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  joined timestamptz;
  inviter uuid;
  party uuid;
begin
  if me is null then
    return;
  end if;
  if exists (select 1 from signup_sources s where s.user_id = me) then
    return;
  end if;
  select created_at into joined from profiles where id = me;
  if joined is null or joined < now() - interval '7 days' then
    return;
  end if;

  -- A party they can actually see (so an id can't be used to probe for
  -- invite-only parties), and an inviter who exists and isn't them.
  select e.id into party from events e where e.id = p_event and public.can_see_party(e.id);
  if p_from is not null then
    select p.id into inviter from profiles p
     where p.username = lower(btrim(p_from)) and p.id <> me;
  end if;
  if party is null and inviter is null then
    return;
  end if;

  insert into signup_sources (user_id, invited_by, first_event_id)
  values (me, inviter, party)
  on conflict (user_id) do nothing;
end;
$$;
revoke execute on function public.record_signup_source(uuid, text) from public, anon;
grant execute on function public.record_signup_source(uuid, text) to authenticated;
