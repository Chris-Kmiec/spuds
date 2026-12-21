-- =============================================================
-- SPUDS — "share it again" nudge for hosts
--
-- Most parties that don't fill were shared once, in one chat. The day
-- before, if there are still spots, the host gets one in-app notification
-- that opens their share screen.
--
-- When: the party starts within the next 24 hours but not in the next 3
-- (too late to help). Once per party. Not for demo parties. In-app only:
-- email stays for the short list in HANDOFF.md, decision 7.
-- =============================================================

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat', 'friend_going',
                  'join_request', 'request_approved', 'party_cancelled',
                  'share_again'));

create unique index if not exists notifications_share_again_once
  on public.notifications (user_id, event_id) where type = 'share_again';

create or replace function public.send_share_again_nudges()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  made integer;
begin
  with open_parties as (
    select e.id, e.host_id, e.title, e.start_time, e.timezone,
           e.capacity - (select count(*) from event_attendees a
                          where a.event_id = e.id and a.status = 'going') as spots
      from events e
     where e.status = 'published'
       and not e.demo
       and e.start_time > now() + interval '3 hours'
       and e.start_time <= now() + interval '24 hours'
  )
  insert into notifications (user_id, type, event_id, body, link)
  select p.host_id, 'share_again', p.id,
         p.title || ' starts '
           || to_char(p.start_time at time zone coalesce(p.timezone, 'America/Detroit'), 'Dy "at" FMHH12:MI AM')
           || ' with ' || p.spots || case when p.spots = 1 then ' spot' else ' spots' end
           || ' open. Share it once more?',
         '/events/' || p.id || '/share'
    from open_parties p
   where p.spots > 0
  on conflict (user_id, event_id) where type = 'share_again' do nothing;

  get diagnostics made = row_count;
  return made;
end;
$$;
revoke execute on function public.send_share_again_nudges() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule('share-again-nudges');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'share-again-nudges',
  '50 * * * *',
  $$select public.send_share_again_nudges();$$
);
