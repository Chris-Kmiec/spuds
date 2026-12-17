-- =============================================================
-- SPUDS — "your people are going"
-- When someone confirms they're going to an upcoming party, everyone who
-- follows them gets an in-app notification ("Dana is going to Smash
-- Night"), unless they're the host or already on the list. At most one per
-- person per party, however many of their friends join. No email.
-- Safe to run twice.
-- =============================================================

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat', 'friend_going'));

create unique index if not exists notifications_friend_going_once
  on public.notifications (user_id, event_id)
  where type = 'friend_going';

create or replace function public.notify_followers_on_rsvp()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  party record;
  friend_name text;
begin
  if new.status <> 'going'
     or (tg_op = 'UPDATE' and old.status = 'going') then
    return new;
  end if;

  select id, title, host_id, status, start_time into party
    from events where id = new.event_id;
  -- Only upcoming, published parties are worth a heads-up.
  if party.status <> 'published' or party.start_time < now() then
    return new;
  end if;

  select coalesce(display_name, username) into friend_name
    from profiles where id = new.user_id;

  insert into notifications (user_id, actor_id, type, event_id, body, link)
  select f.follower_id, new.user_id, 'friend_going', party.id,
         friend_name || ' is going to ' || party.title,
         '/events/' || party.id
    from follows f
   where f.following_id = new.user_id
     and f.follower_id <> party.host_id
     and not exists (
       select 1 from event_attendees a
        where a.event_id = party.id
          and a.user_id = f.follower_id
          and a.status in ('going', 'waitlist')
     )
  on conflict (user_id, event_id) where type = 'friend_going' do nothing;

  return new;
end;
$$;

drop trigger if exists on_attendee_notify_followers on public.event_attendees;
create trigger on_attendee_notify_followers
  after insert or update on public.event_attendees
  for each row execute function public.notify_followers_on_rsvp();
