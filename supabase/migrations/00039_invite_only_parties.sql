-- =============================================================
-- SPUDS — invite-only parties
--
-- A host can make a party invite-only. It is then hidden from Discover, the
-- map, clan pages, the landing page, profiles and friend alerts, and can be
-- seen only by the host, by people the host invited, and by its guests.
--
-- How an invitation works: each invite-only party has a secret code that
-- only its host can read. The host shares a link carrying the code. A
-- signed-in person who opens that link is recorded in event_invite_access,
-- and from then on the database lets them see the party and RSVP. Guests
-- never see the code, so they have no invite of their own to pass on; if
-- the host's link is forwarded, whoever opens it must sign in and the host
-- sees them (event_invite_access is readable by the host).
--
-- Invite-only is separate from "Request to join" (events.join_mode): a host
-- can use either, both or neither.
--
-- The hiding is enforced here, in row-level security, the same way private
-- addresses are (00018), not only in the app.
-- =============================================================

alter table public.events
  add column if not exists visibility text not null default 'public';
alter table public.events drop constraint if exists events_visibility_check;
alter table public.events add constraint events_visibility_check
  check (visibility in ('public', 'invite'));

-- ---------- the host's secret code ----------
create table if not exists public.event_invites (
  event_id   uuid primary key references public.events (id) on delete cascade,
  code       text not null default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
alter table public.event_invites enable row level security;

drop policy if exists "hosts can read their invite code" on public.event_invites;
create policy "hosts can read their invite code" on public.event_invites
  for select to authenticated
  using (exists (select 1 from public.events e
                  where e.id = event_invites.event_id and e.host_id = auth.uid()));
-- No insert, update or delete policies: rows are written only by the
-- trigger and functions below.
revoke all on public.event_invites from anon, authenticated;
grant select on public.event_invites to authenticated;

-- ---------- who has opened an invitation ----------
create table if not exists public.event_invite_access (
  event_id   uuid not null references public.events (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_invite_access_user_idx on public.event_invite_access (user_id);
alter table public.event_invite_access enable row level security;

drop policy if exists "invited people and the host can see invitations" on public.event_invite_access;
create policy "invited people and the host can see invitations" on public.event_invite_access
  for select to authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.events e
                     where e.id = event_invite_access.event_id and e.host_id = auth.uid()));
revoke all on public.event_invite_access from anon, authenticated;
grant select on public.event_invite_access to authenticated;

-- Every invite-only party gets a code, whenever it becomes invite-only.
create or replace function private.ensure_party_invite()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.visibility = 'invite' then
    insert into event_invites (event_id) values (new.id)
    on conflict (event_id) do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function private.ensure_party_invite() from public, anon, authenticated;

drop trigger if exists ensure_party_invite on public.events;
create trigger ensure_party_invite
  after insert or update of visibility on public.events
  for each row execute function private.ensure_party_invite();

-- ---------- may the caller see this party? ----------
-- Used by the policies below, so it must be callable by everyone; it only
-- ever answers about the caller. Security definer so that reading the two
-- tables here doesn't loop back through their own policies.
create or replace function public.can_see_party(p_event uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from events e
     where e.id = p_event
       and (e.visibility = 'public'
            or e.host_id = auth.uid()
            or exists (select 1 from event_invite_access x
                        where x.event_id = e.id and x.user_id = auth.uid())
            or exists (select 1 from event_attendees a
                        where a.event_id = e.id and a.user_id = auth.uid()))
  );
$$;
revoke execute on function public.can_see_party(uuid) from public;
grant execute on function public.can_see_party(uuid) to anon, authenticated;

drop policy if exists "published events are viewable by everyone" on public.events;
create policy "published events are viewable by everyone" on public.events
  for select
  using (
    auth.uid() = host_id
    or (status = 'published'
        and (visibility = 'public' or public.can_see_party(id)))
  );

-- The guest list of an invite-only party is as private as the party.
drop policy if exists "attendee lists are viewable by everyone" on public.event_attendees;
create policy "attendee lists are viewable by everyone" on public.event_attendees
  for select
  using (
    user_id = auth.uid()
    or exists (select 1 from public.events e
                where e.id = event_attendees.event_id and e.host_id = auth.uid())
    or (status in ('going', 'waitlist', 'cancelled')
        and public.can_see_party(event_id))
  );

-- ---------- opening an invitation ----------
-- Called by the app when a signed-in person opens the host's link. True if
-- they may now see the party. Wrong codes simply return false.
create or replace function public.redeem_party_invite(p_event uuid, p_code text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  host uuid;
begin
  if me is null or p_code is null then
    return false;
  end if;

  select e.host_id into host
    from events e
    join event_invites i on i.event_id = e.id
   where e.id = p_event
     and e.visibility = 'invite'
     and e.status = 'published'
     and i.code = p_code;
  if host is null then
    return false;
  end if;
  if host = me then
    return true;
  end if;
  -- A block between the two closes the door, as it does for RSVPs.
  if private.is_blocked(me, host) then
    return false;
  end if;

  insert into event_invite_access (event_id, user_id) values (p_event, me)
  on conflict (event_id, user_id) do nothing;
  return true;
end;
$$;
revoke execute on function public.redeem_party_invite(uuid, text) from public, anon;
grant execute on function public.redeem_party_invite(uuid, text) to authenticated;

-- A new code: the old link stops working for anyone who hasn't opened it
-- yet. People already let in keep their place.
create or replace function public.reset_party_invite(p_event uuid)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  fresh text := replace(gen_random_uuid()::text, '-', '');
begin
  if not exists (select 1 from events e where e.id = p_event and e.host_id = auth.uid()) then
    raise exception 'Only the host can reset the invite link.' using errcode = 'P0001';
  end if;
  update event_invites set code = fresh, created_at = now() where event_id = p_event;
  if not found then
    raise exception 'This party isn''t invite-only.' using errcode = 'P0001';
  end if;
  return fresh;
end;
$$;
revoke execute on function public.reset_party_invite(uuid) from public, anon;
grant execute on function public.reset_party_invite(uuid) to authenticated;

-- ---------- RSVPs need an invitation ----------
-- Runs between enforce_block_rsvp and enforce_join_mode (triggers fire in
-- name order). Knowing a party's id is not enough to join it.
create or replace function private.enforce_invite_only()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    return new; -- staff, jobs, and the host acting on a guest's row
  end if;
  if exists (select 1 from events e
              where e.id = new.event_id and e.visibility = 'invite' and e.host_id <> new.user_id)
     and not exists (select 1 from event_invite_access x
                      where x.event_id = new.event_id and x.user_id = new.user_id)
     and not exists (select 1 from event_attendees a
                      where a.event_id = new.event_id and a.user_id = new.user_id) then
    raise exception 'This party is invite-only. Ask the host for an invite link.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.enforce_invite_only() from public, anon, authenticated;

drop trigger if exists enforce_invite_only on public.event_attendees;
create trigger enforce_invite_only
  before insert on public.event_attendees
  for each row execute function private.enforce_invite_only();

-- ---------- no friend alerts for invite-only parties ----------
create or replace function private.notify_followers_going()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  actor_name text;
begin
  if new.status <> 'going'
     or (tg_op = 'UPDATE' and old.status = 'going') then
    return new;
  end if;

  select coalesce(display_name, username) into actor_name
    from public.profiles where id = new.user_id;

  insert into public.notifications (user_id, actor_id, type, event_id, body, link)
  select f.follower_id, new.user_id, 'friend_going', e.id,
         actor_name || ' is going to ' || e.title,
         '/events/' || e.id
    from public.follows f
    join public.events e on e.id = new.event_id
   where f.following_id = new.user_id
     and e.status = 'published'
     and e.visibility = 'public'
     and e.start_time > now()
     and f.follower_id <> e.host_id
     -- already going or waitlisted: they know
     and not exists (
       select 1 from public.event_attendees a
        where a.event_id = e.id and a.user_id = f.follower_id
          and a.status in ('going', 'waitlist'))
     -- one alert per party, however many friends join
     and not exists (
       select 1 from public.notifications n
        where n.user_id = f.follower_id and n.event_id = e.id
          and n.type = 'friend_going')
     and not private.is_blocked(f.follower_id, new.user_id)
     and not private.is_blocked(f.follower_id, e.host_id);

  return new;
end;
$$;
revoke execute on function private.notify_followers_going() from public, anon, authenticated;

-- ---------- repeating parties stay invite-only ----------
-- The next party in a series keeps its visibility, and the people who came
-- last time (who are told about it) can see it without a new invitation.
create or replace function public.create_next_parties()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  s record;
  loc event_locations;
  next_start timestamptz;
  new_id uuid;
  made integer := 0;
begin
  for s in
    select distinct on (ps.id)
           ps.frequency, e.*
      from party_series ps
      join events e on e.series_id = ps.id and e.host_id = ps.host_id
     where ps.active
     order by ps.id, e.start_time desc
  loop
    -- Wait until the latest party in the series is over.
    continue when coalesce(s.end_time, s.start_time + interval '3 hours') > now();

    -- Skip dates already past (e.g. the job was paused for a while).
    next_start := next_party_start(s.start_time, s.timezone, s.frequency);
    while next_start <= now() loop
      next_start := next_party_start(next_start, s.timezone, s.frequency);
    end loop;

    select * into loc from event_locations where event_id = s.id;

    insert into events (
      host_id, community_id, series_id, title, description, image_url,
      event_type, games, platforms, start_time, end_time, timezone,
      location_name, address, latitude, longitude, capacity, price,
      skill_level, equipment, rules, join_mode, visibility, status
    ) values (
      s.host_id, s.community_id, s.series_id, s.title, s.description, s.image_url,
      s.event_type, s.games, s.platforms, next_start,
      next_start + (s.end_time - s.start_time), s.timezone,
      s.location_name, loc.address, loc.latitude, loc.longitude, s.capacity, s.price,
      s.skill_level, s.equipment, s.rules, s.join_mode, s.visibility, 'published'
    )
    on conflict (series_id, start_time) where series_id is not null do nothing
    returning id into new_id;

    continue when new_id is null;
    made := made + 1;

    if s.visibility = 'invite' then
      insert into event_invite_access (event_id, user_id)
      select new_id, a.user_id
        from event_attendees a
       where a.event_id = s.id and a.status = 'going' and a.user_id <> s.host_id
      on conflict (event_id, user_id) do nothing;
    end if;

    insert into notifications (user_id, type, event_id, body, link)
    select a.user_id, 'party_repeat', new_id,
           'The next ' || s.title || ' is up for '
             || to_char(next_start at time zone s.timezone, 'Dy, Mon FMDD')
             || '. Save your spot.',
           '/events/' || new_id
      from event_attendees a
     where a.event_id = s.id
       and a.status = 'going'
       and a.user_id <> s.host_id
    on conflict (user_id, event_id) where type = 'party_repeat' do nothing;
  end loop;

  return made;
end;
$$;
revoke execute on function public.create_next_parties() from public, anon, authenticated;

create index if not exists events_visibility_idx on public.events (visibility) where visibility = 'invite';
