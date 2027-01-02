/**
 * When a party is on: past midnight, with no end time, and with a timezone
 * nobody has heard of.
 */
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

test("a party that runs past midnight ends the next day, and editing keeps it that way", async ({ as }) => {
  const host = await createTestUser("host");
  const title = `Late one ${host.username.slice(-8)}`;
  const page = await as(host);

  await page.goto("/create");
  await page.getByLabel("Party title").fill(title);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Mario Kart 8 Deluxe", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Date").fill(dateIn(3));
  await page.getByLabel("Start").fill("20:00");
  await page.getByLabel(/^End/).fill("23:00");
  await expect(page.getByText(/Ends the next day/)).toHaveCount(0);
  await page.getByLabel(/^End/).fill("01:00");
  await expect(page.getByText(/Ends the next day/)).toBeVisible();
  await page.getByLabel("Venue name").fill("Test Lounge");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Publish party" }).click();
  await page.waitForURL(/\/share\?new=1/);

  const saved = async () => {
    const { data } = await adminClient()
      .from("events").select("id, title, start_time, end_time").eq("host_id", host.id).single();
    return { ...data!, hours: (Date.parse(data!.end_time) - Date.parse(data!.start_time)) / 3_600_000 };
  };
  const made = await saved();
  // The night the clocks change is an hour longer or shorter.
  expect(Math.abs(made.hours - 5)).toBeLessThanOrEqual(1);

  await page.goto(`/events/${made.id}/edit`);
  await expect(page.getByText(/Ends the next day/)).toBeVisible();
  await page.getByLabel("Title").fill(`${title} again`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(new RegExp(`/events/${made.id}$`));
  expect(await saved()).toEqual({ ...made, title: `${title} again` });
});

test("a party with no end time is still on an hour in", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { end_time: null });
  await rsvp(guest, party.id);
  await adminClient().from("events").update({ start_time: hoursFromNow(-1) }).eq("id", party.id);

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await expect(page.getByText("Past party")).toHaveCount(0);
  await page.getByRole("button", { name: "I'm here" }).filter({ visible: true }).first().click();
  await expect(page.getByRole("region", { name: /Who's here/ })).toContainText("2");

  const hosting = await as(host);
  await hosting.goto("/profile/hosting");
  await expect(shown(hosting, "Happening now")).toBeVisible();

  // Someone who turns up without an RSVP can still join.
  const late = await createTestUser("late");
  const latePage = await as(late);
  await latePage.goto(`/events/${party.id}`);
  await expect(latePage.getByRole("button", { name: /Join this party/ }).first()).toBeVisible();
});

test("a party with an unknown timezone doesn't take a page down", async ({ as }) => {
  const host = await createTestUser("host");
  const viewer = await createTestUser("viewer");
  const party = await createTestParty(host);
  // Only the service role can still write one; the API refuses (tests/db).
  const admin = adminClient();
  const { error } = await admin.from("events").update({ timezone: "Mars/Olympus" }).eq("id", party.id);
  expect(error).toBeNull();
  try {
    const page = await as(viewer);
    for (const path of [`/discover?q=${encodeURIComponent(party.title)}`, `/events/${party.id}`]) {
      await page.goto(path);
      await expect(page.getByText(party.title).first()).toBeVisible();
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
    }
  } finally {
    // Later database jobs read every party, so don't leave it behind.
    await admin.from("events").delete().eq("id", party.id);
  }
});
