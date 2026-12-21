-- =============================================================
-- SPUDS — delete my account
--
-- One function a signed-in person calls to remove their own account. It
-- asks for their username again, so a stray call can't do it by accident.
--
-- Before the account goes:
--   * guests of their upcoming parties are told the party is cancelled.
--     (The parties themselves are deleted with the host, so the notice
--     carries no party link.)
--   * a clan they created is handed to another member, admins first, then
--     whoever joined earliest, so other people's clans don't vanish. A
--     clan with nobody else in it is deleted.
--
-- Then the sign-in record is deleted, and the foreign keys remove the rest:
-- profile, gaming profile, location, parties they hosted (with addresses,
-- guest lists, chats and reviews), RSVPs, notes, messages, reviews written
-- and received, follows, blocks and notifications.
--
-- Kept on purpose: reports they made and reports about them, with the link
-- to the account removed (reports.* is ON DELETE SET NULL, 00024), so repeat
-- safety problems can still be recognised.
--
-- Uploaded images are removed by the app through the Storage API first
-- (src/app/(app)/profile/actions.ts): Supabase doesn't allow deleting
-- storage rows from SQL.
-- =============================================================

-- ---------- reports must survive the people in them ----------
-- reports_check said "a report names a person or a party", for the whole
-- life of the row. So when a reported person's account was deleted and the
-- link was set to null, the check failed and the delete was refused: a
-- reported person could not be removed at all, by themselves or by staff.
-- The rule belongs at the moment a report is filed, so it moves to a trigger.
alter table public.reports drop constraint if exists reports_check;

create or replace function private.require_report_target()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.reported_user_id is null and new.event_id is null then
    raise exception 'A report needs a person or a party.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.require_report_target() from public, anon, authenticated;

drop trigger if exists require_report_target on public.reports;
create trigger require_report_target
  before insert on public.reports
  for each row execute function private.require_report_target();

create or replace function public.delete_my_account(p_username text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
  my_name text;
  c record;
  heir uuid;
begin
  if me is null then
    raise exception 'Sign in to delete your account.' using errcode = 'P0001';
  end if;

  select username, coalesce(display_name, username) into my_username, my_name
    from profiles where id = me;
  if my_username is null
     or lower(btrim(coalesce(p_username, ''))) <> lower(my_username) then
    raise exception 'Type your username exactly to confirm.' using errcode = 'P0001';
  end if;

  -- Tell guests of upcoming parties. No event_id: the party is about to go.
  insert into notifications (user_id, type, body, link)
  select a.user_id, 'party_cancelled',
         my_name || ' cancelled ' || e.title || ' ('
           || to_char(e.start_time at time zone coalesce(e.timezone, 'America/Detroit'), 'Dy, Mon FMDD')
           || ')',
         '/discover'
    from events e
    join event_attendees a on a.event_id = e.id
   where e.host_id = me
     and e.status = 'published'
     and coalesce(e.end_time, e.start_time) > now()
     and a.status in ('going', 'waitlist', 'requested')
     and a.user_id <> me;

  -- Hand each clan to someone who is still there.
  for c in select id from communities where creator_id = me loop
    select m.user_id into heir
      from community_members m
     where m.community_id = c.id and m.user_id <> me
     order by (m.role = 'admin') desc, m.joined_at asc
     limit 1;
    if heir is not null then
      update communities set creator_id = heir where id = c.id;
      update community_members set role = 'owner'
       where community_id = c.id and user_id = heir;
    end if;
  end loop;

  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
