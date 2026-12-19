-- =============================================================
-- SPUDS — lock down database functions exposed through the API
--
-- Supabase grants EXECUTE on every new public function to anon and
-- authenticated, so each one is callable at /rest/v1/rpc/<name> by anyone
-- holding the public anon key. The worst case found (2026-12-19):
-- create_notification let a logged-out stranger insert a notification for
-- any user, and notifications trigger a real Spuds email with a link of the
-- caller's choosing, i.e. phishing from our own domain.
--
-- Rule from here on: a public function is callable from the API only if
-- the app calls it with supabase.rpc(), and it checks the caller itself.
-- =============================================================

-- Internal helpers: only other (security definer) functions call these.
revoke execute on function public.create_notification(uuid, uuid, text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.refresh_demo_parties() from public, anon, authenticated;

-- Trigger functions. Postgres checks EXECUTE only when a trigger is created,
-- not when it fires, so revoking this changes nothing for the triggers.
revoke execute on function public.dispatch_notification_email() from public, anon, authenticated;
revoke execute on function public.handle_capacity_increase() from public, anon, authenticated;
revoke execute on function public.handle_new_community() from public, anon, authenticated;
revoke execute on function public.handle_new_event() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_rsvp_chat() from public, anon, authenticated;
revoke execute on function public.handle_waitlist_promotion() from public, anon, authenticated;
revoke execute on function public.notify_on_follow() from public, anon, authenticated;
revoke execute on function public.notify_on_review() from public, anon, authenticated;
revoke execute on function public.notify_on_rsvp() from public, anon, authenticated;
revoke execute on function public.split_event_location() from public, anon, authenticated;
revoke execute on function public.protect_checked_in_at() from public, anon, authenticated;

-- Host-only actions: they check auth.uid() is the host, but there is no
-- reason to let logged-out callers reach them at all.
revoke execute on function public.set_attendance(uuid, boolean) from public, anon;
revoke execute on function public.set_party_repeat(uuid, text) from public, anon;
grant execute on function public.set_attendance(uuid, boolean) to authenticated;
grant execute on function public.set_party_repeat(uuid, text) to authenticated;

-- Deliberately public, and safe to call by anyone:
--   record_party_view    (unique-view counter; ignores hosts, drafts)
--   unsubscribe_by_token (needs the private token from the email)
--   is_conversation_participant (used inside RLS policies; answers only
--                                about the caller's own auth.uid())
--   host_party_views     (signed-in only; returns the caller's own parties)

-- Pin search_path on the remaining helpers (Supabase linter 0011).
alter function public.after_party_nudge_at(timestamptz, timestamptz, text) set search_path = public;
alter function public.area_from_address(text) set search_path = public;
alter function public.next_party_start(timestamptz, text, text) set search_path = public;
alter function public.protect_checked_in_at() set search_path = public;
alter function public.random_pin_offset() set search_path = public;
