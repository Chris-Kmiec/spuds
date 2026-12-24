-- =============================================================
-- SPUDS — "your party is starting" prompt
--
-- Live mode only works if guests open Spuds when they arrive, and nothing
-- told them to. When check-in opens (30 minutes before the start), every
-- going guest who hasn't checked in gets one in-app notification that
-- opens the party page, where the "I'm here" button is.
--
-- In-app only (HANDOFF.md, decision 7 keeps email to a short list); the
-- day-before email and the calendar entry carry the same hint. Not for
-- demo parties. Runs every ten minutes so it lands close to the moment.
-- =============================================================

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat', 'friend_going',
                  'join_request', 'request_approved', 'party_cancelled',
                  'share_again', 'party_starting'));

create unique index if not exists notifications_party_starting_once
  on public.notifications (user_id, event_id) where type = 'party_starting';

create or replace function public.send_arrival_prompts()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  made integer;
begin
  insert into notifications (user_id, type, event_id, body, link)
  select a.user_id, 'party_starting', e.id,
         e.title || ' starts at '
           || to_char(e.start_time at time zone coalesce(e.timezone, 'America/Detroit'), 'FMHH12:MI AM')
           || '. Tap I''m here when you arrive to see who''s there.',
         '/events/' || e.id
    from events e
    join event_attendees a on a.event_id = e.id
   where e.status = 'published'
     and not e.demo
     -- Check-in has opened, and the party hasn't been going long.
     and e.start_time <= now() + interval '30 minutes'
     and e.start_time > now() - interval '30 minutes'
     and a.status = 'going'
     and a.checked_in_at is null
  on conflict (user_id, event_id) where type = 'party_starting' do nothing;

  get diagnostics made = row_count;
  return made;
end;
$$;
revoke execute on function public.send_arrival_prompts() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule('arrival-prompts');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'arrival-prompts',
  '*/10 * * * *',
  $$select public.send_arrival_prompts();$$
);
