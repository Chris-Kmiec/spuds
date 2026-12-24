import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  hoursFromNow,
  notificationsFor,
  rsvp,
  shown,
  test,
} from "./support/app";

async function attendeeRow(partyId: string, userId: string) {
  const { data } = await adminClient()
    .from("event_attendees")
    .select("id, checked_in_at")
    .eq("event_id", partyId)
    .eq("user_id", userId)
    .single();
  return data!;
}

test("the host can fix the guest list: check someone in, and undo it", async ({ as }) => {
  const host = await createTestUser("host");
  const gail = await createTestUser("gail", { displayName: "Gail Guest" });
  const omar = await createTestUser("omar", { displayName: "Omar Other" });
  // Started half an hour ago.
  const party = await createTestParty(host, {
    start_time: hoursFromNow(-0.5),
    end_time: hoursFromNow(2.5),
  });
  await rsvp(gail, party.id, { guests: 1 });
  await rsvp(omar, party.id);

  const page = await as(host);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("link", { name: "Who's here" }).click();
  await page.waitForURL(new RegExp(`/profile/hosting/${party.id}`));
  await expect(page.getByRole("heading", { name: "Who's here" })).toBeVisible();
  await expect(page.getByText(/Guests check themselves in when they arrive/)).toBeVisible();
  await expect(page.getByText("0 of 2 here")).toBeVisible();

  // Gail brought a +1; her row is the one with her name on it.
  const gailRow = page.locator("div.text-sm").filter({ hasText: "Gail Guest" });
  await expect(gailRow).toContainText("+1");
  await gailRow.getByRole("button", { name: "Check in" }).click();
  await expect(page.getByText("1 of 2 here")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo check-in for Gail Guest" })).toBeVisible();
  await expect.poll(async () => (await attendeeRow(party.id, gail.id)).checked_in_at).not.toBeNull();
  expect((await attendeeRow(party.id, omar.id)).checked_in_at).toBeNull();

  // It sticks across a reload. Gail's profile only counts it once the
  // party is over, so it never says where she is right now (migration 00048).
  await page.reload();
  await expect(page.getByText("1 of 2 here")).toBeVisible();
  await page.goto(`/profile/${gail.username}`);
  await expect(page.getByText("Showed up to 1 party")).toHaveCount(0);

  // Undo.
  await page.goto(`/profile/hosting/${party.id}`);
  await page.getByRole("button", { name: "Undo check-in for Gail Guest" }).click();
  await expect(page.getByText("0 of 2 here")).toBeVisible();
  await expect.poll(async () => (await attendeeRow(party.id, gail.id)).checked_in_at).toBeNull();
});

test("only the host can check people in, and only around the party", async () => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const live = await createTestParty(host, { start_time: hoursFromNow(-0.5), end_time: hoursFromNow(2) });
  const future = await createTestParty(host); // two days out
  await rsvp(guest, live.id);
  await rsvp(guest, future.id);
  const liveRow = await attendeeRow(live.id, guest.id);
  const futureRow = await attendeeRow(future.id, guest.id);

  // A guest can't mark themselves present, by the function or by writing the column.
  const self = await guest.client.rpc("set_attendance", { p_attendee_id: liveRow.id, p_present: true });
  expect(self.error?.message).toContain("Only the host can check guests in.");
  await guest.client
    .from("event_attendees")
    .update({ checked_in_at: new Date().toISOString() })
    .eq("id", liveRow.id);
  expect((await attendeeRow(live.id, guest.id)).checked_in_at).toBeNull();

  // The host can't check in days ahead.
  const early = await host.client.rpc("set_attendance", { p_attendee_id: futureRow.id, p_present: true });
  expect(early.error?.message).toContain("Check-in opens an hour before");

  // Within the window it works.
  const ok = await host.client.rpc("set_attendance", { p_attendee_id: liveRow.id, p_present: true });
  expect(ok.error).toBeNull();
  expect((await attendeeRow(live.id, guest.id)).checked_in_at).not.toBeNull();
});

test("a guest reviews the host after the party; it shows on the host's next party", async ({
  as,
}) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Gus Guest" });
  const stranger = await createTestUser("stranger");
  // The guest RSVPs while it's still ahead (the database refuses RSVPs to
  // a finished party), then the party ends two hours ago.
  const past = await createTestParty(host);
  await rsvp(guest, past.id);
  await adminClient()
    .from("events")
    .update({ start_time: hoursFromNow(-5), end_time: hoursFromNow(-2) })
    .eq("id", past.id);
  const next = await createTestParty(host);

  const page = await as(guest);
  await page.goto(`/events/${past.id}`);
  await expect(shown(page, "Past party")).toBeVisible();
  await expect(page.getByRole("heading", { name: "How was Hana Host's party?" })).toBeVisible();
  // No joining a party that's over.
  await expect(page.getByRole("button", { name: /Join this party/ })).toHaveCount(0);

  const form = page.locator("#review");
  await expect(form.getByRole("button", { name: "Submit review" })).toBeDisabled();
  await form.locator("button:has(svg.lucide-star)").nth(4).click();
  await form.getByRole("button", { name: "Friendly", exact: true }).click();
  await form.getByRole("button", { name: "Great setup" }).click();
  await form.getByPlaceholder("What should other players know?").fill("Welcoming from the first minute.");
  await form.getByRole("button", { name: "Submit review" }).click();
  await expect(page.getByText(/Thanks — your review helps/)).toBeVisible();
  // The thank-you stays put (it used to flash and vanish with the refresh).
  await page.waitForTimeout(1500);
  await expect(page.getByText(/Thanks — your review helps/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /How was/ })).toHaveCount(0);

  const { data: reviews } = await adminClient()
    .from("reviews")
    .select("reviewer_id, reviewed_user_id, rating, comment, tags")
    .eq("event_id", past.id);
  expect(reviews).toEqual([
    {
      reviewer_id: guest.id,
      reviewed_user_id: host.id,
      rating: 5,
      comment: "Welcoming from the first minute.",
      tags: ["Friendly", "Great setup"],
    },
  ]);
  const inbox = await notificationsFor(host, past.id);
  expect(inbox.map((n) => n.type)).toContain("new_review");

  // One review per party: the form is gone, and the database refuses a second.
  await page.reload();
  await expect(page.getByRole("heading", { name: /How was/ })).toHaveCount(0);
  const again = await guest.client.from("reviews").insert({
    reviewer_id: guest.id,
    reviewed_user_id: host.id,
    event_id: past.id,
    rating: 1,
  });
  expect(again.error).not.toBeNull();

  // Someone who wasn't there can't review, and hosts can't review themselves.
  for (const who of [stranger, host]) {
    const { error } = await who.client.from("reviews").insert({
      reviewer_id: who.id,
      reviewed_user_id: host.id,
      event_id: past.id,
      rating: 5,
    });
    expect(error, `${who.username} must not be able to review`).not.toBeNull();
  }

  // The host's upcoming party now carries the rating and the words.
  const strangerPage = await as(stranger);
  await strangerPage.goto(`/events/${next.id}`);
  // One review, however many parties the host has run (this used to be
  // multiplied by the number of parties: migration 00030).
  await expect(
    strangerPage.locator("p", { hasText: /5\.0 · 1 review\s*· 2 parties hosted/ }),
  ).toBeVisible();
  await expect(strangerPage.getByText("Welcoming from the first minute.")).toBeVisible();
});

test("after the party starts, guests can follow the people they played with", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest");
  const other = await createTestUser("other", { displayName: "Olive Other" });
  const outsider = await createTestUser("outsider");
  const party = await createTestParty(host, {
    start_time: hoursFromNow(-1),
    end_time: hoursFromNow(2),
  });
  await rsvp(guest, party.id);
  await rsvp(other, party.id);

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("link", { name: /Who did you play with\?/ }).click();
  await page.waitForURL(/\/crew$/);
  await expect(page.getByText("Everyone who was confirmed for this party.")).toBeVisible();
  // (Each person is two links: their picture and their name.)
  await expect(page.getByRole("link", { name: "Hana Host", exact: true }).last()).toBeVisible();
  await expect(page.getByRole("link", { name: "Olive Other", exact: true }).last()).toBeVisible();
  await page.getByRole("button", { name: "Follow everyone (2)" }).click();
  await expect(page.getByRole("button", { name: /Follow everyone/ })).toHaveCount(0);

  await expect
    .poll(async () => {
      const { data } = await adminClient()
        .from("follows")
        .select("following_id")
        .eq("follower_id", guest.id);
      return (data ?? []).map((f) => f.following_id).sort();
    })
    .toEqual([host.id, other.id].sort());

  // Not for people who weren't there.
  const outsiderPage = await as(outsider);
  await outsiderPage.goto(`/events/${party.id}/crew`);
  await expect(outsiderPage.getByText("This is for people who were at the party.")).toBeVisible();
  await expect(outsiderPage.getByText("Olive Other")).toHaveCount(0);
});

test("the crew page stays shut until the party starts", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);
  await rsvp(guest, party.id);
  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await expect(page.getByRole("link", { name: /Who did you play with\?/ })).toHaveCount(0);
  await page.goto(`/events/${party.id}/crew`);
  await expect(page.getByText("This opens once the party starts.")).toBeVisible();
});
