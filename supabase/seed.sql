-- =============================================================
-- SPUDS — seed data for local development
-- Demo users all share the password: spudspass123
-- Event dates are relative to now() so the feed always looks live.
-- =============================================================

-- ---------- demo auth users ----------
-- The on_auth_user_created trigger creates matching profile rows.
insert into auth.users
  (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
   confirmation_token, recovery_token, email_change, email_change_token_new)
select
  '00000000-0000-0000-0000-000000000000',
  u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('spudspass123', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('username', u.username, 'display_name', u.display_name),
  now() - interval '90 days', now(), '', '', '', ''
from (values
  ('a0000000-0000-0000-0000-000000000001'::uuid, 'petey@demo.getspuds.com',  'potato_petey', 'Pete Alvarez'),
  ('a0000000-0000-0000-0000-000000000002'::uuid, 'maria@demo.getspuds.com',  'mario_maria',  'Maria Chen'),
  ('a0000000-0000-0000-0000-000000000003'::uuid, 'rachel@demo.getspuds.com', 'retro_rachel', 'Rachel Kim'),
  ('a0000000-0000-0000-0000-000000000004'::uuid, 'larry@demo.getspuds.com',  'lan_larry',    'Larry Osei'),
  ('a0000000-0000-0000-0000-000000000005'::uuid, 'cass@demo.getspuds.com',   'cozy_cass',    'Cassidy Nguyen'),
  ('a0000000-0000-0000-0000-000000000006'::uuid, 'frank@demo.getspuds.com',  'fps_frank',    'Frank Delgado'),
  ('a0000000-0000-0000-0000-000000000007'::uuid, 'izzy@demo.getspuds.com',   'indie_izzy',   'Izzy Martins'),
  ('a0000000-0000-0000-0000-000000000008'::uuid, 'dana@demo.getspuds.com',   'dpad_dana',    'Dana Whitfield')
) as u (id, email, username, display_name);

insert into auth.identities
  (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  id::text, id,
  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users
where email like '%@demo.getspuds.com';

-- ---------- flesh out profiles ----------
update public.profiles p set
  avatar_url = 'https://api.dicebear.com/9.x/adventurer/png?size=160&seed=' || p.username,
  onboarded = true,
  location = v.location, bio = v.bio
from (values
  ('potato_petey', 'Corktown, Detroit', 42.3290, -83.0670, 'Smash TO and couch-multiplayer evangelist. If there''s a CRT and a GameCube, I''m there.'),
  ('mario_maria',  'Ferndale',  42.4606, -83.1346, 'Mario Kart shortcut scientist. Blue shells are a personality trait.'),
  ('retro_rachel', 'Hamtramck',       42.3928, -83.0496, 'Collecting SNES carts since before it was cool. I run the retro club.'),
  ('lan_larry',    'Dearborn',    42.3223, -83.1763, 'LAN party organizer. Yes, I''ll bring the switch. The network switch.'),
  ('cozy_cass',    'Royal Oak',42.4895, -83.1446, 'Stardew farmer, Animal Crossing decorator, professional vibe curator.'),
  ('fps_frank',    'Midtown, Detroit', 42.3500, -83.0640, 'Tac-shooter grinder trying to touch grass via LAN parties.'),
  ('indie_izzy',   'Ann Arbor',    42.2808, -83.7430, 'Indie game sommelier. Ask me for a rec and lose your weekend.'),
  ('dpad_dana',    'Eastern Market, Detroit',       42.3470, -83.0410, 'Fighting game newbie turned lab monster. Learning one combo at a time.')
) as v (username, location, lat, lng, bio)
where p.username = v.username;

-- Home coordinates are private (profile_private, migration 00021). They are
-- neighbourhood centres here, like onboarding's "use my city" would store.
update public.profile_private pp set latitude = v.lat, longitude = v.lng
from (values
  ('potato_petey', 42.3290, -83.0670),
  ('mario_maria',  42.4606, -83.1346),
  ('retro_rachel', 42.3928, -83.0496),
  ('lan_larry',    42.3223, -83.1763),
  ('cozy_cass',    42.4895, -83.1446),
  ('fps_frank',    42.3500, -83.0640),
  ('indie_izzy',   42.2808, -83.7430),
  ('dpad_dana',    42.3470, -83.0410)
) as v (username, lat, lng)
join public.profiles p on p.username = v.username
where pp.user_id = p.id;

-- ---------- gaming profiles ----------
insert into public.gaming_profiles (user_id, favorite_games, platforms, play_styles, availability, goals)
select p.id, v.games, v.platforms, v.styles, v.avail, v.goals
from (values
  ('potato_petey', array['Super Smash Bros. Ultimate','Mario Kart 8 Deluxe','Street Fighter 6'], array['Switch','GameCube'], array['Competitive','Social'], array['Weeknights','Weekends'], array['Host events','Build community']),
  ('mario_maria',  array['Mario Kart 8 Deluxe','Mario Party Superstars','Overcooked 2'], array['Switch'], array['Casual','Social'], array['Weekends'], array['Make friends','Try new games']),
  ('retro_rachel', array['Super Mario World','Chrono Trigger','Street Fighter II'], array['SNES','Genesis','Arcade'], array['Casual','Collector'], array['Weekends'], array['Host events','Build community']),
  ('lan_larry',    array['Rocket League','Valorant','Counter-Strike 2'], array['PC'], array['Competitive','Team player'], array['Weekends','Weeknights'], array['Host events','Find a squad']),
  ('cozy_cass',    array['Stardew Valley','Animal Crossing: New Horizons','Unpacking'], array['Switch','PC'], array['Casual','Cozy'], array['Weeknights'], array['Make friends']),
  ('fps_frank',    array['Valorant','Apex Legends','Halo Infinite'], array['PC','Xbox'], array['Competitive'], array['Weeknights'], array['Find a squad','Improve skills']),
  ('indie_izzy',   array['Hades II','Balatro','Celeste'], array['PC','Switch','Steam Deck'], array['Casual','Explorer'], array['Weekends'], array['Try new games','Make friends']),
  ('dpad_dana',    array['Street Fighter 6','Guilty Gear Strive','Tekken 8'], array['PS5','PC'], array['Learning','Competitive'], array['Weeknights','Weekends'], array['Improve skills','Make friends'])
) as v (username, games, platforms, styles, avail, goals)
join public.profiles p on p.username = v.username;

-- ---------- communities ----------
insert into public.communities (id, creator_id, name, slug, description, image_url, games, location)
values
  ('c0000000-0000-0000-0000-000000000001',
   (select id from public.profiles where username = 'potato_petey'),
   'Motor City Smash', 'motor-city-smash',
   'Detroit''s friendliest Smash Ultimate scene. Weekly locals, monthly bracket nights, zero elitism. New players get a free bye into our hearts.',
   'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=1200&q=80',
   array['Super Smash Bros. Ultimate','Super Smash Bros. Melee'], 'Corktown, Detroit'),
  ('c0000000-0000-0000-0000-000000000002',
   (select id from public.profiles where username = 'retro_rachel'),
   'Detroit Retro Gamers', 'detroit-retro-gamers',
   'CRTs, cartridges, and couch co-op. We meet monthly to play the classics on original hardware. Bring a cart to swap!',
   'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=1200&q=80',
   array['Super Mario World','Street Fighter II','GoldenEye 007'], 'Hamtramck'),
  ('c0000000-0000-0000-0000-000000000003',
   (select id from public.profiles where username = 'lan_larry'),
   'Dearborn LAN Club', 'dearborn-lan-club',
   'Bring-your-own-PC LAN parties, the way the internet intended. Gigabit switch provided. Pizza mandatory.',
   'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&q=80',
   array['Rocket League','Valorant','Counter-Strike 2'], 'Dearborn'),
  ('c0000000-0000-0000-0000-000000000004',
   (select id from public.profiles where username = 'cozy_cass'),
   'Cozy Gamers Detroit', 'cozy-gamers-detroit',
   'Low-stakes, high-comfort gaming hangs. Farming sims, puzzle games, and hot chocolate. Introverts welcome — parallel play encouraged.',
   'https://images.unsplash.com/photo-1493711662062-fa541adb3fc8?w=1200&q=80',
   array['Stardew Valley','Animal Crossing: New Horizons','Balatro'], 'Royal Oak');

-- extra members (creators were auto-added as owners by trigger)
insert into public.community_members (community_id, user_id, role)
select c.id, p.id, 'member'
from (values
  ('motor-city-smash', 'dpad_dana'), ('motor-city-smash', 'mario_maria'), ('motor-city-smash', 'frank@x'),
  ('detroit-retro-gamers', 'potato_petey'), ('detroit-retro-gamers', 'indie_izzy'),
  ('dearborn-lan-club', 'fps_frank'), ('dearborn-lan-club', 'dpad_dana'),
  ('cozy-gamers-detroit', 'indie_izzy'), ('cozy-gamers-detroit', 'mario_maria')
) as v (slug, username)
join public.communities c on c.slug = v.slug
join public.profiles p on p.username = case when v.username = 'frank@x' then 'fps_frank' else v.username end;

-- ---------- events ----------
-- Conversations for each event are auto-created by trigger.
insert into public.events
  (id, host_id, community_id, title, description, image_url, event_type, games, platforms,
   start_time, end_time, location_name, address, latitude, longitude,
   capacity, price, skill_level, equipment, rules, featured, status)
values
  ('e0000000-0000-0000-0000-000000000001',
   (select id from public.profiles where username = 'potato_petey'),
   'c0000000-0000-0000-0000-000000000001',
   'Smash Ultimate Weekly #42',
   'Our flagship weekly! Four setups, friendlies from 6, bracket at 7:30. Loser''s bracket runs full — everyone gets at least 4 games. First-timers: come at 6 and we''ll pair you with a mentor for warmups.',
   'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=1200&q=80',
   'gaming_party', array['Super Smash Bros. Ultimate'], array['Switch'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '2 days 18 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '2 days 22 hours') AT TIME ZONE 'America/Detroit',
   'Pixel Arcade Bar', 'Michigan Ave, Detroit, MI', 42.3317, -83.0700,
   32, 5.00, 'all', '4 full setups provided. Bring your own GameCube controller if you have one.',
   'Standard ruleset, 3 stock, 7 minutes. Be cool to new players.', true, 'published'),

  ('e0000000-0000-0000-0000-000000000002',
   (select id from public.profiles where username = 'mario_maria'),
   null,
   'Mario Kart & Detroit-Style Pizza Night',
   'Eight racers, one projector, unlimited pizza. We run a full 48-track gauntlet with rotating seats — winner stays on. Expect yelling. Friendly yelling.',
   'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=1200&q=80',
   'gaming_party', array['Mario Kart 8 Deluxe'], array['Switch'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '4 days 19 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '4 days 23 hours') AT TIME ZONE 'America/Detroit',
   'Maria''s place', 'W 9 Mile Rd, Ferndale, MI', 42.4597, -83.1340,
   8, 0, 'all', 'Everything provided — controllers, pizza, and a couch with lumbar support.',
   'House rules: no items off, ever. 150cc. Blue shell grudges expire at midnight.', true, 'published'),

  ('e0000000-0000-0000-0000-000000000003',
   (select id from public.profiles where username = 'retro_rachel'),
   'c0000000-0000-0000-0000-000000000002',
   'SNES Sunday: Retro Couch Classics',
   'Original hardware, CRT glow, and a stack of carts: Super Mario World, Street Fighter II, F-Zero, Chrono Trigger on the side setup. Cart swap table — bring your doubles!',
   'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=1200&q=80',
   'gaming_party', array['Super Mario World','Street Fighter II','F-Zero'], array['SNES'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '6 days 14 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '6 days 18 hours') AT TIME ZONE 'America/Detroit',
   'Hamtramck Book Exchange (back room)', 'Joseph Campau Ave, Hamtramck, MI', 42.3955, -83.0560,
   16, 0, 'all', 'Two CRT setups + one modded console on the big screen. Carts provided, swaps welcome.',
   null, false, 'published'),

  ('e0000000-0000-0000-0000-000000000004',
   (select id from public.profiles where username = 'lan_larry'),
   'c0000000-0000-0000-0000-000000000003',
   '16-Player LAN: Rocket League + Valorant',
   'BYOPC LAN in a real venue with real bandwidth. Rocket League 3s round-robin in the afternoon, Valorant 10-mans at night. Gigabit switch, power strips, and cold brew provided.',
   'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&q=80',
   'gaming_party', array['Rocket League','Valorant'], array['PC'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '9 days 12 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '9 days 22 hours') AT TIME ZONE 'America/Detroit',
   'Level Up Gaming Lounge', 'Michigan Ave, Dearborn, MI', 42.3220, -83.1760,
   16, 15.00, 'intermediate', 'Bring your PC/laptop + peripherals + ethernet cable. Monitors available to rent for $5.',
   'No smurfing. Comms stay friendly. We play for the story, not the rank.', true, 'published'),

  ('e0000000-0000-0000-0000-000000000005',
   (select id from public.profiles where username = 'cozy_cass'),
   'c0000000-0000-0000-0000-000000000004',
   'Cozy Café Hangout: Stardew & Switch',
   'Bring your Switch or Steam Deck to the quiet back room of Brew & Board Café. We co-op Stardew, visit each other''s islands, and compare Balatro runs. Zero pressure to socialize — parallel play is the point.',
   'https://images.unsplash.com/photo-1493711662062-fa541adb3fc8?w=1200&q=80',
   'gaming_party', array['Stardew Valley','Animal Crossing: New Horizons','Balatro'], array['Switch','Steam Deck'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '3 days 18 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '3 days 21 hours') AT TIME ZONE 'America/Detroit',
   'Brew & Board Café', 'S Washington Ave, Royal Oak, MI', 42.4880, -83.1440,
   12, 0, 'all', 'Bring your own handheld. Café asks we each order something.',
   null, false, 'published'),

  ('e0000000-0000-0000-0000-000000000006',
   (select id from public.profiles where username = 'potato_petey'),
   null,
   'Fighting Game Fundamentals (Beginner Night)',
   'Never played a fighting game offline? This is your night. We cover movement, spacing, and your first real combo in SF6 and Smash. Mentors at every setup. The only bad question is a Smash Ball question.',
   'https://images.unsplash.com/photo-1612287230202-1ff1d85d1bdf?w=1200&q=80',
   'gaming_party', array['Street Fighter 6','Super Smash Bros. Ultimate'], array['PS5','Switch'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '5 days 18 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '5 days 21 hours') AT TIME ZONE 'America/Detroit',
   'Pixel Arcade Bar', 'Michigan Ave, Detroit, MI', 42.3317, -83.0700,
   12, 0, 'beginner', 'All setups and controllers provided, including leverless if you want to try one.',
   'Beginner-only bracket at the end — mentors spectate, no sharks.', false, 'published'),

  ('e0000000-0000-0000-0000-000000000007',
   (select id from public.profiles where username = 'mario_maria'),
   null,
   'Mario Party Chaos: Friendship Stress Test',
   'Two boards, four hours, at least one alliance betrayal. We rotate all attendees through so nobody sits long. Minigame practice lobby on the second TV.',
   'https://images.unsplash.com/photo-1552820728-8b83bb6b773f?w=1200&q=80',
   'gaming_party', array['Mario Party Superstars'], array['Switch'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '11 days 19 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '11 days 23 hours') AT TIME ZONE 'America/Detroit',
   'Meeple House Games Café', 'Woodward Ave, Detroit, MI', 42.3550, -83.0650,
   12, 0, 'all', 'Provided. Just bring the capacity for forgiveness.',
   null, false, 'published'),

  ('e0000000-0000-0000-0000-000000000008',
   (select id from public.profiles where username = 'lan_larry'),
   'c0000000-0000-0000-0000-000000000003',
   'Rocket League 2v2 Ladder Night',
   'Casual ladder night — rotate partners every 3 matches so you meet everyone. Great warmup for the big LAN. All ranks welcome, we seed fairly.',
   'https://images.unsplash.com/photo-1560419015-7c427e8ae5ba?w=1200&q=80',
   'gaming_party', array['Rocket League'], array['PC'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '1 day 19 hours') AT TIME ZONE 'America/Detroit', (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '1 day 22 hours') AT TIME ZONE 'America/Detroit',
   'Level Up Gaming Lounge', 'Michigan Ave, Dearborn, MI', 42.3220, -83.1760,
   12, 10.00, 'all', 'Lounge PCs included in price.',
   null, false, 'published'),

  -- A completed event so reviews and history have something to hang on
  ('e0000000-0000-0000-0000-000000000009',
   (select id from public.profiles where username = 'potato_petey'),
   'c0000000-0000-0000-0000-000000000001',
   'Smash Ultimate Weekly #41',
   'Last week''s weekly. 28 entrants, bracket ran clean, dpad_dana got her first tournament win in pools!',
   'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=1200&q=80',
   'gaming_party', array['Super Smash Bros. Ultimate'], array['Switch'],
   now() - interval '5 days', now() - interval '5 days' + interval '4 hours',
   'Pixel Arcade Bar', 'Michigan Ave, Detroit, MI', 42.3317, -83.0700,
   32, 5.00, 'all', null, null, false, 'completed'),

  -- A watch party to showcase the content-first flow
  ('e0000000-0000-0000-0000-000000000010',
   (select id from public.profiles where username = 'fps_frank'),
   null,
   'Worlds Finals Watch Party',
   'The League of Legends Worlds grand final on the big screen. We open two hours early for the pre-show and side bets (bragging rights only). Projector, surround sound, and a taco bar — come loud.',
   'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&q=80',
   'watch_party',
   array['Esports finals', 'League of Legends Worlds', 'Live sports'],
   array[]::text[],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '7 days 16 hours') AT TIME ZONE 'America/Detroit',
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '7 days 21 hours') AT TIME ZONE 'America/Detroit',
   'The Corner Booth (back room)', 'Cass Ave, Detroit, MI', 42.3470, -83.0590,
   40, 0, 'all',
   'Projector + surround provided. Grab a seat early; taco bar opens at kickoff.',
   'Spoiler-free if you''re late. Cheer hard, boo softly.', true, 'published'),

  -- A board game night to showcase the tabletop event type
  ('e0000000-0000-0000-0000-000000000011',
   (select id from public.profiles where username = 'cozy_cass'),
   'c0000000-0000-0000-0000-000000000004',
   'Cozy Board Game Night',
   'Low-key tabletop hangout at the café. We''ll have Catan, Wingspan, and Azul out, plus a teaching table for anyone new to a game. Bring a favorite if you''ve got one — we love learning new ones.',
   'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=1200&q=80',
   'board_game',
   array['Catan', 'Wingspan', 'Azul', 'Codenames'],
   array[]::text[],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '2 days 18 hours') AT TIME ZONE 'America/Detroit',
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '2 days 22 hours') AT TIME ZONE 'America/Detroit',
   'Brew & Board Café', 'S Washington Ave, Royal Oak, MI', 42.4880, -83.1440,
   16, 0, 'all',
   'Big tables and a teaching corner. Café asks each guest order something. BYO games welcome.',
   'Newbies encouraged — someone will teach you. Snacks off the board, please.', false, 'published'),

  -- Campus parties: U of M (Ann Arbor) and MSU (East Lansing)
  ('e0000000-0000-0000-0000-000000000012',
   (select id from public.profiles where username = 'indie_izzy'),
   null,
   'Smash Ultimate Campus Weekly',
   'Weekly Smash night a block off the Diag. Friendlies all night, a quick bracket at 8:30. Students and townies both welcome, no experience needed.',
   'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=1200&q=80',
   'gaming_party', array['Super Smash Bros. Ultimate'], array['Switch'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '3 days 19 hours') AT TIME ZONE 'America/Detroit',
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '3 days 23 hours') AT TIME ZONE 'America/Detroit',
   'Blue Pixel Lounge', 'S State St, Ann Arbor, MI', 42.2780, -83.7405,
   24, 0, 'all', 'Five setups provided. Bring a GameCube controller if you have one.', '3 stock, 7 minutes. Winner stays on during friendlies.', false, 'published'),

  ('e0000000-0000-0000-0000-000000000013',
   (select id from public.profiles where username = 'indie_izzy'),
   null,
   'Study Break: Jackbox & Mario Kart',
   'Brain fried from studying? Come yell at Quiplash and race Mario Kart for a couple of hours. Snacks on the table, phones out for Jackbox.',
   'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=1200&q=80',
   'gaming_party', array['Jackbox Party Pack', 'Mario Kart 8 Deluxe'], array['Switch'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '1 days 18 hours') AT TIME ZONE 'America/Detroit',
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '1 days 22 hours') AT TIME ZONE 'America/Detroit',
   'Kerrytown Board Game Café', 'N 4th Ave, Ann Arbor, MI', 42.2830, -83.7460,
   16, 0, 'all', 'Bring your phone for Jackbox.', null, false, 'published'),

  ('e0000000-0000-0000-0000-000000000014',
   (select id from public.profiles where username = 'potato_petey'),
   null,
   'College Hoops Watch Party',
   'Big screen, back room, game on. Wear your colours. We keep the sound up for the big games.',
   'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&q=80',
   'sports_party', array['College basketball'], array[]::text[],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '5 days 19 hours') AT TIME ZONE 'America/Detroit',
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '5 days 22 hours') AT TIME ZONE 'America/Detroit',
   'South U Sports Bar (back room)', 'S University Ave, Ann Arbor, MI', 42.2750, -83.7340,
   40, 0, 'all', null, '21+ at the bar, all ages in the back room until 10.', false, 'published'),

  ('e0000000-0000-0000-0000-000000000015',
   (select id from public.profiles where username = 'fps_frank'),
   null,
   'East Lansing LAN Night: Valorant + CS2',
   'Bring your rig or grab one of ours. 5v5 customs all night, team balancing at the door so nobody gets stomped.',
   'https://images.unsplash.com/photo-1560419015-7c427e8ae5ba?w=1200&q=80',
   'gaming_party', array['Valorant', 'Counter-Strike 2'], array['PC'],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '6 days 15 hours') AT TIME ZONE 'America/Detroit',
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '6 days 23 hours') AT TIME ZONE 'America/Detroit',
   'Grand River Gaming Lounge', 'E Grand River Ave, East Lansing, MI', 42.7360, -84.4800,
   20, 5.00, 'intermediate', '10 house PCs, or bring your own. Wired network, no Wi-Fi gaming.', 'No smurfing. Comms in English so everyone can play.', false, 'published'),

  ('e0000000-0000-0000-0000-000000000016',
   (select id from public.profiles where username = 'cozy_cass'),
   null,
   'Catan & Chill Study Break',
   'Low-key board game night near campus. Catan, Codenames and whatever you bring. Teaching tables for first-timers.',
   'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=1200&q=80',
   'board_game', array['Catan', 'Codenames', 'Ticket to Ride'], array[]::text[],
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '4 days 19 hours') AT TIME ZONE 'America/Detroit',
   (date_trunc('day', now() AT TIME ZONE 'America/Detroit') + interval '4 days 22 hours') AT TIME ZONE 'America/Detroit',
   'Green Tile Games Café', 'Albert Ave, East Lansing, MI', 42.7355, -84.4835,
   16, 0, 'all', 'Games provided.', null, false, 'published');

-- ---------- RSVPs (trigger adds attendees to event chats) ----------
insert into public.event_attendees (event_id, user_id, status, message)
select v.event_id::uuid, p.id, 'going', v.msg
from (values
  ('e0000000-0000-0000-0000-000000000001', 'dpad_dana',    'Running it back after last week!!'),
  ('e0000000-0000-0000-0000-000000000001', 'mario_maria',  null),
  ('e0000000-0000-0000-0000-000000000001', 'fps_frank',    'First Smash local, be gentle'),
  ('e0000000-0000-0000-0000-000000000001', 'indie_izzy',   null),
  ('e0000000-0000-0000-0000-000000000002', 'potato_petey', 'I main the blue shell'),
  ('e0000000-0000-0000-0000-000000000002', 'cozy_cass',    null),
  ('e0000000-0000-0000-0000-000000000002', 'indie_izzy',   null),
  ('e0000000-0000-0000-0000-000000000003', 'indie_izzy',   'Bringing my Earthbound cart for show and tell'),
  ('e0000000-0000-0000-0000-000000000003', 'potato_petey', null),
  ('e0000000-0000-0000-0000-000000000004', 'fps_frank',    'Finally, LAN Valorant'),
  ('e0000000-0000-0000-0000-000000000004', 'dpad_dana',    null),
  ('e0000000-0000-0000-0000-000000000005', 'mario_maria',  null),
  ('e0000000-0000-0000-0000-000000000005', 'indie_izzy',   'Balatro corner, assemble'),
  ('e0000000-0000-0000-0000-000000000006', 'dpad_dana',    null),
  ('e0000000-0000-0000-0000-000000000006', 'cozy_cass',    'Trying something new!'),
  ('e0000000-0000-0000-0000-000000000008', 'fps_frank',    null),
  ('e0000000-0000-0000-0000-000000000009', 'dpad_dana',    null),
  ('e0000000-0000-0000-0000-000000000009', 'mario_maria',  null),
  ('e0000000-0000-0000-0000-000000000009', 'fps_frank',    null),
  ('e0000000-0000-0000-0000-000000000010', 'dpad_dana',    'Bringing a jersey'),
  ('e0000000-0000-0000-0000-000000000010', 'lan_larry',    null),
  ('e0000000-0000-0000-0000-000000000010', 'indie_izzy',   'Here for the tacos, staying for the game'),
  ('e0000000-0000-0000-0000-000000000011', 'indie_izzy',   'Teaching Wingspan if anyone wants in'),
  ('e0000000-0000-0000-0000-000000000011', 'mario_maria',  null),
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
) as v (event_id, username, msg)
join public.profiles p on p.username = v.username;

-- ---------- event chat messages ----------
insert into public.messages (conversation_id, sender_id, content, created_at)
select c.id, p.id, v.content, now() - (v.mins_ago || ' minutes')::interval
from (values
  ('e0000000-0000-0000-0000-000000000001', 'potato_petey', 'Setups confirmed for Thursday — we have 4 full stations plus a warmup dock. Bracket starts 7:30 SHARP this time (looking at nobody in particular).', 2880),
  ('e0000000-0000-0000-0000-000000000001', 'dpad_dana',    'That was one time 😤 also I''m bringing homemade cookies as bracket bribes', 2700),
  ('e0000000-0000-0000-0000-000000000001', 'fps_frank',    'First timer here — do I need my own controller?', 1500),
  ('e0000000-0000-0000-0000-000000000001', 'potato_petey', 'We''ve got spares! But if you get hooked (you will), a GC controller is the classic first purchase.', 1440),
  ('e0000000-0000-0000-0000-000000000002', 'mario_maria',  'Pizza poll: 2 Detroit-style + 1 thin crust for the wrong-opinion-havers?', 4000),
  ('e0000000-0000-0000-0000-000000000002', 'potato_petey', 'thin crust erasure. rigged like your item settings', 3900),
  ('e0000000-0000-0000-0000-000000000005', 'cozy_cass',    'Reminder the back room opens at 6 — grab a drink up front first. I''ll have my island open for visitors 🏝️', 800),
  ('e0000000-0000-0000-0000-000000000004', 'lan_larry',    'Network config posted. If your PC can''t do ethernet, DM me and I''ll bring a USB adapter.', 5000)
) as v (event_id, username, content, mins_ago)
join public.conversations c on c.event_id = v.event_id::uuid
join public.profiles p on p.username = v.username;

-- ---------- reviews (for the completed weekly) ----------
insert into public.reviews (reviewer_id, reviewed_user_id, event_id, rating, comment, tags)
select r.id, h.id, 'e0000000-0000-0000-0000-000000000009', v.rating, v.comment, v.tags
from (values
  ('dpad_dana',   5, 'Pete runs the tightest bracket in the city and somehow makes losing fun. Got my first pools win and the whole venue cheered.', array['Organized','Beginner friendly','Great setup']),
  ('mario_maria', 5, 'Showed up alone, left with a crew. The mentor pairing for new players is such a good idea.', array['Friendly','Beginner friendly']),
  ('fps_frank',   4, 'Great event, ran a little long but the setups were pristine. Will be back.', array['Great setup','Organized'])
) as v (username, rating, comment, tags)
join public.profiles r on r.username = v.username
cross join (select id from public.profiles where username = 'potato_petey') h;

-- ---------- follows ----------
insert into public.follows (follower_id, following_id)
select f.id, g.id
from (values
  ('dpad_dana', 'potato_petey'), ('mario_maria', 'potato_petey'), ('fps_frank', 'potato_petey'),
  ('potato_petey', 'dpad_dana'), ('indie_izzy', 'cozy_cass'), ('cozy_cass', 'indie_izzy'),
  ('fps_frank', 'lan_larry'), ('dpad_dana', 'mario_maria')
) as v (follower, following)
join public.profiles f on f.username = v.follower
join public.profiles g on g.username = v.following;
