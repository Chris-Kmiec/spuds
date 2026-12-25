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

const DAY = 24 * 60 * 60 * 1000;

/**
 * Runs the hourly "create the next party" job. Tests run side by side, so
 * two runs can overlap; since migration 00049 the second one waits for the
 * first instead of failing, so one call is enough.
 */
async function runRepeatJob() {
  const { error } = await adminClient().rpc("create_next_parties");
  if (error) throw new Error(error.message);
}

async function seriesParties(hostId: string) {
  const { data } = await adminClient()
    .from("events")
    .select("id, title, start_time, end_time, status, join_mode, capacity, series_id, timezone")
    .eq("host_id", hostId)
    .not("series_id", "is", null)
    .order("start_time", { ascending: true });
  return data ?? [];
}

test("host makes a party repeat from the dashboard, then stops it", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host);

  const page = await as(host);
  await page.goto(`/profile/hosting/${party.id}`);
  await expect(page.getByText("Doesn't repeat")).toBeVisible();
  await page.getByRole("button", { name: "Every week" }).click();
  await expect(page.getByText(/^Every \w+day$/)).toBeVisible();
  await expect(page.getByText(/The next one opens for RSVPs when this one ends/)).toBeVisible();

  const admin = adminClient();
  const series = async () =>
    (await admin.from("party_series").select("frequency, active").eq("host_id", host.id)).data;
  await expect.poll(series).toEqual([{ frequency: "weekly", active: true }]);

  // Guests see it on the party page.
  await page.goto(`/events/${party.id}`);
  await expect(shown(page, /^Every \w+day$/)).toBeVisible();

  await page.goto(`/profile/hosting/${party.id}`);
  await page.getByRole("button", { name: "Every month" }).click();
  await expect.poll(series).toEqual([{ frequency: "monthly", active: true }]);
  await page.getByRole("button", { name: "Just once" }).click();
  await expect(page.getByText("Doesn't repeat")).toBeVisible();
  await expect.poll(series).toEqual([{ frequency: "monthly", active: false }]);
});

test("a quick second tap on a repeat option wins, instead of being lost", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host);
  const page = await as(host);
  await page.goto(`/profile/hosting/${party.id}`);
  await expect(page.getByText("Doesn't repeat")).toBeVisible();

  // Two taps before the first save can return.
  await page.getByRole("button", { name: "Every week" }).click();
  await page.getByRole("button", { name: "Every month" }).click();
  await expect(page.getByRole("button", { name: "Every month" })).toHaveAttribute("aria-pressed", "true");

  const admin = adminClient();
  const series = async () =>
    (await admin.from("party_series").select("frequency, active").eq("host_id", host.id)).data;
  await expect.poll(series).toEqual([{ frequency: "monthly", active: true }]);
  // And it stays that way: nothing comes back and flips it to weekly.
  await page.waitForTimeout(1500);
  expect(await series()).toEqual([{ frequency: "monthly", active: true }]);
  await expect(page.getByRole("button", { name: "Every month" })).toHaveAttribute("aria-pressed", "true");
});

for (const joinMode of ["open", "approval"] as const) {
  test(`when a weekly ${joinMode} party ends, the next one is created and past guests are told`, async ({
    as,
  }) => {
    const host = await createTestUser("host");
    const regular = await createTestUser("regular");
    const waitlisted = await createTestUser("waitlisted");
    const party = await createTestParty(host, {
      capacity: 1,
      join_mode: joinMode,
      address: "42 Repeat Rd, Ferndale, MI",
    });
    const { error: repeatError } = await host.client.rpc("set_party_repeat", {
      p_event_id: party.id,
      p_frequency: "weekly",
    });
    expect(repeatError).toBeNull();
    const admin = adminClient();
    // Guests: one going, one on the waitlist (set directly; how they got
    // there is covered elsewhere).
    for (const [user, status] of [
      [regular, "going"],
      [waitlisted, "waitlist"],
    ] as const) {
      const { error } = await admin
        .from("event_attendees")
        .insert({ event_id: party.id, user_id: user.id, status });
      expect(error).toBeNull();
    }

    // Nothing happens while the party is still ahead.
    await runRepeatJob();
    expect(await seriesParties(host.id)).toHaveLength(1);

    // The party ends (an hour ago).
    const start = hoursFromNow(-4);
    const end = new Date(new Date(start).getTime() + 3 * 60 * 60 * 1000).toISOString();
    await admin.from("events").update({ start_time: start, end_time: end }).eq("id", party.id);

    await runRepeatJob();
    const parties = await seriesParties(host.id);
    expect(parties).toHaveLength(2);
    const [old, next] = parties;
    expect(old.id).toBe(party.id);
    expect(next).toMatchObject({
      title: party.title,
      status: "published",
      join_mode: joinMode,
      capacity: 1,
      series_id: old.series_id,
      timezone: "America/Chicago",
    });
    // A week later, same length.
    expect(new Date(next.start_time).getTime() - new Date(start).getTime()).toBe(7 * DAY);
    expect(new Date(next.end_time!).getTime() - new Date(next.start_time).getTime()).toBe(3 * 60 * 60 * 1000);

    // The private address came along, the new party has its own chat, and nobody is on it yet.
    const { data: where } = await admin
      .from("event_locations")
      .select("address")
      .eq("event_id", next.id)
      .single();
    expect(where!.address).toBe("42 Repeat Rd, Ferndale, MI");
    const { data: chat } = await admin.from("conversations").select("id").eq("event_id", next.id);
    expect(chat).toHaveLength(1);
    const { data: guests } = await admin.from("event_attendees").select("id").eq("event_id", next.id);
    expect(guests).toEqual([]);

    // Confirmed guests of the last one are told; the host and the waitlist aren't.
    const inbox = await notificationsFor(regular, next.id);
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ type: "party_repeat", link: `/events/${next.id}` });
    expect(inbox[0].body).toContain(`The next ${party.title} is up for`);
    expect(await notificationsFor(waitlisted, next.id)).toEqual([]);
    expect(await notificationsFor(host, next.id)).toEqual([]);

    // Running the job again changes nothing.
    await runRepeatJob();
    expect(await seriesParties(host.id)).toHaveLength(2);
    expect(await notificationsFor(regular, next.id)).toHaveLength(1);

    // The guest follows the notification and can save a spot.
    const page = await as(regular);
    await page.goto("/notifications");
    await page.getByText(inbox[0].body).click();
    await page.waitForURL(new RegExp(`/events/${next.id}`));
    await expect(page.getByRole("heading", { name: party.title })).toBeVisible();
    await expect(
      page.getByRole("button", { name: joinMode === "approval" ? "Request to join" : /Join this party/ }),
    ).toBeVisible();
  });
}

test("a series the host stopped doesn't create another party", async () => {
  const host = await createTestUser("host");
  const party = await createTestParty(host);
  await host.client.rpc("set_party_repeat", { p_event_id: party.id, p_frequency: "weekly" });
  await host.client.rpc("set_party_repeat", { p_event_id: party.id, p_frequency: null });
  const admin = adminClient();
  await admin
    .from("events")
    .update({ start_time: hoursFromNow(-4), end_time: hoursFromNow(-1) })
    .eq("id", party.id);
  await runRepeatJob();
  expect(await seriesParties(host.id)).toHaveLength(1);
});

test("only the host can change how a party repeats", async () => {
  const host = await createTestUser("host");
  const other = await createTestUser("other");
  const party = await createTestParty(host);
  const { error } = await other.client.rpc("set_party_repeat", {
    p_event_id: party.id,
    p_frequency: "weekly",
  });
  expect(error?.message).toContain("Only the host can change how a party repeats.");
});
