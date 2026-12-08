-- =============================================================
-- SPUDS — exact party locations are private
--
-- Before: events.address / latitude / longitude were readable by anyone
-- holding the public anon key, so "city only" for logged-out visitors was
-- only a UI rule. Parties at someone's home need better than that.
--
-- After:
--   * event_addresses holds the street address and exact coordinates.
--     Only the host and guests who are *going* can read it (RLS).
--   * events keeps public, approximate data only: `area` ("Chicago, IL")
--     and coordinates snapped to a ~1 km cell, so the map and distance
--     sorting still work without pinpointing a home.
--   * A trigger does the split on every insert/update, so the app (and any
--     older deploy still running) can keep writing address/lat/lng to
--     events as before; nothing exact is ever stored there.
-- =============================================================

create schema if not exists private;

-- "123 Main St, Chicago, IL 60601, USA" -> "Chicago, IL". Mirrors
-- areaFromAddress() in src/lib/utils.ts. Null when it can't tell safely.
create or replace function public.area_from_address(addr text)
returns text
language plpgsql
immutable
as $$
declare
  parts text[];
  n int;
  state text;
begin
  if addr is null then return null; end if;
  select array_agg(btrim(p)) into parts
  from unnest(string_to_array(addr, ',')) p
  where btrim(p) <> '';
  n := coalesce(array_length(parts, 1), 0);
  if n > 0 and parts[n] ~* '^(united states|usa|us)$' then
    n := n - 1;
  end if;
  if n >= 3 then
    state := btrim(regexp_replace(parts[n], '\s*\d{5}(-\d{4})?$', ''));
    return case when state <> '' then parts[n - 1] || ', ' || state end;
  end if;
  if n = 2 and parts[1] !~ '\d' then
    return parts[1] || ', ' || btrim(regexp_replace(parts[2], '\s*\d{5}(-\d{4})?$', ''));
  end if;
  return null;
end;
$$;

-- Snap to a 0.01° grid (~1 km), then nudge within the cell by a stable
-- per-party amount so neighbouring parties don't stack on one pin. The
-- result depends only on the cell, never the exact spot inside it.
create or replace function private.approx_coord(v double precision, seed uuid, axis int)
returns double precision
language sql
immutable
as $$
  select case when v is null then null else
    round(v::numeric, 2)::double precision
    + (get_byte(decode(md5(seed::text || axis::text), 'hex'), 0) / 255.0 - 0.5) * 0.008
  end;
$$;

create table if not exists public.event_addresses (
  event_id uuid primary key
    references public.events (id) on delete cascade
    deferrable initially deferred, -- written from the events BEFORE trigger
  address text,
  latitude double precision,
  longitude double precision,
  updated_at timestamptz not null default now()
);

alter table public.event_addresses enable row level security;
revoke insert, update, delete, truncate on public.event_addresses from anon, authenticated;

drop policy if exists "host and going guests can see the exact location" on public.event_addresses;
create policy "host and going guests can see the exact location"
  on public.event_addresses for select
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id and e.host_id = auth.uid()
    )
    or exists (
      select 1 from public.event_attendees a
      where a.event_id = event_addresses.event_id
        and a.user_id = auth.uid()
        and a.status = 'going'
    )
  );

alter table public.events add column if not exists area text;

-- ---------- backfill existing parties ----------
insert into public.event_addresses (event_id, address, latitude, longitude)
select id, nullif(btrim(address), ''), latitude, longitude
from public.events
where nullif(btrim(address), '') is not null or latitude is not null
on conflict (event_id) do nothing;

update public.events
set area = coalesce(public.area_from_address(address), area),
    address = null,
    latitude = private.approx_coord(latitude, id, 1),
    longitude = private.approx_coord(longitude, id, 2)
where address is not null or latitude is not null;

-- ---------- keep it that way ----------
create or replace function private.split_event_location()
returns trigger
language plpgsql
security definer set search_path = public, private
as $$
declare
  addr text := nullif(btrim(new.address), '');
  new_pin boolean := new.latitude is not null and new.longitude is not null and (
    tg_op = 'INSERT'
    or new.latitude is distinct from old.latitude
    or new.longitude is distinct from old.longitude
  );
begin
  if addr is null and not new_pin then
    new.address := null;
    return new;
  end if;

  insert into event_addresses (event_id, address, latitude, longitude)
  values (
    new.id,
    addr,
    case when new_pin then new.latitude end,
    case when new_pin then new.longitude end
  )
  on conflict (event_id) do update set
    address = coalesce(excluded.address, event_addresses.address),
    latitude = case when new_pin then excluded.latitude else event_addresses.latitude end,
    longitude = case when new_pin then excluded.longitude else event_addresses.longitude end,
    updated_at = now();

  if addr is not null then
    new.area := area_from_address(addr);
  end if;
  new.address := null;
  if new_pin then
    new.latitude := approx_coord(new.latitude, new.id, 1);
    new.longitude := approx_coord(new.longitude, new.id, 2);
  end if;
  return new;
end;
$$;

drop trigger if exists split_event_location on public.events;
create trigger split_event_location
  before insert or update of address, latitude, longitude on public.events
  for each row execute function private.split_event_location();
