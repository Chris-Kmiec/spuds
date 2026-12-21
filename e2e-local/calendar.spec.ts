/**
 * Add to calendar: offered once you're going, carries the street address
 * only for people the party page already shows it to.
 */
import { createTestParty, createTestUser, expect, rsvp, test } from "./support/app";

const START = "2027-03-06T01:00:00.000Z";
const END = "2027-03-06T04:30:00.000Z";

test("after RSVPing, a guest can add the party to Google, Apple or Outlook", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { start_time: START, end_time: END });

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  // Not offered before you're going.
  await expect(page.getByText("Add to your calendar")).toHaveCount(0);

  await page.getByRole("button", { name: /Join this party/ }).click();
  await page.getByRole("button", { name: "Confirm RSVP" }).click();
  await expect(page.getByRole("heading", { name: "You're in!" })).toBeVisible();

  const group = page.getByRole("group", { name: "Add to your calendar" });
  await expect(group.getByRole("link")).toHaveText(["Google", "Apple", "Outlook"]);

  const google = new URL((await group.getByRole("link", { name: "Google" }).getAttribute("href"))!);
  expect(google.hostname).toBe("calendar.google.com");
  expect(google.searchParams.get("text")).toBe(party.title);
  expect(google.searchParams.get("dates")).toBe("20270306T010000Z/20270306T043000Z");
  expect(google.searchParams.get("location")).toBe("Test venue, 123 Test St, Chicago, IL");
  expect(google.searchParams.get("details")).toContain(`/events/${party.id}`);
  expect(google.searchParams.get("details")).toContain("Hosted by Hana Host");

  const outlook = new URL((await group.getByRole("link", { name: "Outlook" }).getAttribute("href"))!);
  expect(outlook.hostname).toBe("outlook.live.com");
  expect(outlook.searchParams.get("startdt")).toBe(START);
  expect(outlook.searchParams.get("enddt")).toBe(END);
  expect(outlook.searchParams.get("location")).toBe("Test venue, 123 Test St, Chicago, IL");

  // Apple is a file download.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    group.getByRole("link", { name: "Apple" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^test-party-[0-9a-f]+\.ics$/);
  const file = await page.request.get(`/events/${party.id}/calendar`);
  expect(file.headers()["content-type"]).toContain("text/calendar");
  expect(file.headers()["cache-control"]).toContain("no-store");
  const ics = await file.text();
  expect(ics).toContain(`SUMMARY:${party.title}`);
  expect(ics).toContain("DTSTART:20270306T010000Z");
  expect(ics).toContain("DTEND:20270306T043000Z");
  expect(ics).toContain("LOCATION:Test venue\\, 123 Test St\\, Chicago\\, IL");
  expect(ics).toContain(`UID:party-${party.id}@getspuds.com`);

  // And it stays on the party page for later.
  await page.goto(`/events/${party.id}`);
  await expect(page.getByRole("group", { name: "Add to your calendar" })).toBeVisible();
});

test("the host gets it too; a party with no end time is pencilled in for three hours", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host, { start_time: START, end_time: null });
  const page = await as(host);
  await page.goto(`/events/${party.id}`);
  const google = new URL(
    (await page
      .getByRole("group", { name: "Add to your calendar" })
      .getByRole("link", { name: "Google" })
      .getAttribute("href"))!,
  );
  expect(google.searchParams.get("dates")).toBe("20270306T010000Z/20270306T040000Z");
});

test("nobody else can get the calendar file, because it holds the address", async ({ as, visitor }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host, { capacity: 1, start_time: START, end_time: END });
  const approval = await createTestParty(host, { join_mode: "approval", start_time: START, end_time: END });
  await rsvp(await createTestUser("first"), party.id);

  // Signed in but not going; on the waitlist; and waiting for approval.
  const stranger = await createTestUser("stranger");
  const waiting = await createTestUser("waiting");
  const asking = await createTestUser("asking");
  await rsvp(waiting, party.id);
  await rsvp(asking, approval.id);
  for (const [user, id] of [
    [stranger, party.id],
    [waiting, party.id],
    [asking, approval.id],
  ] as const) {
    const page = await as(user);
    await page.goto(`/events/${id}`);
    await expect(page.getByRole("heading", { name: /Test party/ })).toBeVisible();
    await expect(page.getByText("Add to your calendar")).toHaveCount(0);
    const res = await page.request.get(`/events/${id}/calendar`);
    expect(res.status()).toBe(404);
    expect(await res.text()).not.toContain("123 Test St");
  }

  // Signed out: sent to log in, never handed a file.
  const page = await visitor();
  const res = await page.request.get(`/events/${party.id}/calendar`);
  expect(res.url()).toContain("/login");
  expect(await res.text()).not.toContain("BEGIN:VCALENDAR");
});

test("a cancelled party no longer offers it", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);
  await rsvp(guest, party.id);
  await host.client.from("events").update({ status: "cancelled" }).eq("id", party.id);
  const page = await as(host);
  await page.goto(`/events/${party.id}`);
  await expect(page.getByText("Add to your calendar")).toHaveCount(0);
});
