-- =============================================================
-- SPUDS — Request to join (host approval)
--
-- Hosts can set a party to "approval": guests send a request and the
-- host approves or declines it. The address and party chat unlock only
-- once a guest is going, which the existing rules already enforce.
-- =============================================================

-- 1. Schema ----------------------------------------------------
alter table public.events
  add column if not exists join_mode text not null default 'open'
  check (join_mode in ('open', 'approval'));

alter table public.event_attendees drop constraint if exists event_attendees_status_check;
alter table public.event_attendees add constraint event_attendees_status_check
  check (status in ('going', 'waitlist', 'cancelled', 'requested', 'declined'));

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat', 'friend_going',
                  'join_request', 'request_approved'));

-- 2. Guests can't skip the queue ---------------------------------
-- Runs on a guest's own writes. On an approval party, joining becomes a
-- request; a declined request stays declined. Writes by the host's
-- approval function and by waitlist promotion are not the guest's own,
-- so they pass through.
create or replace function private.enforce_join_mode()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mode text;
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    return new;
  end if;

  select join_mode into mode from public.events where id = new.event_id;

  if tg_op = 'UPDATE' and old.status = 'declined' and new.status <> 'declined' then
    raise exception 'The host declined this request.' using errcode = 'P0001';
  end if;

  if new.status = 'declined' and (tg_op = 'INSERT' or old.status <> 'declined') then
    raise exception 'Only the host can decline a request.' using errcode = 'P0001';
  end if;

  if mode = 'approval' then
    -- Already in: re-saving an RSVP (guests, message) keeps the spot.
    if tg_op = 'UPDATE' and old.status in ('going', 'waitlist')
       and new.status in ('going', 'waitlist', 'requested') then
      new.status := old.status;
    elsif new.status in ('going', 'waitlist') then
      new.status := 'requested';
    end if;
  elsif new.status = 'requested' then
    -- Open party: no approval step.
    raise exception 'This party doesn''t take requests.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_join_mode on public.event_attendees;
create trigger enforce_join_mode
  before insert or update of status on public.event_attendees
  for each row execute function private.enforce_join_mode();

-- Blocked people can't request either.
create or replace function private.enforce_block_rsvp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('going', 'waitlist', 'requested') and exists (
    select 1 from public.events e
    where e.id = new.event_id and private.is_blocked(e.host_id, new.user_id)
  ) then
    raise exception 'You can''t join this party.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- 3. Host approves or declines -------------------------------------
create or replace function public.respond_to_request(p_attendee_id uuid, p_approve boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  a record;
  cap integer;
  going_count integer;
  next_status text;
begin
  select ea.id, ea.event_id, ea.status, e.host_id, e.capacity
    into a
    from public.event_attendees ea
    join public.events e on e.id = ea.event_id
   where ea.id = p_attendee_id
   for update of ea;

  if a is null or a.host_id is distinct from auth.uid() then
    raise exception 'Request not found.' using errcode = 'P0001';
  end if;
  if a.status <> 'requested' then
    return a.status;
  end if;

  if p_approve then
    select count(*) into going_count
      from public.event_attendees
     where event_id = a.event_id and status = 'going';
    next_status := case when going_count < a.capacity then 'going' else 'waitlist' end;
  else
    next_status := 'declined';
  end if;

  update public.event_attendees set status = next_status where id = a.id;
  return next_status;
end;
$$;

revoke all on function public.respond_to_request(uuid, boolean) from public, anon;
grant execute on function public.respond_to_request(uuid, boolean) to authenticated;

-- 4. Notifications ------------------------------------------------
create or replace function public.notify_on_rsvp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_name text;
  party record;
begin
  select title, host_id into party from public.events where id = new.event_id;
  select coalesce(display_name, username) into actor_name
    from public.profiles where id = new.user_id;

  -- New guest, except when the host just approved them (they know).
  if new.status = 'going'
     and (tg_op = 'INSERT' or old.status is distinct from 'going')
     and auth.uid() is distinct from party.host_id then
    perform public.create_notification(
      party.host_id, new.user_id, 'new_rsvp', new.event_id,
      actor_name || ' is coming to ' || party.title,
      '/events/' || new.event_id
    );
  end if;

  -- Someone asked to join.
  if new.status = 'requested'
     and (tg_op = 'INSERT' or old.status is distinct from 'requested') then
    perform public.create_notification(
      party.host_id, new.user_id, 'join_request', new.event_id,
      actor_name || ' asked to join ' || party.title,
      '/profile/hosting/' || new.event_id
    );
  end if;

  -- The host said yes.
  if tg_op = 'UPDATE' and old.status = 'requested' and new.status in ('going', 'waitlist') then
    perform public.create_notification(
      new.user_id, party.host_id, 'request_approved', new.event_id,
      case when new.status = 'going'
        then 'You''re in for ' || party.title || '!'
        else 'You''re approved for ' || party.title || ' and on the waitlist'
      end,
      '/events/' || new.event_id
    );
  end if;

  -- Promoted from the waitlist (spot opened up).
  if tg_op = 'UPDATE' and old.status = 'waitlist' and new.status = 'going' then
    perform public.create_notification(
      new.user_id, null, 'waitlist_promoted', new.event_id,
      'A spot opened up — you''re in for ' || party.title || '!',
      '/events/' || new.event_id
    );
  end if;

  return new;
end;
$$;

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

  if new.type not in ('waitlist_promoted', 'new_rsvp', 'new_review', 'friend_going',
                      'join_request', 'request_approved') then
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

-- 5. Requests are private ------------------------------------------
-- Guest lists stay public, but who asked (and who was turned down) is
-- visible only to that guest and the host.
drop policy if exists "attendee lists are viewable by everyone" on public.event_attendees;
create policy "attendee lists are viewable by everyone"
  on public.event_attendees for select
  using (
    status in ('going', 'waitlist', 'cancelled')
    or user_id = auth.uid()
    or exists (select 1 from public.events e
               where e.id = event_attendees.event_id and e.host_id = auth.uid())
  );

revoke execute on function private.enforce_join_mode() from public, anon, authenticated;

-- 6. Repeating parties keep the host's join setting --------------------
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
      skill_level, equipment, rules, join_mode, status
    ) values (
      s.host_id, s.community_id, s.series_id, s.title, s.description, s.image_url,
      s.event_type, s.games, s.platforms, next_start,
      next_start + (s.end_time - s.start_time), s.timezone,
      s.location_name, loc.address, loc.latitude, loc.longitude, s.capacity, s.price,
      s.skill_level, s.equipment, s.rules, s.join_mode, 'published'
    )
    on conflict (series_id, start_time) where series_id is not null do nothing
    returning id into new_id;

    continue when new_id is null;
    made := made + 1;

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
