-- =============================================================
-- SPUDS — guests check themselves in
--
-- Until now only the host could mark who came. A guest at the door had no
-- reason to open Spuds, and the "who showed up" numbers depended on hosts
-- remembering. Now a going guest can tap "I'm here".
--
-- Rules, enforced here:
--   * only for yourself, and only if your RSVP is "going"
--   * from 30 minutes before the start until the party ends (four hours
--     after the start when no end time was set). The host's own check-in
--     keeps its longer window, for tidying up afterwards.
--   * one tap, no code to scan. It is an honest system. The host has
--     nothing to do; they can still fix the list from their guest page.
--   * a guest can undo their own tap, but not a check-in the host made.
--
-- checked_in_by records who did it ('self' or 'host'), so the founder's
-- numbers can tell a host-confirmed arrival from a self-reported one.
-- =============================================================

alter table public.event_attendees add column if not exists checked_in_by text;
alter table public.event_attendees drop constraint if exists event_attendees_checked_in_by_check;
alter table public.event_attendees add constraint event_attendees_checked_in_by_check
  check (checked_in_by is null or checked_in_by in ('host', 'self'));

-- Existing check-ins were all made by hosts.
update public.event_attendees set checked_in_by = 'host'
 where checked_in_at is not null and checked_in_by is null;

-- Neither column can be written directly; only the two functions below.
create or replace function public.protect_checked_in_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('spuds.attendance_write', true), '') <> 'on' then
    if tg_op = 'INSERT' then
      new.checked_in_at := null;
      new.checked_in_by := null;
    else
      new.checked_in_at := old.checked_in_at;
      new.checked_in_by := old.checked_in_by;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.protect_checked_in_at() from public, anon, authenticated;

-- The host's check-in, as before, now noting that the host did it.
create or replace function public.set_attendance(p_attendee_id uuid, p_present boolean)
returns timestamptz
language plpgsql
security definer set search_path = public
as $$
declare
  a record;
  stamp timestamptz;
begin
  select ea.id, ea.status, e.host_id, e.status as event_status,
         e.start_time, coalesce(e.end_time, e.start_time) as end_time
    into a
    from event_attendees ea
    join events e on e.id = ea.event_id
   where ea.id = p_attendee_id;

  if a.id is null or a.host_id is distinct from auth.uid() then
    raise exception 'Only the host can check guests in.';
  end if;
  if a.event_status not in ('published', 'completed') then
    raise exception 'This party isn''t running.';
  end if;
  if a.status <> 'going' then
    raise exception 'Only confirmed guests can be checked in.';
  end if;
  if now() < a.start_time - interval '1 hour'
     or now() > a.end_time + interval '7 days' then
    raise exception 'Check-in opens an hour before the party and closes a week after.';
  end if;

  stamp := case when p_present then now() else null end;

  perform set_config('spuds.attendance_write', 'on', true);
  update event_attendees
     set checked_in_at = case when p_present then coalesce(checked_in_at, stamp) end,
         -- Confirming someone who tapped "I'm here" makes it host-confirmed.
         checked_in_by = case when p_present then 'host' end
   where id = p_attendee_id
  returning checked_in_at into stamp;
  perform set_config('spuds.attendance_write', 'off', true);

  return stamp;
end;
$$;
revoke execute on function public.set_attendance(uuid, boolean) from public, anon;
grant execute on function public.set_attendance(uuid, boolean) to authenticated;

-- "I'm here", and its undo.
create or replace function public.check_in_myself(p_event uuid, p_here boolean default true)
returns timestamptz
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a record;
  stamp timestamptz;
begin
  if me is null then
    raise exception 'Sign in to check in.' using errcode = 'P0001';
  end if;

  select ea.id, ea.status, ea.checked_in_at, ea.checked_in_by,
         e.status as event_status, e.start_time,
         coalesce(e.end_time, e.start_time + interval '4 hours') as end_time
    into a
    from event_attendees ea
    join events e on e.id = ea.event_id
   where ea.event_id = p_event and ea.user_id = me;

  if a.id is null or a.status <> 'going' then
    raise exception 'Only guests who are going can check in.' using errcode = 'P0001';
  end if;
  if a.event_status <> 'published' then
    raise exception 'This party isn''t running.' using errcode = 'P0001';
  end if;
  if now() < a.start_time - interval '30 minutes' then
    raise exception 'Check-in opens 30 minutes before the party starts.' using errcode = 'P0001';
  end if;
  if now() > a.end_time then
    raise exception 'This party has ended.' using errcode = 'P0001';
  end if;
  if not p_here and a.checked_in_by = 'host' then
    raise exception 'The host checked you in. Ask them to undo it.' using errcode = 'P0001';
  end if;

  perform set_config('spuds.attendance_write', 'on', true);
  update event_attendees
     set checked_in_at = case when p_here then coalesce(checked_in_at, now()) end,
         checked_in_by = case when p_here then coalesce(checked_in_by, 'self') end
   where id = a.id
  returning checked_in_at into stamp;
  perform set_config('spuds.attendance_write', 'off', true);

  return stamp;
end;
$$;
revoke execute on function public.check_in_myself(uuid, boolean) from public, anon;
grant execute on function public.check_in_myself(uuid, boolean) to authenticated;

-- ---------- "who did you play with?" after guest-led check-in ----------
-- The after-party nudge used to treat any check-in as the host's roll call
-- and nudge only the people checked in. Now that guests check themselves
-- in (and some forget), it narrows to checked-in guests only when the host
-- made at least one check-in. Same rule as src/lib/crew.ts.
create or replace function public.send_after_party_nudges()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  sent integer;
begin
  with due as (
    select e.id, e.title, e.host_id,
           exists (
             select 1 from event_attendees a
              where a.event_id = e.id and a.status = 'going'
                and a.checked_in_at is not null
                and a.checked_in_by = 'host'
           ) as took_attendance
      from events e
     where e.status in ('published', 'completed')
       -- Due, and not more than two days late (so old parties never fire).
       and now() >= after_party_nudge_at(e.start_time, e.end_time, e.timezone)
       and now() < after_party_nudge_at(e.start_time, e.end_time, e.timezone) + interval '2 days'
  ),
  crew as (
    select d.id as event_id, d.title, d.host_id as user_id from due d
    union
    select d.id, d.title, a.user_id
      from due d
      join event_attendees a on a.event_id = d.id
     where a.status = 'going'
       and (not d.took_attendance or a.checked_in_at is not null)
  ),
  sized as (
    select c.*, count(*) over (partition by c.event_id) as crew_size from crew c
  )
  insert into notifications (user_id, type, event_id, body, link)
  select user_id, 'after_party', event_id,
         'Who did you play with at ' || title || '? Follow your crew so you can find them next time.',
         '/events/' || event_id || '/crew'
    from sized
   where crew_size >= 2
  on conflict (user_id, event_id) where type = 'after_party' do nothing;

  get diagnostics sent = row_count;
  return sent;
end;
$$;
revoke execute on function public.send_after_party_nudges() from public, anon, authenticated;
