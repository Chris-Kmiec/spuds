-- =============================================================
-- SPUDS — host approval ("Request to join")
-- Parties at someone's home always need the host's approval before a guest
-- is confirmed (and so before they can see the street address). Venue
-- parties let the host choose. Spec: docs/design/host-approval.md
--
--   events.place_type   'home' | 'venue'
--   events.join_policy  'auto' | 'approve'   (home ⇒ approve, enforced)
--   event_attendees.status gains 'requested' and 'declined'
--
-- Only respond_to_request() can approve or decline. A trigger stops guests
-- writing themselves in as going/waitlist on an approval party.
--
-- Additive only: existing parties become venue + auto, so nothing changes
-- for them, and it's safe to run before the app code that uses it ships.
-- =============================================================

-- ---------- events: where it is, and who can join ----------
alter table public.events
  add column if not exists place_type text not null default 'venue',
  add column if not exists join_policy text not null default 'auto';

alter table public.events drop constraint if exists events_place_type_check;
alter table public.events add constraint events_place_type_check
  check (place_type in ('home', 'venue'));

alter table public.events drop constraint if exists events_join_policy_check;
alter table public.events add constraint events_join_policy_check
  check (join_policy in ('auto', 'approve'));

-- A party at someone's home can never be instant-join.
alter table public.events drop constraint if exists events_home_needs_approval;
alter table public.events add constraint events_home_needs_approval
  check (place_type <> 'home' or join_policy = 'approve');

-- ---------- attendees: requested / declined ----------
alter table public.event_attendees
  drop constraint if exists event_attendees_status_check;
alter table public.event_attendees add constraint event_attendees_status_check
  check (status in ('going', 'waitlist', 'cancelled', 'requested', 'declined'));

create index if not exists event_attendees_requested_idx
  on public.event_attendees (event_id)
  where status = 'requested';

-- Requests and declines (and the intro message that comes with them) are
-- between the guest and the host. The public guest list never shows them.
drop policy if exists "attendee lists are viewable by everyone" on public.event_attendees;
create policy "attendee lists are viewable by everyone"
  on public.event_attendees for select using (
    status in ('going', 'waitlist', 'cancelled')
    or auth.uid() = user_id
    or exists (
      select 1 from public.events e
       where e.id = event_attendees.event_id and e.host_id = auth.uid()
    )
  );

-- ---------- guard: guests can't approve themselves ----------
create or replace function public.enforce_join_policy()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  policy text;
begin
  -- respond_to_request() is the only path that may approve or decline.
  if coalesce(current_setting('spuds.host_decision', true), '') = 'on' then
    return new;
  end if;

  if new.status = 'declined'
     and (tg_op = 'INSERT' or old.status is distinct from 'declined') then
    raise exception 'Only the host can decline a request.';
  end if;

  if tg_op = 'UPDATE' and old.status = 'declined'
     and new.status is distinct from 'declined' then
    raise exception 'The host couldn''t fit you in this time.';
  end if;

  select join_policy into policy from public.events where id = new.event_id;
  if policy is distinct from 'approve' then
    return new;
  end if;

  -- On an approval party, asking to be "going" or "waitlist" from anywhere
  -- other than an approved state becomes a request. Already-approved guests
  -- (going, waitlist) keep their place, so waitlist promotion still works.
  if new.status in ('going', 'waitlist')
     and (tg_op = 'INSERT' or old.status not in ('going', 'waitlist')) then
    new.status := 'requested';
    -- Asking again after cancelling puts you at the back of the queue.
    if tg_op = 'UPDATE' and old.status <> 'requested' then
      new.joined_at := now();
    end if;
  end if;

  -- An upsert's INSERT half has already turned "going" into "requested"
  -- before it hits the existing row; an approved guest keeps their place.
  if tg_op = 'UPDATE' and old.status in ('going', 'waitlist')
     and new.status = 'requested' then
    new.status := old.status;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_join_policy on public.event_attendees;
-- "a_" so it runs before protect_checked_in_at (BEFORE triggers fire in name order).
drop trigger if exists a_enforce_join_policy on public.event_attendees;
create trigger a_enforce_join_policy
  before insert or update on public.event_attendees
  for each row execute function public.enforce_join_policy();

-- ---------- host decision ----------
-- Approve: confirmed if there's a free spot, otherwise waitlisted (and
-- promoted automatically later). Decline: final for this party.
create or replace function public.respond_to_request(p_attendee_id uuid, p_approve boolean)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  a record;
  going_count integer;
  next_status text;
begin
  select ea.id, ea.event_id, ea.status, e.host_id, e.capacity,
         e.status as event_status, coalesce(e.end_time, e.start_time) as end_time
    into a
    from event_attendees ea
    join events e on e.id = ea.event_id
   where ea.id = p_attendee_id
     for update of ea;

  if a.id is null or a.host_id is distinct from auth.uid() then
    raise exception 'Only the host can answer requests.';
  end if;
  if a.status <> 'requested' then
    raise exception 'This request has already been answered.';
  end if;
  if a.event_status <> 'published' or a.end_time < now() then
    raise exception 'This party isn''t taking guests any more.';
  end if;

  if p_approve then
    select count(*) into going_count
      from event_attendees
     where event_id = a.event_id and status = 'going';
    next_status := case when going_count < a.capacity then 'going' else 'waitlist' end;
  else
    next_status := 'declined';
  end if;

  perform set_config('spuds.host_decision', 'on', true);
  update event_attendees set status = next_status where id = p_attendee_id;
  perform set_config('spuds.host_decision', 'off', true);

  return next_status;
end;
$$;

revoke all on function public.respond_to_request(uuid, boolean) from public, anon;
grant execute on function public.respond_to_request(uuid, boolean) to authenticated;

-- ---------- notifications ----------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('waitlist_promoted', 'new_rsvp', 'new_review', 'new_follow',
                  'after_party', 'party_repeat',
                  'join_request', 'request_approved', 'request_declined'));

create or replace function public.notify_on_rsvp()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  actor_name text;
  party record;
  was text := case when tg_op = 'UPDATE' then old.status end;
begin
  select coalesce(display_name, username) into actor_name
    from public.profiles where id = new.user_id;
  select id, title, host_id into party from public.events where id = new.event_id;

  -- A guest asked to join → tell the host.
  if new.status = 'requested' and was is distinct from 'requested' then
    perform public.create_notification(
      party.host_id, new.user_id, 'join_request', new.event_id,
      actor_name || ' wants to join ' || party.title,
      '/profile/hosting/' || new.event_id
    );
    return new;
  end if;

  -- The host answered a request → tell the guest. (The host already knows.)
  if was = 'requested' then
    if new.status = 'going' then
      perform public.create_notification(
        new.user_id, party.host_id, 'request_approved', new.event_id,
        'You''re in for ' || party.title || '! The address is on the party page.',
        '/events/' || new.event_id
      );
    elsif new.status = 'waitlist' then
      perform public.create_notification(
        new.user_id, party.host_id, 'request_approved', new.event_id,
        'You''re approved for ' || party.title
          || '. It''s full right now, so you''re on the waitlist.',
        '/events/' || new.event_id
      );
    elsif new.status = 'declined' then
      perform public.create_notification(
        new.user_id, party.host_id, 'request_declined', new.event_id,
        party.title || ' is full up this time. Plenty of other parties nearby.',
        '/discover'
      );
    end if;
    return new;
  end if;

  -- Instant join → tell the host (unchanged behaviour).
  if new.status = 'going' and was is distinct from 'going' then
    perform public.create_notification(
      party.host_id, new.user_id, 'new_rsvp', new.event_id,
      actor_name || ' is coming to ' || party.title,
      '/events/' || new.event_id
    );
  end if;

  -- Promoted from the waitlist (spot opened up).
  if was = 'waitlist' and new.status = 'going' then
    perform public.create_notification(
      new.user_id, null, 'waitlist_promoted', new.event_id,
      'A spot opened up — you''re in for ' || party.title || '!',
      '/events/' || new.event_id
    );
  end if;

  return new;
end;
$$;

-- Email: a request is worth an email (the host has to act), and so is an
-- approval (the guest needs the address). A decline stays in-app.
create or replace function public.dispatch_notification_email()
returns trigger
language plpgsql
security definer set search_path = public, net, extensions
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

  if new.type not in ('waitlist_promoted', 'new_rsvp', 'new_review',
                      'join_request', 'request_approved') then
    return new;
  end if;

  select p.unsubscribe_token, p.email_opt_in, u.email
    into recipient
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = new.user_id;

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

-- ---------- repeating parties keep their join rules ----------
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
    continue when coalesce(s.end_time, s.start_time + interval '3 hours') > now();

    next_start := next_party_start(s.start_time, s.timezone, s.frequency);
    while next_start <= now() loop
      next_start := next_party_start(next_start, s.timezone, s.frequency);
    end loop;

    select * into loc from event_locations where event_id = s.id;

    insert into events (
      host_id, community_id, series_id, title, description, image_url,
      event_type, games, platforms, start_time, end_time, timezone,
      location_name, address, latitude, longitude, capacity, price,
      skill_level, equipment, rules, status, place_type, join_policy
    ) values (
      s.host_id, s.community_id, s.series_id, s.title, s.description, s.image_url,
      s.event_type, s.games, s.platforms, next_start,
      next_start + (s.end_time - s.start_time), s.timezone,
      s.location_name, loc.address, loc.latitude, loc.longitude, s.capacity, s.price,
      s.skill_level, s.equipment, s.rules, 'published', s.place_type, s.join_policy
    )
    on conflict (series_id, start_time) where series_id is not null do nothing
    returning id into new_id;

    continue when new_id is null;
    made := made + 1;

    insert into notifications (user_id, type, event_id, body, link)
    select a.user_id, 'party_repeat', new_id,
           'The next ' || s.title || ' is up for '
             || to_char(next_start at time zone s.timezone, 'Dy, Mon FMDD')
             || case when s.join_policy = 'approve'
                     then '. Ask the host for a spot.'
                     else '. Save your spot.' end,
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

revoke all on function public.create_next_parties() from public, anon, authenticated;
