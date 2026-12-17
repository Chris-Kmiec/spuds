-- =============================================================
-- SPUDS — private party locations
-- A party's street address and exact coordinates are only visible to its
-- host and to guests whose RSVP is confirmed ('going'). Everyone else —
-- logged-out visitors, link previews, the map — gets:
--   * events.area: "City, ST", derived from the address
--   * events.latitude/longitude: an approximate point 150–400 m from the
--     real one, offset by a random amount kept private per party
--
-- The exact values live in event_locations, readable only through RLS.
-- The app (and any older deploy still running) keeps writing address /
-- latitude / longitude to events as before: a trigger moves them into
-- event_locations and leaves only the public versions behind. An empty
-- string address ('') clears it.
-- =============================================================

alter table public.events add column if not exists area text;

create table if not exists public.event_locations (
  event_id uuid primary key
    references public.events (id) on delete cascade
    -- The trigger writes this row while the event row is still being
    -- inserted, so the reference is checked at commit.
    deferrable initially deferred,
  address text,
  latitude double precision,
  longitude double precision,
  -- Private per-party offset (metres east/north) behind the public pin.
  -- Random, so the public pin can't be reversed from the party id.
  offset_east_m double precision not null,
  offset_north_m double precision not null,
  updated_at timestamptz not null default now()
);

alter table public.event_locations enable row level security;
revoke all on public.event_locations from anon, authenticated;
grant select on public.event_locations to authenticated;

drop policy if exists "hosts and confirmed guests see the exact location"
  on public.event_locations;
create policy "hosts and confirmed guests see the exact location"
  on public.event_locations for select to authenticated
  using (
    exists (
      select 1 from public.events e
       where e.id = event_locations.event_id and e.host_id = auth.uid()
    )
    or exists (
      select 1 from public.event_attendees a
       where a.event_id = event_locations.event_id
         and a.user_id = auth.uid()
         and a.status = 'going'
    )
  );

-- "City, ST" from a street address. Returns null rather than guess, so a
-- street can never leak through. Mirrors the old areaFromAddress() in
-- src/lib/utils.ts.
create or replace function public.area_from_address(p_address text)
returns text
language plpgsql
immutable
as $$
declare
  parts text[];
  n int;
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
  if n > 0 and parts[n] ~* '^(united states|usa|us)$' then
    n := n - 1;
  end if;
  if n >= 3 then
    state := btrim(regexp_replace(parts[n], '\s*\d{5}(-\d{4})?$', ''));
    if state = '' then
      return null;
    end if;
    return parts[n - 1] || ', ' || state;
  end if;
  -- Already just "City, ST": safe only if nothing looks like a street number.
  if n = 2 and parts[1] !~ '\d' then
    return parts[1] || ', ' || btrim(regexp_replace(parts[2], '\s*\d{5}(-\d{4})?$', ''));
  end if;
  return null;
end;
$$;

-- A random offset 150–400 m in a random direction.
create or replace function public.random_pin_offset(out east_m double precision, out north_m double precision)
language plpgsql
volatile
as $$
declare
  angle double precision := random() * 2 * pi();
  dist double precision := 150 + random() * 250;
begin
  east_m := dist * cos(angle);
  north_m := dist * sin(angle);
end;
$$;

create or replace function public.split_event_location()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  loc event_locations;
  off record;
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
    off := random_pin_offset();
    insert into event_locations (event_id, offset_east_m, offset_north_m)
    values (new.id, off.east_m, off.north_m)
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
      new.latitude := new.latitude + loc.offset_north_m / 111320.0;
      new.longitude := new.longitude
        + loc.offset_east_m / (111320.0 * cos(radians(loc.latitude)));
    else
      new.latitude := null;
      new.longitude := null;
    end if;
  end if;

  update event_locations
     set address = loc.address,
         latitude = loc.latitude,
         longitude = loc.longitude,
         updated_at = now()
   where event_id = new.id;

  return new;
end;
$$;

-- Backfill every existing party, then install the trigger (in that order,
-- so the backfill's own update isn't treated as a new write).
drop trigger if exists split_event_location on public.events;

insert into public.event_locations
  (event_id, address, latitude, longitude, offset_east_m, offset_north_m)
select e.id, nullif(btrim(e.address), ''), e.latitude, e.longitude, o.east_m, o.north_m
  from public.events e
  cross join lateral public.random_pin_offset() o
 where (e.address is not null or e.latitude is not null)
on conflict (event_id) do nothing;

update public.events e
   set area = public.area_from_address(l.address),
       address = null,
       latitude = case when l.latitude is not null and l.longitude is not null
                       then l.latitude + l.offset_north_m / 111320.0 end,
       longitude = case when l.latitude is not null and l.longitude is not null
                        then l.longitude + l.offset_east_m / (111320.0 * cos(radians(l.latitude))) end
  from public.event_locations l
 where l.event_id = e.id;

create trigger split_event_location
  before insert or update on public.events
  for each row execute function public.split_event_location();
