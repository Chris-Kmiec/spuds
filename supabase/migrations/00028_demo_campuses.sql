-- =============================================================
-- SPUDS — demo parties near the U of M (Ann Arbor) and MSU (East Lansing)
-- campuses. Venue names are made up; streets are real campus-area streets.
-- Times are set by refresh_demo_parties() below.
-- =============================================================

-- Only on a database that already has the demo users (production). A fresh
-- database gets these rows from seed.sql, which runs after the migrations.
do $demo$
begin
  if not exists (select 1 from public.profiles
                 where id = 'a0000000-0000-0000-0000-000000000007') then
    return;
  end if;

  insert into public.events
    (id, host_id, title, description, image_url, event_type, games, platforms,
     start_time, end_time, location_name, address, latitude, longitude,
     capacity, price, skill_level, equipment, rules, featured, status)
  values
    ('e0000000-0000-0000-0000-000000000012',
     'a0000000-0000-0000-0000-000000000007',
     'Smash Ultimate Campus Weekly',
     'Weekly Smash night a block off the Diag. Friendlies all night, a quick bracket at 8:30. Students and townies both welcome, no experience needed.',
     'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=1200&q=80',
     'gaming_party', array['Super Smash Bros. Ultimate'], array['Switch'],
     now() + interval '3 days', now() + interval '3 days 4 hours',
     'Blue Pixel Lounge', 'S State St, Ann Arbor, MI', 42.2780, -83.7405,
     24, 0, 'all', 'Five setups provided. Bring a GameCube controller if you have one.',
     '3 stock, 7 minutes. Winner stays on during friendlies.', false, 'published'),

    ('e0000000-0000-0000-0000-000000000013',
     'a0000000-0000-0000-0000-000000000007',
     'Study Break: Jackbox & Mario Kart',
     'Brain fried from studying? Come yell at Quiplash and race Mario Kart for a couple of hours. Snacks on the table, phones out for Jackbox.',
     'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=1200&q=80',
     'gaming_party', array['Jackbox Party Pack', 'Mario Kart 8 Deluxe'], array['Switch'],
     now() + interval '1 day', now() + interval '1 day 4 hours',
     'Kerrytown Board Game Café', 'N 4th Ave, Ann Arbor, MI', 42.2830, -83.7460,
     16, 0, 'all', 'Bring your phone for Jackbox.', null, false, 'published'),

    ('e0000000-0000-0000-0000-000000000014',
     'a0000000-0000-0000-0000-000000000001',
     'College Hoops Watch Party',
     'Big screen, back room, game on. Wear your colours. We keep the sound up for the big games.',
     'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&q=80',
     'sports_party', array['College basketball'], array[]::text[],
     now() + interval '5 days', now() + interval '5 days 3 hours',
     'South U Sports Bar (back room)', 'S University Ave, Ann Arbor, MI', 42.2750, -83.7340,
     40, 0, 'all', null, '21+ at the bar, all ages in the back room until 10.', false, 'published'),

    ('e0000000-0000-0000-0000-000000000015',
     'a0000000-0000-0000-0000-000000000006',
     'East Lansing LAN Night: Valorant + CS2',
     'Bring your rig or grab one of ours. 5v5 customs all night, team balancing at the door so nobody gets stomped.',
     'https://images.unsplash.com/photo-1560419015-7c427e8ae5ba?w=1200&q=80',
     'gaming_party', array['Valorant', 'Counter-Strike 2'], array['PC'],
     now() + interval '6 days', now() + interval '6 days 8 hours',
     'Grand River Gaming Lounge', 'E Grand River Ave, East Lansing, MI', 42.7360, -84.4800,
     20, 5.00, 'intermediate', '10 house PCs, or bring your own. Wired network, no Wi-Fi gaming.',
     'No smurfing. Comms in English so everyone can play.', false, 'published'),

    ('e0000000-0000-0000-0000-000000000016',
     'a0000000-0000-0000-0000-000000000005',
     'Catan & Chill Study Break',
     'Low-key board game night near campus. Catan, Codenames and whatever you bring. Teaching tables for first-timers.',
     'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=1200&q=80',
     'board_game', array['Catan', 'Codenames', 'Ticket to Ride'], array[]::text[],
     now() + interval '4 days', now() + interval '4 days 3 hours',
     'Green Tile Games Café', 'Albert Ave, East Lansing, MI', 42.7355, -84.4835,
     16, 0, 'all', 'Games provided.', null, false, 'published')
  on conflict (id) do nothing;

  -- Demo RSVPs shouldn't notify or email anyone.
  alter table public.event_attendees disable trigger on_attendee_notify;
  alter table public.event_attendees disable trigger on_attendee_notify_followers;

  insert into public.event_attendees (event_id, user_id, status, message)
  select v.event_id::uuid, p.id, 'going', v.msg
  from (values
    ('e0000000-0000-0000-0000-000000000012', 'fps_frank',    'Driving over from Lansing for this'),
    ('e0000000-0000-0000-0000-000000000012', 'potato_petey', null),
    ('e0000000-0000-0000-0000-000000000012', 'dpad_dana',    'Bringing two setups'),
    ('e0000000-0000-0000-0000-000000000013', 'cozy_cass',    'I need this so bad'),
    ('e0000000-0000-0000-0000-000000000013', 'mario_maria',  null),
    ('e0000000-0000-0000-0000-000000000014', 'indie_izzy',   null),
    ('e0000000-0000-0000-0000-000000000014', 'dpad_dana',    'Saving us a table'),
    ('e0000000-0000-0000-0000-000000000015', 'indie_izzy',   'Finally a LAN near me'),
    ('e0000000-0000-0000-0000-000000000015', 'potato_petey', null),
    ('e0000000-0000-0000-0000-000000000015', 'cozy_cass',    null),
    ('e0000000-0000-0000-0000-000000000016', 'retro_rachel', 'Teach me Catan pls'),
    ('e0000000-0000-0000-0000-000000000016', 'fps_frank',    null)
  ) as v(event_id, username, msg)
  join public.profiles p on p.username = v.username
  on conflict do nothing;

  alter table public.event_attendees enable trigger on_attendee_notify;
  alter table public.event_attendees enable trigger on_attendee_notify_followers;
end;
$demo$;

create or replace function public.refresh_demo_parties()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  base timestamp := date_trunc('day', now() AT TIME ZONE 'America/Detroit');
begin
  with sched(id, d, sh, eh) as (values
    ('e0000000-0000-0000-0000-000000000008'::uuid, 1,  19, 22),
    ('e0000000-0000-0000-0000-000000000013'::uuid, 1,  18, 22),
    ('e0000000-0000-0000-0000-000000000001'::uuid, 2,  18, 22),
    ('e0000000-0000-0000-0000-000000000011'::uuid, 2,  18, 22),
    ('e0000000-0000-0000-0000-000000000005'::uuid, 3,  18, 21),
    ('e0000000-0000-0000-0000-000000000012'::uuid, 3,  19, 23),
    ('e0000000-0000-0000-0000-000000000002'::uuid, 4,  19, 23),
    ('e0000000-0000-0000-0000-000000000016'::uuid, 4,  19, 22),
    ('e0000000-0000-0000-0000-000000000006'::uuid, 5,  18, 21),
    ('e0000000-0000-0000-0000-000000000014'::uuid, 5,  19, 22),
    ('e0000000-0000-0000-0000-000000000003'::uuid, 6,  14, 18),
    ('e0000000-0000-0000-0000-000000000015'::uuid, 6,  15, 23),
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
