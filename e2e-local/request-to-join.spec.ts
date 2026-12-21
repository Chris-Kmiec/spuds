import {
  anonClient,
  createTestParty,
  createTestUser,
  expect,
  notificationsFor,
  rsvp,
  rsvpStatus,
  shown,
  test,
} from "./support/app";

test("request, host approves: the guest is in, with the address and the chat", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Gus Guest" });
  const party = await createTestParty(host, { join_mode: "approval", capacity: 4 });

  // Guest asks.
  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await expect(shown(page, "Request to join · the host approves each guest")).toBeVisible();
  await expect(shown(page, "Exact address shared once the host approves you")).toBeVisible();
  await page.getByRole("button", { name: "Request to join" }).click();
  await page.getByPlaceholder(/Tell the host a bit about you/).fill("Played Catan for years");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(shown(page, "Request sent")).toBeVisible();
  expect(await rsvpStatus(guest.id, party.id)).toBe("requested");

  // Asking isn't being in: no address, no chat, not counted as going.
  await expect(page.getByText("123 Test St")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Open party chat/ })).toHaveCount(0);
  await expect(shown(page, /^0 going/)).toBeVisible();
  const { data: where } = await guest.client
    .from("event_locations")
    .select("address")
    .eq("event_id", party.id);
  expect(where).toEqual([]);
  // Nobody else can see that they asked.
  const { data: publicList } = await anonClient()
    .from("event_attendees")
    .select("status")
    .eq("event_id", party.id);
  expect(publicList).toEqual([]);

  // Host is told and approves from the dashboard.
  expect(await notificationsFor(host, party.id)).toMatchObject([
    {
      type: "join_request",
      body: `Gus Guest asked to join ${party.title}`,
      link: `/profile/hosting/${party.id}`,
      actor_id: guest.id,
    },
  ]);
  const hostPage = await as(host);
  await hostPage.goto("/notifications");
  await hostPage.getByText(`Gus Guest asked to join ${party.title}`).click();
  await hostPage.waitForURL(new RegExp(`/profile/hosting/${party.id}`));
  await expect(hostPage.getByRole("heading", { name: "Requests to join (1)" })).toBeVisible();
  await expect(hostPage.getByText("“Played Catan for years”")).toBeVisible();
  await expect(hostPage.getByText("New to Spuds parties")).toBeVisible();
  await hostPage.getByRole("button", { name: "Approve" }).click();
  await expect(hostPage.getByRole("heading", { name: "Guests (1)" })).toBeVisible();
  await expect(hostPage.getByRole("heading", { name: /Requests to join/ })).toHaveCount(0);

  // Guest is told, and everything unlocks.
  expect(await rsvpStatus(guest.id, party.id)).toBe("going");
  expect(await notificationsFor(guest, party.id)).toMatchObject([
    { type: "request_approved", body: `You're in for ${party.title}!`, actor_id: host.id },
  ]);
  // The host approving isn't a "new RSVP" for the host.
  expect((await notificationsFor(host, party.id)).map((n) => n.type)).toEqual(["join_request"]);
  await page.reload();
  await expect(shown(page, "You're going!")).toBeVisible();
  await expect(shown(page, "123 Test St, Chicago, IL")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open party chat/ })).toBeVisible();
});

test("approving when the party is full puts the guest on the waitlist", async ({ as }) => {
  const host = await createTestUser("host");
  const first = await createTestUser("first");
  const second = await createTestUser("second", { displayName: "Sam Second" });
  const party = await createTestParty(host, { join_mode: "approval", capacity: 1 });
  await rsvp(first, party.id);
  await rsvp(second, party.id);
  expect(await rsvpStatus(first.id, party.id)).toBe("requested");

  const hostPage = await as(host);
  await hostPage.goto(`/profile/hosting/${party.id}`);
  await expect(hostPage.getByRole("heading", { name: "Requests to join (2)" })).toBeVisible();
  // Oldest request first.
  await hostPage.getByRole("button", { name: "Approve" }).first().click();
  await expect(hostPage.getByRole("heading", { name: "Requests to join (1)" })).toBeVisible();
  await hostPage.getByRole("button", { name: "Approve" }).click();
  await expect(hostPage.getByRole("heading", { name: /Requests to join/ })).toHaveCount(0);
  await expect(hostPage.getByText("1 on the waitlist")).toBeVisible();

  expect(await rsvpStatus(first.id, party.id)).toBe("going");
  expect(await rsvpStatus(second.id, party.id)).toBe("waitlist");
  expect(await notificationsFor(second, party.id)).toMatchObject([
    {
      type: "request_approved",
      body: `You're approved for ${party.title} and on the waitlist`,
    },
  ]);

  const page = await as(second);
  await page.goto(`/events/${party.id}`);
  await expect(shown(page, "You're #1 on the waitlist")).toBeVisible();
  await expect(page.getByText("123 Test St")).toHaveCount(0);
});

test("host declines: the guest is let down gently and can't ask again", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { join_mode: "approval" });
  await rsvp(guest, party.id, { message: "Please?" });

  const hostPage = await as(host);
  await hostPage.goto(`/profile/hosting/${party.id}`);
  await hostPage.getByRole("button", { name: "Decline" }).click();
  await expect(hostPage.getByRole("heading", { name: /Requests to join/ })).toHaveCount(0);
  expect(await rsvpStatus(guest.id, party.id)).toBe("declined");
  // A decline is quiet: no notification.
  expect(await notificationsFor(guest, party.id)).toEqual([]);

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await expect(shown(page, "The host couldn't fit you in this time")).toBeVisible();
  await expect(page.getByRole("button", { name: "Request to join" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Withdraw request" })).toHaveCount(0);
  await expect(page.getByText("123 Test St")).toHaveCount(0);

  // Going around the app doesn't work either.
  for (const status of ["requested", "going", "waitlist", "cancelled"]) {
    const { error } = await guest.client
      .from("event_attendees")
      .update({ status })
      .eq("event_id", party.id)
      .eq("user_id", guest.id);
    expect(error?.message, `declined -> ${status}`).toContain("The host declined this request.");
  }
  expect(await rsvpStatus(guest.id, party.id)).toBe("declined");
});

test("guest withdraws a request, and can ask again later", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { join_mode: "approval" });
  await rsvp(guest, party.id);

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await expect(shown(page, "Request sent")).toBeVisible();
  await page.getByRole("button", { name: "Withdraw request" }).click();
  await page.getByRole("button", { name: "Yes, withdraw" }).click();
  await expect(page.getByRole("button", { name: "Request to join" })).toBeVisible();
  expect(await rsvpStatus(guest.id, party.id)).toBe("cancelled");

  const hostPage = await as(host);
  await hostPage.goto(`/profile/hosting/${party.id}`);
  await expect(hostPage.getByRole("heading", { name: /Requests to join/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Request to join" }).click();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(shown(page, "Request sent")).toBeVisible();
  expect(await rsvpStatus(guest.id, party.id)).toBe("requested");
});

test("nobody can approve themselves, and only the host can respond", async () => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const other = await createTestUser("other");
  const party = await createTestParty(host, { join_mode: "approval" });
  const { data: row } = await rsvp(guest, party.id);

  // Asking for "going" directly still only makes a request.
  expect(row!.status).toBe("requested");
  await guest.client
    .from("event_attendees")
    .update({ status: "going" })
    .eq("event_id", party.id)
    .eq("user_id", guest.id);
  expect(await rsvpStatus(guest.id, party.id)).toBe("requested");

  for (const who of [guest, other]) {
    const { error } = await who.client.rpc("respond_to_request", {
      p_attendee_id: row!.id,
      p_approve: true,
    });
    expect(error, `${who.username} must not be able to approve`).not.toBeNull();
  }
  expect(await rsvpStatus(guest.id, party.id)).toBe("requested");
});

test("the page keeps up with every change, without a reload", async ({ as }) => {
  // Guards the fix in src/components/whole-updates.tsx. Before it, about
  // half of in-place updates on this page never appeared; six in a row
  // would get through by luck less than one time in fifty.
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { join_mode: "approval" });

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  for (let round = 0; round < 3; round++) {
    await page.getByRole("button", { name: "Request to join" }).click();
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(shown(page, "Request sent")).toBeVisible();
    await page.getByRole("button", { name: "Withdraw request" }).click();
    await page.getByRole("button", { name: "Yes, withdraw" }).click();
    await expect(page.getByRole("button", { name: "Request to join" })).toBeVisible();
  }
});
