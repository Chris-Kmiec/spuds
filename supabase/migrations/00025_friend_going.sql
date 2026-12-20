-- =============================================================
-- SPUDS — "your people are going" alerts
-- When someone RSVPs, everyone who follows them gets a notification:
-- "Dana is going to Smash night". One per person per party, upcoming
-- published parties only, never across a block, never for the host or
-- someone already going. Email at most once a day per person, so the
-- inbox stays high-signal.
-- Attendee lists and follows are already public, so this reveals
-- nothing new; it just tells people at the right moment.
-- =============================================================

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat', 'friend_going'));

create or replace function private.notify_followers_going()
returns trigger
language plpgsql
security definer
set search_path = public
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

drop trigger if exists on_attendee_notify_followers on public.event_attendees;
create trigger on_attendee_notify_followers
  after insert or update of status on public.event_attendees
  for each row execute function private.notify_followers_going();

-- Email: add friend_going, capped at one such email per person per day.
create or replace function public.dispatch_notification_email()
returns trigger
language plpgsql
security definer
set search_path = public, net, extensions
as $$
declare
  cfg record;
  recipient record;
  party record;
  actor_name text;
begin
  select * into cfg from private.email_config where id = 1;
  if cfg is null then
    return new;
  end if;

  if new.type not in ('waitlist_promoted', 'new_rsvp', 'new_review', 'friend_going') then
    return new;
  end if;

  if new.type = 'friend_going' and exists (
    select 1 from public.notifications
     where user_id = new.user_id and type = 'friend_going'
       and id <> new.id and emailed_at > now() - interval '20 hours'
  ) then
    return new;
  end if;

  select pp.unsubscribe_token, pp.email_opt_in, u.email
    into recipient
    from public.profile_private pp
    join auth.users u on u.id = pp.user_id
    where pp.user_id = new.user_id;

  if recipient is null or not recipient.email_opt_in or recipient.email is null then
    return new;
  end if;

  select title,
         to_char(start_time AT TIME ZONE coalesce(timezone, 'America/Chicago'),
                 'Dy Mon DD, HH12:MI AM') as when_text
    into party
    from public.events where id = new.event_id;

  select coalesce(display_name, username) into actor_name
    from public.profiles where id = new.actor_id;

  perform net.http_post(
    url     := cfg.endpoint,
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-spuds-secret', cfg.secret
               ),
    body    := jsonb_build_object(
                 'to', recipient.email,
                 'type', new.type,
                 'unsubscribe_token', recipient.unsubscribe_token,
                 'party_title', coalesce(party.title, ''),
                 'when', coalesce(party.when_text, ''),
                 'actor_name', coalesce(actor_name, 'Someone'),
                 'link', 'https://getspuds.com' || new.link
               )
  );

  update public.notifications set emailed_at = now() where id = new.id;
  return new;
end;
$$;

revoke execute on function public.dispatch_notification_email() from public, anon, authenticated;
