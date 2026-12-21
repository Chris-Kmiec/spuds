/**
 * Holes found while writing the end-to-end tests (2026-12-20), where the
 * app checks a rule in its own code but the database doesn't, so anyone
 * calling the API directly can skip it.
 *
 * Each test states the rule we WANT and is marked `it.fails`: it passes
 * today because the hole is still open. When a migration closes the hole
 * the test starts failing, which is the cue to change `it.fails` to `it`.
 * Fixing these is the database security work (Part 3 of docs/fable-brief.md).
 */
import { describe, expect, it } from "vitest";
import { adminClient, createTestParty, createTestUser, rsvp } from "../support/supabase";

describe("known gaps: rules the database should enforce but doesn't yet", () => {
  it.fails("someone who never went to a party can't review its host", async () => {
    const host = await createTestUser("host");
    const stranger = await createTestUser("stranger");
    const party = await createTestParty(host);
    const { error } = await stranger.client.from("reviews").insert({
      reviewer_id: stranger.id,
      reviewed_user_id: host.id,
      event_id: party.id, // hasn't even happened yet
      rating: 1,
      comment: "Never went.",
    });
    expect(error).not.toBeNull();
  });

  it.fails("nobody can RSVP to a cancelled party", async () => {
    const host = await createTestUser("host");
    const guest = await createTestUser("guest");
    const party = await createTestParty(host);
    await host.client.from("events").update({ status: "cancelled" }).eq("id", party.id);
    const { error } = await rsvp(guest, party.id);
    expect(error).not.toBeNull();
  });

  it.fails("a full open party can't be joined by writing 'going' directly", async () => {
    const host = await createTestUser("host");
    const first = await createTestUser("first");
    const late = await createTestUser("late");
    const party = await createTestParty(host, { capacity: 1 });
    await rsvp(first, party.id);
    // The app would put this person on the waitlist; the API takes "going".
    await rsvp(late, party.id, { status: "going" });
    const { count } = await adminClient()
      .from("event_attendees")
      .select("*", { count: "exact", head: true })
      .eq("event_id", party.id)
      .eq("status", "going");
    expect(count).toBeLessThanOrEqual(1);
  });
});
