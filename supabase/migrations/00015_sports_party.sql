-- =============================================================
-- SPUDS — add "Sports" as its own party type (game-day watch
-- parties: NFL Sundays, World Cup, fight nights). Previously
-- "Live sports" was just a suggestion under TV and movies.
-- =============================================================

alter table public.events drop constraint if exists events_event_type_check;

alter table public.events
  add constraint events_event_type_check
  check (event_type in ('gaming_party', 'board_game', 'watch_party', 'sports_party'));
