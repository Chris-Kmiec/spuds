import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  notificationsFor,
  rsvp,
  rsvpStatus,
  shown,
  test,
} from "./support/app";

test("guest RSVPs with two friends and a message; the host hears about it", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest", { displayName: "Gina Guest" });
  const party = await createTestParty(host, { capacity: 4 });

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  // Before joining: city only, and a promise of the address.
  await expect(shown(page, "Exact address shared once you're going")).toBeVisible();
  await expect(page.getByText("123 Test St")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Open party chat/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Join this party · 4 spots left" }).click();
  await page.getByRole("button", { name: "+2", exact: true }).click();
  await page.getByPlaceholder(/Say hi to the host/).fill("First timer, I main Kirby");
  await page.getByRole("button", { name: "Confirm RSVP" }).click();

  // Straight to inviting friends.
  await page.waitForURL(/\/share\?rsvp=1/);
  await expect(page.getByRole("heading", { name: "You're in!" })).toBeVisible();

  const { data: row } = await adminClient()
    .from("event_attendees")
    .select("status, guests, message")
    .eq("event_id", party.id)
    .eq("user_id", guest.id)
    .single();
  // The note is kept apart from the public guest list (rsvp_notes).
  expect(row).toEqual({ status: "going", guests: 2, message: null });
  const { data: note } = await adminClient()
    .from("rsvp_notes")
    .select("message")
    .eq("event_id", party.id)
    .eq("user_id", guest.id)
    .single();
  expect(note!.message).toBe("First timer, I main Kirby");

  // Now the address and the party chat are unlocked.
  await page.goto(`/events/${party.id}`);
  await expect(shown(page, "You're going!")).toBeVisible();
  await expect(shown(page, "123 Test St, Chicago, IL")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open party chat/ })).toBeVisible();

  // The host: a notification, and the guest with their +2 and message.
  expect(await notificationsFor(host, party.id)).toEqual([
    {
      type: "new_rsvp",
      body: `Gina Guest is coming to ${party.title}`,
      link: `/events/${party.id}`,
      actor_id: guest.id,
      event_id: party.id,
    },
  ]);
  const hostPage = await as(host);
  await hostPage.goto("/notifications");
  await expect(hostPage.getByText(`Gina Guest is coming to ${party.title}`)).toBeVisible();
  await hostPage.goto(`/profile/hosting/${party.id}`);
  await expect(hostPage.getByText("Gina Guest +2")).toBeVisible();
  await expect(hostPage.getByText("“First timer, I main Kirby”")).toBeVisible();
});

test("a full party offers the waitlist, and a cancellation promotes the next in line", async ({
  as,
}) => {
  const host = await createTestUser("host");
  const first = await createTestUser("first");
  const second = await createTestUser("second");
  const waiting = await createTestUser("waiting");
  const later = await createTestUser("later");
  const party = await createTestParty(host, { capacity: 2 });
  await rsvp(first, party.id);
  await rsvp(second, party.id);

  // Full: the button changes and the RSVP lands on the waitlist.
  const page = await as(waiting);
  await page.goto(`/events/${party.id}`);
  await expect(shown(page, "2 going · Full, waitlist open")).toBeVisible();
  await page.getByRole("button", { name: "Join waitlist" }).click();
  await page.getByRole("button", { name: "Confirm RSVP" }).click();
  await expect(shown(page, "You're #1 on the waitlist")).toBeVisible();
  expect(await rsvpStatus(waiting.id, party.id)).toBe("waitlist");
  // Waitlisted isn't in: no address, no chat.
  await expect(page.getByText("123 Test St")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Open party chat/ })).toHaveCount(0);

  // A second person queues behind them.
  const laterPage = await as(later);
  await laterPage.goto(`/events/${party.id}`);
  await laterPage.getByRole("button", { name: "Join waitlist" }).click();
  await laterPage.getByRole("button", { name: "Confirm RSVP" }).click();
  await expect(shown(laterPage, "You're #2 on the waitlist")).toBeVisible();

  // Someone who was going backs out.
  const firstPage = await as(first);
  await firstPage.goto(`/events/${party.id}`);
  await firstPage.getByRole("button", { name: "Can't make it?" }).click();
  await firstPage.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(firstPage.getByRole("button", { name: /Join waitlist|Join this party/ })).toBeVisible();

  // First in line is promoted and told; the second moves up.
  await expect.poll(() => rsvpStatus(waiting.id, party.id)).toBe("going");
  expect(await rsvpStatus(later.id, party.id)).toBe("waitlist");
  expect(await rsvpStatus(first.id, party.id)).toBe("cancelled");
  const inbox = await notificationsFor(waiting, party.id);
  expect(inbox.map((n) => n.type)).toEqual(["waitlist_promoted"]);
  expect(inbox[0].body).toContain(party.title);

  await page.reload();
  await expect(shown(page, "You're going!")).toBeVisible();
  await expect(shown(page, "123 Test St, Chicago, IL")).toBeVisible();
  await laterPage.reload();
  await expect(shown(laterPage, "You're #1 on the waitlist")).toBeVisible();
});

test("raising capacity lets the waitlist in, oldest first", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host, { capacity: 1 });
  const going = await createTestUser("going");
  const w1 = await createTestUser("w1");
  const w2 = await createTestUser("w2");
  await rsvp(going, party.id);
  await rsvp(w1, party.id, { status: "waitlist" });
  await rsvp(w2, party.id, { status: "waitlist" });

  const page = await as(host);
  await page.goto(`/events/${party.id}/edit`);
  await page.getByLabel("Capacity").fill("2");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(new RegExp(`/events/${party.id}$`));

  await expect.poll(() => rsvpStatus(w1.id, party.id)).toBe("going");
  expect(await rsvpStatus(w2.id, party.id)).toBe("waitlist");
  expect((await notificationsFor(w1, party.id)).map((n) => n.type)).toEqual(["waitlist_promoted"]);
  expect(await notificationsFor(w2, party.id)).toEqual([]);
});

test("leaving the waitlist", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host, { capacity: 1 });
  await rsvp(await createTestUser("going"), party.id);
  const waiting = await createTestUser("waiting");
  await rsvp(waiting, party.id, { status: "waitlist" });

  const page = await as(waiting);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: "Leave the waitlist" }).click();
  await page.getByRole("button", { name: "Yes, leave" }).click();
  await expect(page.getByRole("button", { name: "Join waitlist" })).toBeVisible();
  expect(await rsvpStatus(waiting.id, party.id)).toBe("cancelled");
});

test("the host can't RSVP to their own party", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host);
  const page = await as(host);
  await page.goto(`/events/${party.id}`);
  await expect(page.getByRole("button", { name: "Manage" }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Join this party/ })).toHaveCount(0);
});

test("followers hear when someone they follow is going", async ({ as }) => {
  const host = await createTestUser("host");
  const friend = await createTestUser("friend", { displayName: "Frankie Friend" });
  const follower = await createTestUser("follower");
  const stranger = await createTestUser("stranger");
  const party = await createTestParty(host);
  await follower.client.from("follows").insert({ follower_id: follower.id, following_id: friend.id });

  const page = await as(friend);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: /Join this party/ }).click();
  await page.getByRole("button", { name: "Confirm RSVP" }).click();
  await page.waitForURL(/\/share\?rsvp=1/);

  const inbox = await notificationsFor(follower, party.id);
  expect(inbox).toHaveLength(1);
  expect(inbox[0]).toMatchObject({
    type: "friend_going",
    body: `Frankie Friend is going to ${party.title}`,
    actor_id: friend.id,
  });
  expect(await notificationsFor(stranger, party.id)).toEqual([]);

  // The follower's party page calls it out.
  const followerPage = await as(follower);
  await followerPage.goto("/notifications");
  await followerPage.getByText(`Frankie Friend is going to ${party.title}`).click();
  await followerPage.waitForURL(new RegExp(`/events/${party.id}`));
  await expect(followerPage.getByText("Frankie Friend you follow is going")).toBeVisible();
});

test("joining fetches the share page once", async ({ as }) => {
  // A server action followed by router.push used to make Next fetch the
  // destination twice (the push, then a refresh): see src/lib/after-action.ts.
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: /Join this party/ }).click();

  const fetches: string[] = [];
  page.on("request", (request) => {
    const headers = request.headers();
    if (request.method() === "GET" && headers["rsc"] === "1" && !headers["next-router-prefetch"])
      fetches.push(new URL(request.url()).pathname);
  });
  await page.getByRole("button", { name: "Confirm RSVP" }).click();
  await page.waitForURL(/\/share\?rsvp=1/);
  await expect(page.getByRole("heading", { name: "You're in!" })).toBeVisible();
  // Give a stray refresh time to show up before counting.
  await page.waitForTimeout(1500);
  expect(fetches).toEqual([`/events/${party.id}/share`]);
});
