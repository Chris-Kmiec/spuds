-- =============================================================
-- SPUDS — the database enforces the RSVP rules
--
-- Until now the app decided "going" or "waitlist" in its own code and the
-- database took whatever status it was sent. Anyone calling the API
-- directly could (all confirmed with tests, 2026-12-21):
--   * take a spot at a full party, or promote themselves off the waitlist;
--   * RSVP to a cancelled, draft or finished party;
--   * move their RSVP row to a different party (change event_id), which
--     skipped host approval, blocks and capacity, and unlocked that party's
--     address and chat;
--   * back-date joined_at to jump the waitlist;
--   * claim hundreds of extra guests.
--
-- One trigger now checks every write a guest makes to their own RSVP.
-- Writes made on someone's behalf (the host approving a request, the
-- waitlist moving up, a block, the scheduled jobs) are not the guest's own
-- and pass through, as with enforce_join_mode.
--
-- For app users nothing changes: the app already asks for the status this
-- trigger arrives at, and reads back what the database saved.
-- =============================================================

create or replace function private.enforce_rsvp_rules()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  party record;
  going_count integer;
  joining boolean;
begin
  -- Only the guest's own writes are checked here.
  if auth.uid() is null or auth.uid() <> new.user_id then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- An RSVP belongs to one person at one party, for good.
    if new.event_id <> old.event_id or new.user_id <> old.user_id then
      raise exception 'An RSVP can''t be moved to another party.' using errcode = 'P0001';
    end if;
    -- The place in line is the database's to keep.
    new.joined_at := old.joined_at;
  end if;

  -- Extra guests: the RSVP sheet offers up to +3.
  new.guests := least(greatest(coalesce(new.guests, 0), 0), 4);

  -- The app saves an RSVP as an upsert: Postgres runs the INSERT triggers
  -- first, finds the existing row, then runs the UPDATE triggers. When a
  -- row already exists this insert is about to become that update (or fail
  -- as a duplicate), so the decision belongs to the update pass, which can
  -- see what the guest holds today. Judging it here would count the guest's
  -- own spot against them and bump a confirmed guest to the waitlist.
  if tg_op = 'INSERT' and exists (
    select 1 from event_attendees
     where event_id = new.event_id and user_id = new.user_id
  ) then
    return new;
  end if;

  -- Taking, or asking for, a place they don't already hold.
  joining := new.status in ('going', 'waitlist', 'requested')
    and (tg_op = 'INSERT' or old.status not in ('going', 'waitlist', 'requested'));

  if joining or (new.status = 'going' and tg_op = 'UPDATE' and old.status <> 'going') then
    -- Lock the party so two people can't both take the last spot.
    select id, status, capacity, start_time, end_time
      into party
      from events
     where id = new.event_id
       for update;

    if party.id is null or party.status <> 'published'
       or coalesce(party.end_time, party.start_time) < now() then
      raise exception 'This party isn''t open for RSVPs.' using errcode = 'P0001';
    end if;

    -- Coming back after cancelling: to the back of the line.
    if tg_op = 'UPDATE' and joining then
      new.joined_at := now();
    end if;

    -- A full party means the waitlist, whatever was asked for. (On approval
    -- parties enforce_join_mode has already turned a new "going" into
    -- "requested", and kept an approved guest where the host put them.)
    if new.status = 'going' then
      select count(*) into going_count
        from event_attendees
       where event_id = new.event_id and status = 'going' and id <> new.id;
      if going_count >= party.capacity then
        new.status := 'waitlist';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.enforce_rsvp_rules() from public, anon, authenticated;

-- Named to sort after enforce_block_rsvp and enforce_join_mode: Postgres
-- runs a table's BEFORE triggers in name order, and this one needs to see
-- the status those two settle on. It fires on every column, not just
-- status, because moving event_id never touched status at all.
drop trigger if exists enforce_rsvp_rules on public.event_attendees;
create trigger enforce_rsvp_rules
  before insert or update on public.event_attendees
  for each row execute function private.enforce_rsvp_rules();
