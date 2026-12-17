-- =============================================================
-- SPUDS — after-party connect
-- The morning after a party (10:00 in the party's timezone, the day after
-- it ends), everyone in its crew gets an in-app nudge to follow the people
-- they played with. In-app only: email stays reserved for the four
-- high-signal moments (see HANDOFF).
--
-- Crew = the host plus checked-in guests; if the host never checked anyone
-- in, every confirmed ('going') guest. Same rule as src/lib/crew.ts.
-- Only sent when there's someone to connect with (crew of 2+), and at most
-- once per person per party.
-- =============================================================

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow', 'after_party'));

create unique index if not exists notifications_after_party_once
  on public.notifications (user_id, event_id)
  where type = 'after_party';

create or replace function public.after_party_nudge_at(p_start timestamptz, p_end timestamptz, p_tz text)
returns timestamptz
language sql
stable
as $$
  select (((coalesce(p_end, p_start + interval '3 hours') at time zone p_tz)::date + 1)
          + time '10:00') at time zone p_tz;
$$;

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

revoke all on function public.send_after_party_nudges() from public, anon, authenticated;

create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule('after-party-nudges');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'after-party-nudges',
  '20 * * * *',
  $$select public.send_after_party_nudges();$$
);
