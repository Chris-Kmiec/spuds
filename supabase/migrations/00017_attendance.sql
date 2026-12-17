-- =============================================================
-- SPUDS — attendance check-in
-- Hosts mark which confirmed guests actually showed up. That's the trust
-- signal: guests can't check themselves in, and the timestamp is only
-- written through set_attendance(), which checks that the caller hosts the
-- party and that it's within the check-in window (1 hour before start until
-- 7 days after it ends). Keep the window in sync with src/lib/attendance.ts.
--
-- Additive only: safe to run before the app code that uses it ships.
-- =============================================================

alter table public.event_attendees
  add column if not exists checked_in_at timestamptz;

create index if not exists event_attendees_checked_in_idx
  on public.event_attendees (user_id)
  where checked_in_at is not null;

-- Guests can update their own RSVP row (guests, message, status), so guard
-- the column itself: any write that didn't come through set_attendance()
-- keeps the previous value.
create or replace function public.protect_checked_in_at()
returns trigger
language plpgsql
as $$
begin
  if coalesce(current_setting('spuds.attendance_write', true), '') <> 'on' then
    if tg_op = 'INSERT' then
      new.checked_in_at := null;
    else
      new.checked_in_at := old.checked_in_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_checked_in_at on public.event_attendees;
create trigger protect_checked_in_at
  before insert or update on public.event_attendees
  for each row execute function public.protect_checked_in_at();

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
     set checked_in_at = case when p_present then coalesce(checked_in_at, stamp) end
   where id = p_attendee_id
  returning checked_in_at into stamp;
  perform set_config('spuds.attendance_write', 'off', true);

  return stamp;
end;
$$;

revoke all on function public.set_attendance(uuid, boolean) from public;
grant execute on function public.set_attendance(uuid, boolean) to authenticated;
