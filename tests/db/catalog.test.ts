/**
 * Rules about the shape of the database itself, read from Postgres's
 * catalog. These catch the mistake before anyone can exploit it: a new
 * table without row-level security, or a new function left callable from
 * the public API (Supabase grants that by default).
 *
 * When one of these fails after a migration, the fix is almost always in
 * the migration. Only add to an allow-list here on purpose, with a reason.
 */
import { describe, expect, it } from "vitest";
import { sql } from "../support/world";

/**
 * Functions the app calls with supabase.rpc(), or that policies need.
 * Each checks the caller itself. Everything else must be closed.
 */
const CALLABLE_BY_ANYONE = [
  "public.record_party_view", // unique-view counter; ignores hosts and drafts
  "public.unsubscribe_by_token", // needs the private token from an email
  "public.is_conversation_participant", // used inside policies; answers about the caller only
  "public.can_add_participant", // used inside a policy; answers about the caller only
  "public.can_review", // used inside a policy; answers about the caller only
  "public.can_see_party", // used inside policies; answers about the caller only
  "public.blocked_user_ids", // the caller's own blocks, both directions; used inside a policy, empty when logged out
  "public.showed_up_counts", // the public "showed up to N parties" badge; finished parties only
  "private.is_allowed_image_url", // used by CHECK constraints, which run as the writer; pure, and the API doesn't expose private
];
const CALLABLE_WHEN_SIGNED_IN = [
  "public.accept_terms", // the caller's own record, stamped by the database
  "public.admin_totals", // admins only (checked inside)
  "public.admin_weekly_numbers", // admins only (checked inside)
  "public.check_in_myself", // the caller's own RSVP, inside the party's hours
  "public.delete_my_account", // the caller's own account, username retyped
  "public.host_party_views", // the caller's own parties
  "public.is_admin", // answers about the caller only
  "public.party_presence", // check-ins, for the host and going guests only (checked inside)
  "public.record_signup_source", // the caller's own row, written once
  "public.redeem_party_invite", // needs the host's secret code
  "public.reset_party_invite", // host only (checked inside)
  "public.respond_to_request", // host only (checked inside)
  "public.set_attendance", // host only (checked inside)
  "public.set_demo_parties", // admins only (checked inside)
  "public.set_party_repeat", // host only (checked inside)
];

describe("database shape", () => {
  it("every table in public has row-level security switched on", async () => {
    const rows = await sql<{ table: string }>(`
      select c.relname as "table"
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    expect(rows.map((r) => r.table)).toEqual([]);
  });

  it("nothing in the private schema is reachable through the API", async () => {
    const rows = await sql<{ role: string; table: string }>(`
      select grantee as role, table_name as "table"
      from information_schema.role_table_grants
      where table_schema = 'private' and grantee in ('anon', 'authenticated')`);
    expect(rows).toEqual([]);
  });

  it("only the listed functions can be called from the API", async () => {
    const rows = await sql<{ fn: string; anon: boolean; authenticated: boolean }>(`
      select n.nspname || '.' || p.proname as fn,
             has_function_privilege('anon', p.oid, 'execute') as anon,
             has_function_privilege('authenticated', p.oid, 'execute') as authenticated
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
      order by 1`);
    const anon = rows.filter((r) => r.anon).map((r) => r.fn);
    const signedIn = rows.filter((r) => r.authenticated).map((r) => r.fn);
    expect(anon.sort()).toEqual([...CALLABLE_BY_ANYONE].sort());
    expect(signedIn.sort()).toEqual([...CALLABLE_BY_ANYONE, ...CALLABLE_WHEN_SIGNED_IN].sort());
  });

  it("every function that runs with elevated rights pins its search_path", async () => {
    const rows = await sql<{ fn: string }>(`
      select n.nspname || '.' || p.proname as fn
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
    expect(rows.map((r) => r.fn)).toEqual([]);
  });

  it("logged-out visitors have no access at all to the private tables", async () => {
    const rows = await sql<{ table: string }>(`
      select distinct table_name as "table"
      from information_schema.role_table_grants
      where table_schema = 'public' and grantee = 'anon'
        and table_name in ('profile_private', 'event_locations', 'rsvp_notes', 'reports', 'blocks', 'party_views')`);
    expect(rows.map((r) => r.table)).toEqual([]);
  });

  it("the tables only the system writes have no write policy for anyone", async () => {
    // Notifications are created by triggers, series and reminders by
    // functions and jobs. A write policy here would let users forge them.
    const rows = await sql<{ table: string; cmd: string }>(`
      select tablename as "table", cmd from pg_policies
      where schemaname = 'public'
        and ((tablename in ('party_series', 'party_reminders', 'party_views', 'event_locations', 'rsvp_notes') and cmd <> 'SELECT')
          or (tablename = 'notifications' and cmd in ('INSERT', 'DELETE'))
          or (tablename = 'reports' and cmd <> 'INSERT'))`);
    expect(rows).toEqual([]);
  });
});
