-- =============================================================
-- SPUDS — party mode (the during-party screen)
--   * events.now_playing: what's on right now, set by the host. Public,
--     like the party's game list: it shows on the party page while live.
--   * event_locations.arrival_note: how to get in (door code, buzzer,
--     "we're in the back room"). Private like the street address: only the
--     host and confirmed guests can read it (existing RLS on that table).
-- Both are written only through the host-checked functions below.
-- Safe to run twice.
-- =============================================================

alter table public.events
  add column if not exists now_playing text,
  add column if not exists now_playing_at timestamptz;

alter table public.events drop constraint if exists events_now_playing_len;
alter table public.events
  add constraint events_now_playing_len
  check (now_playing is null or char_length(now_playing) between 1 and 80);

alter table public.event_locations
  add column if not exists arrival_note text;

alter table public.event_locations drop constraint if exists event_locations_arrival_note_len;
alter table public.event_locations
  add constraint event_locations_arrival_note_len
  check (arrival_note is null or char_length(arrival_note) between 1 and 280);

-- What's on right now. Empty or null clears it.
create or replace function public.set_now_playing(p_event_id uuid, p_game text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  game text := nullif(btrim(coalesce(p_game, '')), '');
begin
  if not exists (
    select 1 from events where id = p_event_id and host_id = auth.uid()
  ) then
    raise exception 'Only the host can change what''s playing.';
  end if;
  if game is not null and char_length(game) > 80 then
    raise exception 'Keep it under 80 characters.';
  end if;

  update events
     set now_playing = game,
         now_playing_at = case when game is null then null else now() end
   where id = p_event_id;
end;
$$;

-- How to get in. Empty or null clears it.
create or replace function public.set_arrival_note(p_event_id uuid, p_note text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  note text := nullif(btrim(coalesce(p_note, '')), '');
  off record;
begin
  if not exists (
    select 1 from events where id = p_event_id and host_id = auth.uid()
  ) then
    raise exception 'Only the host can change the arrival note.';
  end if;
  if note is not null and char_length(note) > 280 then
    raise exception 'Keep it under 280 characters.';
  end if;

  if not exists (select 1 from event_locations where event_id = p_event_id) then
    off := random_pin_offset();
    insert into event_locations (event_id, offset_east_m, offset_north_m)
    values (p_event_id, off.east_m, off.north_m);
  end if;

  update event_locations
     set arrival_note = note, updated_at = now()
   where event_id = p_event_id;
end;
$$;

revoke all on function public.set_now_playing(uuid, text) from public;
revoke all on function public.set_arrival_note(uuid, text) from public;
grant execute on function public.set_now_playing(uuid, text) to authenticated;
grant execute on function public.set_arrival_note(uuid, text) to authenticated;
