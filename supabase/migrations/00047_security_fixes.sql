-- =============================================================
-- SPUDS — security fixes from the December review
--
-- 1. Map pins can't be averaged back to a home.
--    Every party used to get its own random 150–400 m offset, and a
--    repeating party got a fresh one each week. A host with ten parties at
--    home had ten pins scattered around it, and their average sat on the
--    house. Now the public pin depends only on the true spot (snapped to a
--    200 m grid square), the host, and a secret kept in the database: every
--    party at the same address gets exactly the same pin, so averaging
--    learns nothing. The pin is still 150–500 m from the true spot. Existing
--    parties are re-pinned from their private location.
--
-- 2. No street in "City, ST".
--    area_from_address() took "the part before the state", which for
--    "Joe's place, 123 Main St, Detroit MI 48201" was the street. It now
--    returns "City, ST" only when the state is a real US state (code or full
--    name) and the city has no digits; anything else is null (the app then
--    shows the venue name). Existing areas are recomputed.
--
-- 3. Pictures must come from Spuds.
--    Avatars, party covers and clan pictures could be any URL, including a
--    tracking pixel on someone else's server that logs every viewer's IP.
--    private.is_allowed_image_url() is the one place the rule lives:
--    Spuds Storage uploads, Discord avatars (Discord sign-in), and the two
--    stock sources the app and the demo data use (Unsplash photos picked in
--    the clan form, DiceBear demo avatars). None of these let an uploader
--    see who looked. A new signup's avatar from sign-up data is dropped if
--    it isn't allowed, so signing up never fails on it.
--
-- 4. Nobody can list the picture buckets.
--    The buckets are public, so files load by URL without any policy. The
--    old "anyone can read" policy also let anyone list every file in them.
--    Signed-in people can now list only their own folder.
--
-- 5. Blocking works during and after a party.
--    * Blocking someone now cancels their RSVP to any of your parties that
--      hasn't ended yet (not only ones yet to start), so mid-party they lose
--      the address, the chat and check-in. Requests to join are cancelled
--      too. Invitations between the two of you are withdrawn both ways.
--    * can_see_party() says no when the viewer and the host have blocked
--      each other, and only counts live RSVPs (going, waitlist, requested),
--      not cancelled or declined ones.
--    * A repeating party doesn't re-invite or notify a blocked guest.
--    * No self check-in, and no review, across a block.
--
-- 6. Who is at a party right now is private.
--    Anyone, even signed out, could read event_attendees.checked_in_at for
--    a public party: a live "who's at this address right now". Those two
--    columns are no longer readable through the API. The host and going
--    guests get them from party_presence().
-- =============================================================


-- ---------- 1. stable public pins ----------

-- One secret per database, never readable through the API. Without it the
-- pin would be a public function of the true spot, and could be reversed
-- by trying every grid square nearby.
create table if not exists private.pin_secret (
  only_row boolean primary key default true check (only_row),
  secret text not null
);
revoke all on private.pin_secret from public, anon, authenticated;
insert into private.pin_secret (secret)
values (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (only_row) do nothing;

-- The public pin for a host's true spot. Same host, same 200 m square: same
-- pin. It sits 295–360 m from the square's centre in a direction picked by
-- the secret hash; the true spot is within 142 m of that centre, so the pin
-- is always 150–500 m from it.
create or replace function private.public_pin(
  p_host uuid,
  p_lat double precision,
  p_lng double precision,
  out latitude double precision,
  out longitude double precision
)
language plpgsql
stable
security definer set search_path = public
as $$
declare
  cell constant double precision := 200;       -- metres
  m_per_deg constant double precision := 111320.0;
  iy bigint;
  ix bigint;
  c_lat double precision;
  c_lng double precision;
  k double precision;
  h bytea;
  angle double precision;
  dist double precision;
begin
  if p_lat is null or p_lng is null then
    return;
  end if;

  iy := floor(p_lat * m_per_deg / cell);
  c_lat := (iy + 0.5) * cell / m_per_deg;
  k := m_per_deg * cos(radians(c_lat));
  ix := floor(p_lng * k / cell);
  c_lng := (ix + 0.5) * cell / k;

  h := sha256(convert_to(
         (select secret from private.pin_secret) || ':' || coalesce(p_host::text, '')
           || ':' || iy || ':' || ix,
         'UTF8'));
  angle := (get_byte(h, 0)::bigint * 16777216 + get_byte(h, 1) * 65536
            + get_byte(h, 2) * 256 + get_byte(h, 3)) / 4294967296.0 * 2 * pi();
  dist := 295 + (get_byte(h, 4) * 256 + get_byte(h, 5)) / 65536.0 * 65;

  latitude := c_lat + dist * sin(angle) / m_per_deg;
  longitude := c_lng + dist * cos(angle) / k;
end;
$$;
revoke execute on function private.public_pin(uuid, double precision, double precision)
  from public, anon, authenticated;

-- Same trigger as 00018, with the public pin from private.public_pin().
-- event_locations.offset_east_m / offset_north_m now record the offset that
-- was used (public pin minus true spot), for reference only.
create or replace function public.split_event_location()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  loc event_locations;
  pin record;
  address_written boolean;
  point_written boolean;
begin
  address_written := new.address is not null;
  if tg_op = 'INSERT' then
    point_written := new.latitude is not null or new.longitude is not null;
  else
    point_written := (new.latitude, new.longitude)
      is distinct from (old.latitude, old.longitude);
  end if;

  if not address_written and not point_written then
    return new;
  end if;

  select * into loc from event_locations where event_id = new.id;
  if loc.event_id is null then
    insert into event_locations (event_id, offset_east_m, offset_north_m)
    values (new.id, 0, 0)
    returning * into loc;
  end if;

  if address_written then
    loc.address := nullif(btrim(new.address), '');
    new.area := area_from_address(loc.address);
    new.address := null;
  end if;

  if point_written then
    loc.latitude := new.latitude;
    loc.longitude := new.longitude;
    if new.latitude is not null and new.longitude is not null then
      pin := private.public_pin(new.host_id, loc.latitude, loc.longitude);
      new.latitude := pin.latitude;
      new.longitude := pin.longitude;
      loc.offset_north_m := (pin.latitude - loc.latitude) * 111320.0;
      loc.offset_east_m := (pin.longitude - loc.longitude)
        * 111320.0 * cos(radians(loc.latitude));
    else
      new.latitude := null;
      new.longitude := null;
    end if;
  end if;

  update event_locations
     set address = loc.address,
         latitude = loc.latitude,
         longitude = loc.longitude,
         offset_east_m = loc.offset_east_m,
         offset_north_m = loc.offset_north_m,
         updated_at = now()
   where event_id = new.id;

  return new;
end;
$$;
revoke execute on function public.split_event_location() from public, anon, authenticated;

-- The old random offset isn't used any more.
revoke execute on function public.random_pin_offset() from public, anon, authenticated;


-- ---------- 2. "City, ST", or nothing ----------

-- A US state (or DC / Puerto Rico) as its two-letter code, from the code or
-- the full name. Null for anything else.
create or replace function private.us_state_code(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when upper(btrim(p)) in (
      'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL',
      'IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE',
      'NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','PR','RI','SC',
      'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY')
      then upper(btrim(p))
    else (
      select code from (values
        ('alabama','AL'),('alaska','AK'),('arizona','AZ'),('arkansas','AR'),
        ('california','CA'),('colorado','CO'),('connecticut','CT'),
        ('delaware','DE'),('district of columbia','DC'),('florida','FL'),
        ('georgia','GA'),('hawaii','HI'),('idaho','ID'),('illinois','IL'),
        ('indiana','IN'),('iowa','IA'),('kansas','KS'),('kentucky','KY'),
        ('louisiana','LA'),('maine','ME'),('maryland','MD'),
        ('massachusetts','MA'),('michigan','MI'),('minnesota','MN'),
        ('mississippi','MS'),('missouri','MO'),('montana','MT'),
        ('nebraska','NE'),('nevada','NV'),('new hampshire','NH'),
        ('new jersey','NJ'),('new mexico','NM'),('new york','NY'),
        ('north carolina','NC'),('north dakota','ND'),('ohio','OH'),
        ('oklahoma','OK'),('oregon','OR'),('pennsylvania','PA'),
        ('puerto rico','PR'),('rhode island','RI'),('south carolina','SC'),
        ('south dakota','SD'),('tennessee','TN'),('texas','TX'),('utah','UT'),
        ('vermont','VT'),('virginia','VA'),('washington','WA'),
        ('west virginia','WV'),('wisconsin','WI'),('wyoming','WY')
      ) as s (name, code)
      where s.name = lower(regexp_replace(btrim(p), '\s+', ' ', 'g'))
    )
  end;
$$;
revoke execute on function private.us_state_code(text) from public, anon, authenticated;

-- "City, ST" from an address. Understands the shapes the app writes:
--   "street, city, ST", "street, city, ST 48201", "..., USA",
--   "venue, street, city ST 48201", "city, Michigan".
-- Returns null rather than guess, so a street can never leak through.
create or replace function public.area_from_address(p_address text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  parts text[];
  n int;
  last_part text;
  m text[];
  city text;
  state text;
begin
  if p_address is null then
    return null;
  end if;
  select array_agg(t order by i) into parts
    from (
      select btrim(x) as t, i
        from unnest(string_to_array(p_address, ',')) with ordinality as u (x, i)
    ) s
   where t <> '';
  n := coalesce(array_length(parts, 1), 0);
  if n > 0 and parts[n] ~* '^(united states( of america)?|usa|us)$' then
    n := n - 1;
  end if;
  if n = 0 then
    return null;
  end if;

  -- The last part, without a ZIP code: "MI", "Michigan", or "Detroit MI".
  last_part := btrim(regexp_replace(parts[n], '\s*\d{5}(-\d{4})?$', ''));
  state := private.us_state_code(last_part);
  if state is not null then
    if n < 2 then
      return null;
    end if;
    city := parts[n - 1];
  else
    m := regexp_match(last_part, '^(.+?)\s+([A-Za-z]{2})$');
    if m is null then
      return null;
    end if;
    state := private.us_state_code(m[2]);
    city := m[1];
  end if;

  city := btrim(city);
  if state is null or city = '' or city ~ '\d' then
    return null;
  end if;
  return city || ', ' || state;
end;
$$;
revoke execute on function public.area_from_address(text) from public, anon, authenticated;


-- ---------- 3. allowed picture addresses ----------

-- The one rule for every picture URL people can save. Called by CHECK
-- constraints, which run as the person writing the row, so the signed-in,
-- logged-out and service roles need execute. It is a pure function in the
-- private schema, which the API doesn't expose.
create or replace function private.is_allowed_image_url(p_url text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_url is null
      -- Spuds Storage (any Supabase project, so local and CI work too)
      or p_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/(avatars|event-images|community-images)/[^\s\\]+$'
      -- the local Supabase used for development and tests
      or p_url ~ '^http://(127\.0\.0\.1|localhost)(:[0-9]+)?/storage/v1/object/public/(avatars|event-images|community-images)/[^\s\\]+$'
      -- Discord avatars, set at Discord sign-in
      or p_url ~ '^https://cdn\.discordapp\.com/[^\s\\]+$'
      -- stock photos the clan form offers (src/lib/constants.ts) and old covers
      or p_url ~ '^https://images\.unsplash\.com/photo-[^\s\\]+$'
      -- generated avatars on the demo accounts and in supabase/seed.sql
      or p_url ~ '^https://api\.dicebear\.com/[^\s\\]+$';
$$;
revoke execute on function private.is_allowed_image_url(text) from public;
grant execute on function private.is_allowed_image_url(text) to anon, authenticated, service_role;

alter table public.profiles drop constraint if exists profiles_avatar_url_allowed;
alter table public.profiles add constraint profiles_avatar_url_allowed
  check (private.is_allowed_image_url(avatar_url)) not valid;
alter table public.events drop constraint if exists events_image_url_allowed;
alter table public.events add constraint events_image_url_allowed
  check (private.is_allowed_image_url(image_url)) not valid;
alter table public.communities drop constraint if exists communities_image_url_allowed;
alter table public.communities add constraint communities_image_url_allowed
  check (private.is_allowed_image_url(image_url)) not valid;

-- Old rows are checked only if they all pass; otherwise the constraint
-- still applies to every new write and the offenders are listed here.
do $$
declare
  bad integer;
begin
  select count(*) into bad from public.profiles where not private.is_allowed_image_url(avatar_url);
  if bad = 0 then
    alter table public.profiles validate constraint profiles_avatar_url_allowed;
  else
    raise notice 'profiles: % avatar_url values are not allowed; constraint left NOT VALID', bad;
  end if;

  select count(*) into bad from public.events where not private.is_allowed_image_url(image_url);
  if bad = 0 then
    alter table public.events validate constraint events_image_url_allowed;
  else
    raise notice 'events: % image_url values are not allowed; constraint left NOT VALID', bad;
  end if;

  select count(*) into bad from public.communities where not private.is_allowed_image_url(image_url);
  if bad = 0 then
    alter table public.communities validate constraint communities_image_url_allowed;
  else
    raise notice 'communities: % image_url values are not allowed; constraint left NOT VALID', bad;
  end if;
end;
$$;

-- Signup: same as 00010, but an avatar from sign-up data that isn't an
-- allowed picture is dropped instead of failing the signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  raw_name text;
  base text;
  candidate text;
  suffix int := 0;
  avatar text;
begin
  -- Preferred sources, in order of how much we trust them.
  raw_name := coalesce(
    meta ->> 'username',            -- our own email signup
    meta ->> 'preferred_username',  -- Discord
    meta ->> 'user_name',           -- Discord (alt key)
    split_part(coalesce(new.email, ''), '@', 1)
  );

  -- Normalise to our username rules: lowercase, [a-z0-9_], 3-24 chars.
  base := lower(coalesce(raw_name, ''));
  base := regexp_replace(base, '[^a-z0-9_]', '_', 'g');
  base := regexp_replace(base, '_+', '_', 'g');
  base := trim(both '_' from base);
  if length(base) < 3 then
    base := 'player_' || substr(new.id::text, 1, 8);
  end if;
  base := substr(base, 1, 24);

  -- Guarantee uniqueness so OAuth signup can never fail on a collision.
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    suffix := suffix + 1;
    candidate := substr(base, 1, 24 - length(suffix::text) - 1) || '_' || suffix;
  end loop;

  avatar := nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture', ''), '');
  if not private.is_allowed_image_url(avatar) then
    avatar := null;
  end if;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    candidate,
    nullif(coalesce(
      meta ->> 'display_name',
      meta ->> 'full_name',
      meta ->> 'name',
      candidate
    ), ''),
    avatar
  );

  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;


-- ---------- 4. no listing the picture buckets ----------
-- Public buckets serve files by URL without a select policy. Uploading
-- and replacing your own files still works: you can read your own folder.
drop policy if exists "Public read for image buckets" on storage.objects;
drop policy if exists "Users read their own uploads" on storage.objects;
create policy "Users read their own uploads"
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('event-images', 'avatars', 'community-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );


-- ---------- 5. blocks during and after a party ----------

-- On block: drop follows both ways; take the blocked person off every one
-- of the blocker's parties that hasn't ended (frees their spot for the
-- waitlist, and the RSVP triggers take away the chat seat and the
-- address); withdraw invitations between the two, both ways.
-- The blocker's own RSVPs to the blocked person's parties are left alone
-- (HANDOFF.md, "left as they are"), but they can't see an invite-only one
-- any more (can_see_party below).
create or replace function private.apply_block()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);

  update public.event_attendees a
  set status = 'cancelled'
  from public.events e
  where a.event_id = e.id
    and e.host_id = new.blocker_id
    and a.user_id = new.blocked_id
    and a.status in ('going', 'waitlist', 'requested')
    and coalesce(e.end_time, e.start_time + interval '6 hours') > now();

  delete from public.event_invite_access x
  using public.events e
  where x.event_id = e.id
    and ((e.host_id = new.blocker_id and x.user_id = new.blocked_id)
      or (e.host_id = new.blocked_id and x.user_id = new.blocker_id));
  return new;
end;
$$;
revoke execute on function private.apply_block() from public, anon, authenticated;

create or replace function public.can_see_party(p_event uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from events e
     where e.id = p_event
       and (e.host_id = auth.uid()
            or (not private.is_blocked(auth.uid(), e.host_id)
                and (e.visibility = 'public'
                     or exists (select 1 from event_invite_access x
                                 where x.event_id = e.id and x.user_id = auth.uid())
                     or exists (select 1 from event_attendees a
                                 where a.event_id = e.id and a.user_id = auth.uid()
                                   and a.status in ('going', 'waitlist', 'requested')))))
  );
$$;
revoke execute on function public.can_see_party(uuid) from public;
grant execute on function public.can_see_party(uuid) to anon, authenticated;

-- Same as 00039, but blocked guests aren't re-invited or told.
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

    -- The true spot goes in; split_event_location() gives the repeat the
    -- same public pin as every other party at that address.
    insert into events (
      host_id, community_id, series_id, title, description, image_url,
      event_type, games, platforms, start_time, end_time, timezone,
      location_name, address, latitude, longitude, capacity, price,
      skill_level, equipment, rules, join_mode, visibility, status
    ) values (
      s.host_id, s.community_id, s.series_id, s.title, s.description, s.image_url,
      s.event_type, s.games, s.platforms, next_start,
      next_start + (s.end_time - s.start_time), s.timezone,
      s.location_name, loc.address, loc.latitude, loc.longitude, s.capacity, s.price,
      s.skill_level, s.equipment, s.rules, s.join_mode, s.visibility, 'published'
    )
    on conflict (series_id, start_time) where series_id is not null do nothing
    returning id into new_id;

    continue when new_id is null;
    made := made + 1;

    if s.visibility = 'invite' then
      insert into event_invite_access (event_id, user_id)
      select new_id, a.user_id
        from event_attendees a
       where a.event_id = s.id and a.status = 'going' and a.user_id <> s.host_id
         and not private.is_blocked(a.user_id, s.host_id)
      on conflict (event_id, user_id) do nothing;
    end if;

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
       and not private.is_blocked(a.user_id, s.host_id)
    on conflict (user_id, event_id) where type = 'party_repeat' do nothing;
  end loop;

  return made;
end;
$$;
revoke execute on function public.create_next_parties() from public, anon, authenticated;

-- Same as 00046, plus: no checking in across a block.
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
         e.host_id, e.status as event_status, e.start_time,
         coalesce(e.end_time, e.start_time + interval '4 hours') as end_time
    into a
    from event_attendees ea
    join events e on e.id = ea.event_id
   where ea.event_id = p_event and ea.user_id = me;

  if a.id is null or a.status <> 'going' then
    raise exception 'Only guests who are going can check in.' using errcode = 'P0001';
  end if;
  if private.is_blocked(me, a.host_id) then
    raise exception 'You can''t check in to this party.' using errcode = 'P0001';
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

-- Same as 00033, plus: no reviewing a host across a block.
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
       and coalesce(e.end_time, e.start_time) < now()
       and a.user_id = auth.uid()
       and a.status = 'going'
  );
$$;
revoke execute on function public.can_review(uuid, uuid) from public;
grant execute on function public.can_review(uuid, uuid) to anon, authenticated;


-- ---------- 6. check-ins are private ----------

-- Column privileges only take effect without a table-wide SELECT, so swap
-- it for the list of every other column. A column added to event_attendees
-- later is unreadable through the API until it is added here.
revoke select on public.event_attendees from anon, authenticated;
grant select (id, event_id, user_id, status, guests, message, joined_at)
  on public.event_attendees to anon, authenticated;

-- Who has checked in, for the host and for guests who are going. Everyone
-- else (signed out, a stranger, a waitlisted or blocked guest) gets nothing.
-- Only going guests are listed, and never someone the caller has blocked
-- or been blocked by.
create or replace function public.party_presence(p_events uuid[])
returns table (event_id uuid, user_id uuid, checked_in_at timestamptz, checked_in_by text)
language sql
stable
security definer set search_path = public
as $$
  select a.event_id, a.user_id, a.checked_in_at, a.checked_in_by
    from event_attendees a
    join events e on e.id = a.event_id
   where a.event_id = any (p_events)
     and a.status = 'going'
     and a.checked_in_at is not null
     and auth.uid() is not null
     and (e.host_id = auth.uid()
          or (not private.is_blocked(auth.uid(), e.host_id)
              and exists (select 1 from event_attendees me
                           where me.event_id = e.id
                             and me.user_id = auth.uid()
                             and me.status = 'going')))
     and (a.user_id = auth.uid() or not private.is_blocked(auth.uid(), a.user_id));
$$;
revoke execute on function public.party_presence(uuid[]) from public, anon;
grant execute on function public.party_presence(uuid[]) to authenticated;

-- "Showed up to N parties" on profiles, and the attendance history a host
-- sees on a request to join. Counts only parties that are over, so it
-- never says where someone is right now.
create or replace function public.showed_up_counts(p_users uuid[])
returns table (user_id uuid, parties integer)
language sql
stable
security definer set search_path = public
as $$
  select a.user_id, count(*)::integer
    from event_attendees a
    join events e on e.id = a.event_id
   where a.user_id = any (p_users)
     and a.checked_in_at is not null
     and coalesce(e.end_time, e.start_time + interval '4 hours') < now()
   group by a.user_id;
$$;
revoke execute on function public.showed_up_counts(uuid[]) from public;
grant execute on function public.showed_up_counts(uuid[]) to anon, authenticated;


-- ---------- backfills (last, so they run through the new code) ----------

-- 2. Areas from the private address.
update public.events e
   set area = a.new_area
  from (select l.event_id, public.area_from_address(l.address) as new_area
          from public.event_locations l) a
 where a.event_id = e.id
   and e.area is distinct from a.new_area
   and (a.new_area is null or a.new_area !~ '\d');

-- 1. Public pins. Writing the true spot back to events runs it through
-- split_event_location(), which keeps the true spot private and stores the
-- new stable pin. Nothing else on events changes.
update public.events e
   set latitude = l.latitude,
       longitude = l.longitude
  from public.event_locations l
 where l.event_id = e.id
   and l.latitude is not null
   and l.longitude is not null;
