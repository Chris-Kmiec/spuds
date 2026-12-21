-- =============================================================
-- SPUDS — sensible limits on what can be stored
--
-- The forms limit what people type (a title to 80 characters, a bio to
-- 300), but the database took anything: a 50,000-character party title or
-- a username with spaces and capitals was accepted through the API
-- (confirmed with tests, 2026-12-21). That is a cheap way to break pages
-- for everyone who views them, and odd usernames break profile links.
--
-- Limits here are deliberately looser than the forms, so tightening or
-- loosening a form never needs a migration. Checked against production on
-- 2026-12-21: no existing row breaks any of them. They are added NOT VALID
-- all the same, so applying this can never fail on old data; they apply to
-- every new or changed row.
-- =============================================================

alter table public.profiles
  drop constraint if exists profiles_username_format,
  add constraint profiles_username_format
    check (username ~ '^[a-z0-9_]{3,32}$') not valid,
  drop constraint if exists profiles_text_limits,
  add constraint profiles_text_limits check (
    char_length(coalesce(display_name, '')) <= 80
    and char_length(coalesce(bio, '')) <= 1000
    and char_length(coalesce(location, '')) <= 120
    and char_length(coalesce(avatar_url, '')) <= 1000
  ) not valid;

alter table public.events
  drop constraint if exists events_text_limits,
  add constraint events_text_limits check (
    char_length(title) between 1 and 120
    and char_length(coalesce(description, '')) <= 5000
    and char_length(coalesce(equipment, '')) <= 2000
    and char_length(coalesce(rules, '')) <= 2000
    and char_length(coalesce(location_name, '')) <= 200
    and char_length(coalesce(image_url, '')) <= 1000
    and cardinality(games) <= 30
    and cardinality(platforms) <= 30
  ) not valid,
  drop constraint if exists events_number_limits,
  add constraint events_number_limits check (
    capacity <= 1000 and price >= 0 and price <= 10000
  ) not valid;

alter table public.event_locations
  drop constraint if exists event_locations_address_limit,
  add constraint event_locations_address_limit
    check (char_length(coalesce(address, '')) <= 300) not valid;

alter table public.reviews
  drop constraint if exists reviews_text_limits,
  add constraint reviews_text_limits check (
    char_length(coalesce(comment, '')) <= 2000 and cardinality(tags) <= 20
  ) not valid;

alter table public.communities
  drop constraint if exists communities_text_limits,
  add constraint communities_text_limits check (
    char_length(name) between 1 and 100
    and char_length(slug) between 1 and 100
    and char_length(coalesce(description, '')) <= 5000
    and char_length(coalesce(location, '')) <= 120
    and char_length(coalesce(image_url, '')) <= 1000
    and cardinality(games) <= 30
  ) not valid;

alter table public.gaming_profiles
  drop constraint if exists gaming_profiles_list_limits,
  add constraint gaming_profiles_list_limits check (
    cardinality(favorite_games) <= 100
    and cardinality(platforms) <= 30
    and cardinality(play_styles) <= 30
    and cardinality(availability) <= 30
    and cardinality(goals) <= 30
  ) not valid;
