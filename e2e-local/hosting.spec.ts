import {
  adminClient,
  createTestParty,
  createTestUser,
  dateIn,
  expect,
  hoursFromNow,
  rsvp,
  shown,
  test,
} from "./support/app";

const TYPES = [
  { chip: "Video games", value: "gaming_party", pick: "Mario Kart 8 Deluxe", platform: "Switch" },
  { chip: "Tabletop games", value: "board_game", pick: "Catan", platform: null },
  { chip: "TV and movies", value: "watch_party", pick: "Anime night", platform: null },
  { chip: "Sports", value: "sports_party", pick: "NFL Sunday", platform: null },
] as const;

for (const type of TYPES) {
  test(`host publishes a ${type.chip} party through the wizard`, async ({ as }) => {
    const host = await createTestUser("host");
    const page = await as(host);
    const title = `${type.chip} night ${host.username.slice(-8)}`;

    await page.goto("/create");
    await expect(page.getByRole("heading", { name: "Host a party" })).toBeVisible();

    // Step 1: can't continue without a title.
    // (The button is marked aria-disabled but still explains what's missing.)
    await page.getByRole("button", { name: "Continue" }).click({ force: true });
    await expect(page.getByText(/Add a party title/)).toBeVisible();
    await page.getByLabel("Party title").fill(title);
    await page.getByLabel(/Description/).fill("Bring snacks.");
    await page.getByRole("button", { name: type.chip, exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 2: what we're playing or watching.
    await page.getByRole("button", { name: type.pick, exact: true }).click();
    if (type.platform) {
      await page.getByRole("button", { name: type.platform, exact: true }).click();
    } else {
      await expect(page.getByText("Platforms")).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 3: when and where.
    await page.getByLabel("Date").fill(dateIn(3));
    await page.getByLabel("Start").fill("19:30");
    await page.getByLabel("Venue name").fill("Test Lounge");
    await page.getByLabel(/Street address and city/).fill("77 Example Ave, Ferndale, MI");
    await page.getByLabel("Capacity").fill("6");
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 4: details are optional.
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 5: preview, then publish.
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: "Publish party" }).click();
    await page.waitForURL(/\/events\/[0-9a-f-]+\/share\?new=1/);
    await expect(page.getByRole("heading", { name: "Your party is live" })).toBeVisible();

    const id = /\/events\/([0-9a-f-]+)\//.exec(page.url())![1];
    const admin = adminClient();
    const { data: row } = await admin
      .from("events")
      .select("title, event_type, games, platforms, capacity, join_mode, status, timezone, area, address, host_id")
      .eq("id", id)
      .single();
    expect(row).toEqual({
      title,
      event_type: type.value,
      games: [type.pick],
      platforms: type.platform ? [type.platform] : [],
      capacity: 6,
      join_mode: "open",
      status: "published",
      timezone: "America/Detroit",
      area: "Ferndale, MI",
      address: null, // moved to event_locations
      host_id: host.id,
    });
    const { data: where } = await admin
      .from("event_locations")
      .select("address")
      .eq("event_id", id)
      .single();
    expect(where!.address).toBe("77 Example Ave, Ferndale, MI");
    const { data: chat } = await admin.from("conversations").select("id").eq("event_id", id);
    expect(chat).toHaveLength(1);

    // The party page says what kind of party it is, at the time the host typed.
    await page.goto(`/events/${id}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(shown(page, type.chip)).toBeVisible();
    await expect(shown(page, /7:30 PM/)).toBeVisible();
    await expect(shown(page, "77 Example Ave, Ferndale, MI")).toBeVisible();
  });
}

test("host edits a party: guests see the new details", async ({ as, visitor }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { capacity: 4 });
  await rsvp(guest, party.id);
  await rsvp(await createTestUser("guest2"), party.id);

  const page = await as(host);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("link", { name: "Edit" }).click();
  await page.waitForURL(/\/edit$/);
  await page.getByLabel("Title").fill(`${party.title} (moved)`);
  await page.getByLabel("Address").fill("500 New Rd, Royal Oak, MI");
  // Shrinking below the two people already going isn't allowed to drop them.
  await page.getByLabel("Capacity").fill("1");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(new RegExp(`/events/${party.id}$`));
  await expect(page.getByRole("heading", { name: `${party.title} (moved)` })).toBeVisible();

  const admin = adminClient();
  const { data: row } = await admin
    .from("events")
    .select("title, capacity, area")
    .eq("id", party.id)
    .single();
  expect(row).toEqual({ title: `${party.title} (moved)`, capacity: 2, area: "Royal Oak, MI" });

  // A going guest sees the new street address; a logged-out visitor only the city.
  const guestPage = await as(guest);
  await guestPage.goto(`/events/${party.id}`);
  await expect(shown(guestPage, "500 New Rd, Royal Oak, MI")).toBeVisible();
  const out = await visitor();
  await out.goto(`/events/${party.id}`);
  await expect(shown(out, "Royal Oak, MI")).toBeVisible();
  await expect(out.getByText("500 New Rd")).toHaveCount(0);
});

test("only the host can open the edit page", async ({ as }) => {
  const host = await createTestUser("host");
  const stranger = await createTestUser("stranger");
  const party = await createTestParty(host);
  const page = await as(stranger);
  await page.goto(`/events/${party.id}/edit`);
  // They are sent back to the party page, and never see the form. (The bounce
  // lands just after the loading screen, so wait for it.)
  await expect(page).toHaveURL(new RegExp(`/events/${party.id}$`));
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: party.title })).toBeVisible();
});

test("host cancels a party: it leaves the host's live list and nobody can join", async ({
  as,
}) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);

  const page = await as(host);
  await page.goto(`/profile/hosting/${party.id}`);
  await expect(page.getByRole("heading", { name: party.title })).toBeVisible();
  await page.getByRole("button", { name: "Cancel party" }).click();
  // Changing your mind is one tap.
  await page.getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("button", { name: "Cancel party" }).click();
  await page.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();

  const { data: row } = await adminClient()
    .from("events")
    .select("status")
    .eq("id", party.id)
    .single();
  expect(row!.status).toBe("cancelled");

  // Guests and strangers can no longer open it.
  const guestPage = await as(guest);
  await guestPage.goto(`/events/${party.id}`);
  await expect(guestPage.getByRole("heading", { name: "This party isn't available" })).toBeVisible();
  await expect(guestPage.getByText(/The host may have cancelled it/)).toBeVisible();
  await expect(guestPage.getByRole("button", { name: /Join this party/ })).toHaveCount(0);
  await guestPage.getByRole("button", { name: "Find another party" }).click();
  await guestPage.waitForURL(/\/discover/);
});

test("guests with a place are told when the host cancels", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const going = await createTestUser("going");
  const waiting = await createTestUser("waiting");
  const bystander = await createTestUser("bystander");
  const party = await createTestParty(host, { capacity: 1 });
  await rsvp(going, party.id);
  await rsvp(waiting, party.id);

  const page = await as(host);
  await page.goto(`/profile/hosting/${party.id}`);
  await page.getByRole("button", { name: "Cancel party" }).click();
  await page.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();

  for (const guest of [going, waiting]) {
    const { data } = await guest.client
      .from("notifications")
      .select("type, body, link")
      .eq("type", "party_cancelled");
    expect(data, guest.username).toHaveLength(1);
    expect(data![0].body).toContain(`Hana Host cancelled ${party.title}`);
    expect(data![0].link).toBe("/discover");
  }
  const { data: none } = await bystander.client.from("notifications").select("type");
  expect(none).toEqual([]);

  // The guest sees it in their inbox.
  const guestPage = await as(going);
  await guestPage.goto("/notifications");
  await expect(guestPage.getByText(`Hana Host cancelled ${party.title}`, { exact: false })).toBeVisible();
});

test("an address that leads nowhere gets a proper page", async ({ as, visitor }) => {
  // Signed in: a friendly page with a way forward.
  const page = await as(await createTestUser("lost"));
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByRole("heading", { name: "We couldn't find that page" })).toBeVisible();
  await page.getByRole("button", { name: "Find parties near you" }).click();
  await page.waitForURL(/\/discover/);

  // A party link that leads nowhere, opened logged out (party pages are public).
  const out = await visitor();
  await out.goto("/events/00000000-0000-4000-8000-000000000000");
  await expect(out.getByRole("heading", { name: "This party isn't available" })).toBeVisible();
});

test("a host with spots left the day before gets a nudge that opens the share screen", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host, {
    title: `Nudge night ${host.username.slice(-8)}`,
    start_time: hoursFromNow(20),
    end_time: hoursFromNow(23),
  });
  // The hourly job, run now.
  const { error } = await adminClient().rpc("send_share_again_nudges");
  expect(error).toBeNull();

  const page = await as(host);
  await page.goto("/notifications");
  const nudge = page.getByRole("link", { name: new RegExp(`${party.title} starts .* with 4 spots open\\. Share it once more\\?`) });
  await expect(nudge).toBeVisible();
  await nudge.click();
  await expect(page).toHaveURL(new RegExp(`/events/${party.id}/share`));
  await expect(page.getByRole("heading", { name: "Share your party" })).toBeVisible();
});

test("a long hosting history: recent past parties show, the rest are one tap away, and an open check-in is never hidden", async ({
  as,
}) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const DAY = 24 * 60 * 60 * 1000;
  const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000).toISOString();
  const tag = host.username.slice(-8);

  // One upcoming party, 22 finished weeks ago, and one that started long ago
  // but only ended two days ago, so the host can still check people in.
  const upcoming = await createTestParty(host, { title: `Next up ${tag}` });
  const old = [];
  for (let i = 0; i < 22; i++) {
    const start = new Date(Date.now() - (10 + i) * DAY);
    old.push(
      await createTestParty(host, {
        title: `Old party ${i + 1} ${tag}`,
        start_time: start.toISOString(),
        end_time: new Date(start.getTime() + 3 * 60 * 60 * 1000).toISOString(),
      }),
    );
  }
  // RSVPs close a few hours after a party starts, so the guest joins first
  // and the party is moved into the past afterwards.
  const marathon = await createTestParty(host, { title: `Marathon ${tag}` });
  await rsvp(guest, marathon.id);
  const { error: moved } = await adminClient()
    .from("events")
    .update({ start_time: hoursAgo(40 * 24), end_time: hoursAgo(2 * 24) })
    .eq("id", marathon.id);
  expect(moved).toBeNull();

  const page = await as(host);
  await page.goto("/profile/hosting");
  await expect(page.getByRole("heading", { name: "Upcoming" })).toBeVisible();
  await expect(page.getByText(upcoming.title)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Past" })).toBeVisible();
  // The 20 most recent old parties are listed; the two oldest wait behind the link.
  await expect(page.getByText(old[0].title)).toBeVisible();
  await expect(page.getByText(old[19].title)).toBeVisible();
  await expect(page.getByText(old[20].title)).toHaveCount(0);
  await expect(page.getByText(old[21].title)).toHaveCount(0);
  // The marathon is older than all of them but still open for check-in.
  const marathonRow = page.locator("a", { hasText: marathon.title });
  await expect(marathonRow).toBeVisible();
  await expect(marathonRow).toContainText("Who's here");
  // The numbers still count every party, the marathon's guest included.
  await expect(page.getByText("0 of 1 came back")).toBeVisible();

  await page.getByRole("link", { name: "Show all 23 past parties" }).click();
  await expect(page).toHaveURL(/\/profile\/hosting\?past=all/);
  await expect(page.getByText(old[20].title)).toBeVisible();
  await expect(page.getByText(old[21].title)).toBeVisible();
  await expect(page.getByRole("link", { name: /Show all/ })).toHaveCount(0);
});
