-- =============================================================
-- SPUDS — move the demo world from Chicago to metro Detroit
--
-- Spuds launches in the Detroit area, so the demo parties, hosts and
-- clans live there now. Venue names are made up (no real business should
-- look like it's hosting); addresses are street-level only. Only demo rows
-- (fixed ids from seed.sql) are touched; on a fresh database these updates
-- find nothing and seed.sql already has the Detroit data.
-- =============================================================

-- Parties: venue, private address (the split_event_location trigger moves
-- it to event_locations and derives the public "City, ST"), exact point
-- (the trigger re-applies the private pin offset) and time zone.
update public.events e
   set location_name = v.venue,
       address = v.address,
       latitude = v.lat,
       longitude = v.lng,
       timezone = 'America/Detroit'
  from (values
    ('e0000000-0000-0000-0000-000000000001'::uuid, 'Pixel Arcade Bar', 'Michigan Ave, Detroit, MI', 42.3317, -83.0700),
    ('e0000000-0000-0000-0000-000000000006'::uuid, 'Pixel Arcade Bar', 'Michigan Ave, Detroit, MI', 42.3317, -83.0700),
    ('e0000000-0000-0000-0000-000000000009'::uuid, 'Pixel Arcade Bar', 'Michigan Ave, Detroit, MI', 42.3317, -83.0700),
    ('e0000000-0000-0000-0000-000000000002'::uuid, 'Maria''s place', 'W 9 Mile Rd, Ferndale, MI', 42.4597, -83.1340),
    ('e0000000-0000-0000-0000-000000000003'::uuid, 'Hamtramck Book Exchange (back room)', 'Joseph Campau Ave, Hamtramck, MI', 42.3955, -83.0560),
    ('e0000000-0000-0000-0000-000000000004'::uuid, 'Level Up Gaming Lounge', 'Michigan Ave, Dearborn, MI', 42.3220, -83.1760),
    ('e0000000-0000-0000-0000-000000000008'::uuid, 'Level Up Gaming Lounge', 'Michigan Ave, Dearborn, MI', 42.3220, -83.1760),
    ('e0000000-0000-0000-0000-000000000005'::uuid, 'Brew & Board Café', 'S Washington Ave, Royal Oak, MI', 42.4880, -83.1440),
    ('e0000000-0000-0000-0000-000000000011'::uuid, 'Brew & Board Café', 'S Washington Ave, Royal Oak, MI', 42.4880, -83.1440),
    ('e0000000-0000-0000-0000-000000000007'::uuid, 'Meeple House Games Café', 'Woodward Ave, Detroit, MI', 42.3550, -83.0650),
    ('e0000000-0000-0000-0000-000000000010'::uuid, 'The Corner Booth (back room)', 'Cass Ave, Detroit, MI', 42.3470, -83.0590)
  ) as v(id, venue, address, lat, lng)
 where e.id = v.id;

update public.events
   set title = 'Mario Kart & Detroit-Style Pizza Night'
 where id = 'e0000000-0000-0000-0000-000000000002'
   and title = 'Mario Kart & Deep Dish Night';

-- Demo hosts: public neighbourhood and private home point.
update public.profiles p
   set location = v.loc
  from (values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'Corktown, Detroit'),
    ('a0000000-0000-0000-0000-000000000002'::uuid, 'Ferndale'),
    ('a0000000-0000-0000-0000-000000000003'::uuid, 'Hamtramck'),
    ('a0000000-0000-0000-0000-000000000004'::uuid, 'Dearborn'),
    ('a0000000-0000-0000-0000-000000000005'::uuid, 'Royal Oak'),
    ('a0000000-0000-0000-0000-000000000006'::uuid, 'Midtown, Detroit'),
    ('a0000000-0000-0000-0000-000000000007'::uuid, 'Ann Arbor'),
    ('a0000000-0000-0000-0000-000000000008'::uuid, 'Eastern Market, Detroit')
  ) as v(id, loc)
 where p.id = v.id;

update public.profile_private pp
   set latitude = v.lat, longitude = v.lng
  from (values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 42.3290, -83.0670),
    ('a0000000-0000-0000-0000-000000000002'::uuid, 42.4606, -83.1346),
    ('a0000000-0000-0000-0000-000000000003'::uuid, 42.3928, -83.0496),
    ('a0000000-0000-0000-0000-000000000004'::uuid, 42.3223, -83.1763),
    ('a0000000-0000-0000-0000-000000000005'::uuid, 42.4895, -83.1446),
    ('a0000000-0000-0000-0000-000000000006'::uuid, 42.3500, -83.0640),
    ('a0000000-0000-0000-0000-000000000007'::uuid, 42.2808, -83.7430),
    ('a0000000-0000-0000-0000-000000000008'::uuid, 42.3470, -83.0410)
  ) as v(id, lat, lng)
 where pp.user_id = v.id;

-- Demo clans.
update public.communities c
   set name = v.name, slug = v.slug, description = v.descr, location = v.loc
  from (values
    ('c0000000-0000-0000-0000-000000000001'::uuid, 'Motor City Smash', 'motor-city-smash',
     'Detroit''s friendliest Smash Ultimate scene. Weekly locals, monthly bracket nights, zero elitism. New players get a free bye into our hearts.',
     'Corktown, Detroit'),
    ('c0000000-0000-0000-0000-000000000002'::uuid, 'Detroit Retro Gamers', 'detroit-retro-gamers',
     'CRTs, cartridges, and couch co-op. We meet monthly to play the classics on original hardware. Bring a cart to swap!',
     'Hamtramck'),
    ('c0000000-0000-0000-0000-000000000003'::uuid, 'Dearborn LAN Club', 'dearborn-lan-club',
     'Bring-your-own-PC LAN parties, the way the internet intended. Gigabit switch provided. Pizza mandatory.',
     'Dearborn'),
    ('c0000000-0000-0000-0000-000000000004'::uuid, 'Cozy Gamers Detroit', 'cozy-gamers-detroit',
     'Low-stakes, high-comfort gaming hangs. Farming sims, puzzle games, and hot chocolate. Introverts welcome — parallel play encouraged.',
     'Royal Oak')
  ) as v(id, name, slug, descr, loc)
 where c.id = v.id;

update public.messages
   set content = 'Pizza poll: 2 Detroit-style + 1 thin crust for the wrong-opinion-havers?'
 where content = 'Pizza poll: 2 deep dish + 1 thin crust for the wrong-opinion-havers?';

-- The daily refresh keeps demo parties a few days ahead, now on Detroit time.
create or replace function public.refresh_demo_parties()
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  base timestamp := date_trunc('day', now() AT TIME ZONE 'America/Detroit');
begin
  with sched(id, d, sh, eh) as (values
    ('e0000000-0000-0000-0000-000000000008'::uuid, 1,  19, 22),
    ('e0000000-0000-0000-0000-000000000001'::uuid, 2,  18, 22),
    ('e0000000-0000-0000-0000-000000000011'::uuid, 2,  18, 22),
    ('e0000000-0000-0000-0000-000000000005'::uuid, 3,  18, 21),
    ('e0000000-0000-0000-0000-000000000002'::uuid, 4,  19, 23),
    ('e0000000-0000-0000-0000-000000000006'::uuid, 5,  18, 21),
    ('e0000000-0000-0000-0000-000000000003'::uuid, 6,  14, 18),
    ('e0000000-0000-0000-0000-000000000010'::uuid, 7,  16, 21),
    ('e0000000-0000-0000-0000-000000000004'::uuid, 9,  12, 22),
    ('e0000000-0000-0000-0000-000000000007'::uuid, 11, 19, 23)
  )
  update public.events e
  set start_time = (base + make_interval(days => s.d, hours => s.sh))
                     AT TIME ZONE 'America/Detroit',
      end_time   = (base + make_interval(days => s.d, hours => s.eh))
                     AT TIME ZONE 'America/Detroit'
  from sched s
  where e.id = s.id;

  update public.events
  set start_time = (base - interval '5 days' + interval '18 hours')
                     AT TIME ZONE 'America/Detroit',
      end_time   = (base - interval '5 days' + interval '22 hours')
                     AT TIME ZONE 'America/Detroit'
  where id = 'e0000000-0000-0000-0000-000000000009';
end;
$$;

revoke all on function public.refresh_demo_parties() from public, anon, authenticated;

select public.refresh_demo_parties();

-- New parties without a time zone default to the launch city.
alter table public.events alter column timezone set default 'America/Detroit';
update public.events
   set description = replace(description, 'Kopi Café', 'Brew & Board Café')
 where id = 'e0000000-0000-0000-0000-000000000005' and description like '%Kopi Café%';
