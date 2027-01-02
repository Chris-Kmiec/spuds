-- 00051: a party's timezone must be real, and no end time means four hours.
--
-- What was wrong:
--   1. events.timezone took any text. Anyone signed in could post a public
--      party through the API with a made-up timezone; formatting its date
--      then threw on every page that listed it, and the after-party job
--      failed for everyone.
--   2. The end time is optional, and three rules treated a party without one
--      as over the moment it started: no more RSVPs, reviews open at once,
--      and no notice to guests if it was cancelled. Check-in (00046) already
--      counts four hours, and so does the app (partyEnd in map-pins.ts).
--
-- What changes: only the lines described above. The bodies are otherwise
-- the ones from 00034, 00031, 00048 and 00038.
--
-- Order: safe before or after the code that goes with it. Numbered 00051
-- because open branches already use 00049 and 00050.

create or replace function private.guard_party_fields()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Staff and scheduled jobs (no signed-in user) may do as they like.
  if auth.uid() is null then
    return new;
  end if;

  -- Featuring is an editorial choice, not the host's.
  if tg_op = 'INSERT' then
    new.featured := false;
  else
    new.featured := old.featured;
  end if;

  -- Hosting "for a clan" needs membership of that clan.
  if new.community_id is not null
     and (tg_op = 'INSERT' or new.community_id is distinct from old.community_id)
     and not exists (
       select 1 from community_members m
        where m.community_id = new.community_id and m.user_id = new.host_id
     ) then
    raise exception 'Join the clan before hosting a party for it.' using errcode = 'P0001';
  end if;

  -- A made-up timezone breaks every page and job that formats this party's
  -- date, so it has to be one the database knows by name. ("at time zone"
  -- alone would accept rules like XYZ+5, which browsers reject.)
  if (tg_op = 'INSERT' or new.timezone is distinct from old.timezone)
     and not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'We don''t recognise that timezone.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;
revoke execute on function private.guard_party_fields() from public, anon, authenticated;

create or replace function private.enforce_rsvp_rules()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  party record;
  going_count integer;
  joining boolean;
begin
  -- Only the guest's own writes are checked here.
  if auth.uid() is null or auth.uid() <> new.user_id then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- An RSVP belongs to one person at one party, for good.
    if new.event_id <> old.event_id or new.user_id <> old.user_id then
      raise exception 'An RSVP can''t be moved to another party.' using errcode = 'P0001';
    end if;
    -- The place in line is the database's to keep.
    new.joined_at := old.joined_at;
  end if;

  -- Extra guests: the RSVP sheet offers up to +3.
  new.guests := least(greatest(coalesce(new.guests, 0), 0), 4);

  -- The app saves an RSVP as an upsert: Postgres runs the INSERT triggers
  -- first, finds the existing row, then runs the UPDATE triggers. When a
  -- row already exists this insert is about to become that update (or fail
  -- as a duplicate), so the decision belongs to the update pass, which can
  -- see what the guest holds today. Judging it here would count the guest's
  -- own spot against them and bump a confirmed guest to the waitlist.
  if tg_op = 'INSERT' and exists (
    select 1 from event_attendees
     where event_id = new.event_id and user_id = new.user_id
  ) then
    return new;
  end if;

  -- Taking, or asking for, a place they don't already hold.
  joining := new.status in ('going', 'waitlist', 'requested')
    and (tg_op = 'INSERT' or old.status not in ('going', 'waitlist', 'requested'));

  if joining or (new.status = 'going' and tg_op = 'UPDATE' and old.status <> 'going') then
    -- Lock the party so two people can't both take the last spot.
    select id, status, capacity, start_time, end_time
      into party
      from events
     where id = new.event_id
       for update;

    if party.id is null or party.status <> 'published'
       or coalesce(party.end_time, party.start_time + interval '4 hours') < now() then
      raise exception 'This party isn''t open for RSVPs.' using errcode = 'P0001';
    end if;

    -- Coming back after cancelling: to the back of the line.
    if tg_op = 'UPDATE' and joining then
      new.joined_at := now();
    end if;

    -- A full party means the waitlist, whatever was asked for. (On approval
    -- parties enforce_join_mode has already turned a new "going" into
    -- "requested", and kept an approved guest where the host put them.)
    if new.status = 'going' then
      select count(*) into going_count
        from event_attendees
       where event_id = new.event_id and status = 'going' and id <> new.id;
      if going_count >= party.capacity then
        new.status := 'waitlist';
      end if;
    end if;
  end if;

  return new;
end;
$$;
revoke execute on function private.enforce_rsvp_rules() from public, anon, authenticated;

create or replace function public.can_review(p_event uuid, p_host uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select not private.is_blocked(auth.uid(), p_host)
     and exists (
    select 1
      from events e
      join event_attendees a on a.event_id = e.id
     where e.id = p_event
       and e.host_id = p_host
       and e.status in ('published', 'completed')
       and coalesce(e.end_time, e.start_time + interval '4 hours') < now()
       and a.user_id = auth.uid()
       and a.status = 'going'
  );
$$;
revoke execute on function public.can_review(uuid, uuid) from public;
grant execute on function public.can_review(uuid, uuid) to anon, authenticated;

create or replace function private.notify_party_cancelled()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  host_name text;
begin
  -- Only a live, upcoming party being cancelled. Not drafts, not parties
  -- that are already over, not a second cancel.
  if not (old.status = 'published' and new.status = 'cancelled')
     or coalesce(new.end_time, new.start_time + interval '4 hours') < now() then
    return new;
  end if;

  select coalesce(display_name, username) into host_name
    from profiles where id = new.host_id;

  insert into notifications (user_id, actor_id, type, event_id, body, link)
  select a.user_id, new.host_id, 'party_cancelled', new.id,
         host_name || ' cancelled ' || new.title || ' ('
           || to_char(new.start_time at time zone coalesce(new.timezone, 'America/Detroit'), 'Dy, Mon FMDD')
           || ')',
         '/discover'
    from event_attendees a
   where a.event_id = new.id
     and a.status in ('going', 'waitlist', 'requested')
     and a.user_id <> new.host_id;

  return new;
end;
$$;
revoke execute on function private.notify_party_cancelled() from public, anon, authenticated;
