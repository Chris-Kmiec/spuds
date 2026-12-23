/**
 * Live mode: while a party is on, going guests tap "I'm here" and see who
 * else has arrived, with a short bio and a game in common.
 */
import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  hoursFromNow,
  rsvp,
  rsvpStatus,
  test,
  type TestUser,
} from "./support/app";

const LIVE = { start_time: hoursFromNow(-0.2), end_time: hoursFromNow(2) };
const plays = (user: TestUser, games: string[]) =>
  user.client.from("gaming_profiles").upsert({ user_id: user.id, favorite_games: games });
const setBio = (user: TestUser, bio: string) => user.client.from("profiles").update({ bio }).eq("id", user.id);
const checkedIn = async (userId: string, partyId: string) =>
  (await adminClient().from("event_attendees").select("checked_in_at, checked_in_by").eq("user_id", userId).eq("event_id", partyId).single()).data;

test("a guest taps I'm here and sees who else is, with bios and a shared game", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const gus = await createTestUser("gus", { displayName: "Gus Early" });
  const me = await createTestUser("me", { displayName: "Mia Me" });
  const late = await createTestUser("late", { displayName: "Lou Late" });
  await setBio(gus, "New in Ferndale. I will trade sheep for anything.");
  await plays(gus, ["Catan", "Halo Infinite"]);
  await plays(me, ["catan"]);
  const party = await createTestParty(host, LIVE);
  await rsvp(gus, party.id, { guests: 1 });
  await rsvp(me, party.id);
  await rsvp(late, party.id);

  const page = await as(me);
  await page.goto(`/events/${party.id}`);
  const live = page.getByRole("region", { name: /Who's here/ });
  // Before anyone arrives: the host, a prompt, and one big button.
  await expect(live.getByRole("heading", { name: "Who's here (1)" })).toBeVisible();
  await expect(live.getByText("Nobody's checked in yet. Tap I'm here when you arrive.")).toBeVisible();
  await expect(live.getByRole("link", { name: /Hana Host/ })).toContainText("Host");
  await expect(page.getByRole("heading", { name: /Who's going/ })).toHaveCount(0);
  const imHere = page.getByRole("button", { name: "I'm here" });
  await expect(imHere).toBeVisible();

  // Gus arrives (with a friend); the list shows him without my having checked in.
  expect((await gus.client.rpc("check_in_myself", { p_event: party.id })).error).toBeNull();
  await page.reload();
  await expect(live.getByText("3 people are here. Tap I'm here when you arrive.")).toBeVisible();
  const gusRow = live.getByRole("link", { name: /Gus Early/ });
  await expect(gusRow).toContainText("+1");
  await expect(gusRow).toContainText("New in Ferndale. I will trade sheep for anything.");
  await expect(gusRow).toContainText("You both play Catan");
  await expect(gusRow).toHaveAttribute("href", `/profile/${gus.username}`);

  // One tap.
  await imHere.click();
  await expect(page.getByText("You're here", { exact: true })).toBeVisible();
  await expect(page.getByText("4 of 5 here", { exact: true })).toBeVisible();
  await expect(live.getByRole("heading", { name: "Who's here (4)" })).toBeFocused();
  await expect(live.getByRole("link", { name: /Mia Me/ })).toContainText("You");
  await expect(page.getByRole("button", { name: "I'm here" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Party chat/ })).toBeVisible();
  expect(await checkedIn(me.id, party.id)).toMatchObject({ checked_in_by: "self" });

  // Whoever hasn't arrived is listed quietly.
  await expect(live.getByRole("heading", { name: "On their way (1)" })).toBeVisible();
  await expect(live.getByRole("link", { name: /Lou Late/ })).toBeVisible();

  // A mis-tap can be undone.
  await live.getByRole("button", { name: "Not here? Undo" }).click();
  await expect(page.getByRole("button", { name: "I'm here" })).toBeVisible();
  expect(await checkedIn(me.id, party.id)).toMatchObject({ checked_in_at: null, checked_in_by: null });
});

test("the host has nothing to do: guests check themselves in, and the host can fix the list if needed", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Gus Guest" });
  const quiet = await createTestUser("quiet", { displayName: "Quinn Quiet" });
  const party = await createTestParty(host, LIVE);
  await rsvp(guest, party.id);
  await rsvp(quiet, party.id);
  await guest.client.rpc("check_in_myself", { p_event: party.id });

  const page = await as(host);
  await page.goto(`/events/${party.id}`);
  const live = page.getByRole("region", { name: /Who's here/ });
  await expect(live.getByText("Guests check themselves in as they arrive. Nothing for you to do.")).toBeVisible();
  await expect(live.getByRole("heading", { name: "Who's here (2)" })).toBeVisible();
  await expect(page.getByText("2 of 3 here", { exact: true })).toBeVisible();
  // No per-guest chores on this screen, and no "I'm here" for the host.
  await expect(live.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "I'm here" })).toHaveCount(0);

  // Quinn is here but forgot to tap: the host can fix it from the guest page.
  await live.getByRole("link", { name: "Fix the list" }).click();
  await expect(page).toHaveURL(new RegExp(`/profile/hosting/${party.id}`));
  await page.locator("div.text-sm").filter({ hasText: "Quinn Quiet" }).getByRole("button", { name: "Check in" }).click();
  await expect(page.getByRole("button", { name: "Undo check-in for Quinn Quiet" })).toBeVisible();
  await expect.poll(async () => (await checkedIn(quiet.id, party.id))?.checked_in_by).toBe("host");
  await page.goto(`/events/${party.id}`);
  await expect(live.getByRole("heading", { name: "Who's here (3)" })).toBeVisible();
});

test("one guest checking in doesn't drop the others from who-did-you-play-with", async ({ as }) => {
  const host = await createTestUser("host");
  const tapper = await createTestUser("tapper", { displayName: "Tia Tapper" });
  const forgot = await createTestUser("forgot", { displayName: "Finn Forgot" });
  const party = await createTestParty(host, LIVE);
  await rsvp(tapper, party.id);
  await rsvp(forgot, party.id);
  await tapper.client.rpc("check_in_myself", { p_event: party.id });
  // The party ends.
  await adminClient().from("events").update({ start_time: hoursFromNow(-4), end_time: hoursFromNow(-1) }).eq("id", party.id);

  const page = await as(forgot);
  await page.goto(`/events/${party.id}/crew`);
  await expect(page.getByText("Tia Tapper").first()).toBeVisible();
  await expect(page.getByText(/Everyone who was confirmed for this party/)).toBeVisible();
});

test("live mode is only for the party's hours and its guests", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const looker = await createTestUser("looker");
  const upcoming = await createTestParty(host); // in two days
  const live = await createTestParty(host, LIVE);
  await rsvp(guest, upcoming.id);
  await rsvp(guest, live.id);

  // Not started: the usual page.
  const page = await as(guest);
  await page.goto(`/events/${upcoming.id}`);
  await expect(page.getByRole("heading", { name: /Who's going/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Who's here/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "I'm here" })).toHaveCount(0);

  // Live, but not a guest: no list of who's there, no check-in.
  const other = await as(looker);
  await other.goto(`/events/${live.id}`);
  await expect(other.getByRole("heading", { name: /Who's going/ })).toBeVisible();
  await expect(other.getByRole("region", { name: /Who's here/ })).toHaveCount(0);
  await expect(other.getByRole("button", { name: "I'm here" })).toHaveCount(0);
  expect(await rsvpStatus(looker.id, live.id)).toBeNull();
});

test("someone you've blocked doesn't appear in who's here", async ({ as }) => {
  const host = await createTestUser("host");
  const me = await createTestUser("me");
  const blocked = await createTestUser("blocked", { displayName: "Blake Blocked" });
  const party = await createTestParty(host, LIVE);
  await rsvp(me, party.id);
  await rsvp(blocked, party.id);
  await blocked.client.rpc("check_in_myself", { p_event: party.id });
  await me.client.from("blocks").insert({ blocker_id: me.id, blocked_id: blocked.id });

  const page = await as(me);
  await page.goto(`/events/${party.id}`);
  await expect(page.getByRole("region", { name: /Who's here/ })).toBeVisible();
  await expect(page.getByText("Blake Blocked")).toHaveCount(0);
  expect(await page.content()).not.toContain("Blake Blocked");

  // The same on an ordinary party page, before it starts.
  const later = await createTestParty(host);
  await rsvp(me, later.id);
  const other = await createTestUser("other", { displayName: "Olive Other" });
  await rsvp(other, later.id);
  // (Blake can't RSVP alongside? He can: the block is between the two guests, not with the host.)
  await rsvp(blocked, later.id);
  await page.goto(`/events/${later.id}`);
  await expect(page.getByRole("heading", { name: "Who's going (3)" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Olive/ })).toBeVisible();
  expect(await page.content()).not.toContain("Blake Blocked");
});

test("wherever a guest opens Spuds during the party, a banner offers I'm here", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const bystander = await createTestUser("bystander");
  const party = await createTestParty(host, { ...LIVE, title: `Banner night ${host.username.slice(-8)}` });
  await rsvp(guest, party.id);

  // Someone with no party on sees nothing.
  const quiet = await as(bystander);
  await quiet.goto("/discover");
  await expect(quiet.getByRole("complementary", { name: "Your party is on" })).toHaveCount(0);

  const page = await as(guest);
  const banner = page.getByRole("complementary", { name: "Your party is on" });
  // On Discover (a full-screen map) it must still be on screen and tappable,
  // not tucked under the search bar.
  await page.goto("/discover");
  await expect(banner).toContainText(party.title);
  await expect(banner).toBeInViewport({ ratio: 1 });
  await banner.getByRole("button", { name: "I'm here" }).click({ trial: true });

  await page.goto("/messages");
  await expect(banner).toContainText(party.title);
  await expect(banner).toContainText("It's on. Arrived?");

  // One tap from anywhere: checked in, and taken to who's here.
  await banner.getByRole("button", { name: "I'm here" }).click();
  await expect(page).toHaveURL(new RegExp(`/events/${party.id}`));
  await expect(page.getByText("You're here", { exact: true })).toBeVisible();
  expect(await checkedIn(guest.id, party.id)).toMatchObject({ checked_in_by: "self" });
  // The party's own page doesn't repeat the banner.
  await expect(banner).toHaveCount(0);

  // Elsewhere it now points back to the list.
  await page.goto("/notifications");
  await expect(banner).toContainText("You're checked in.");
  await banner.getByRole("link", { name: "Who's here" }).click();
  await expect(page).toHaveURL(new RegExp(`/events/${party.id}`));

  // The host gets the same shortcut, without a check-in button.
  const hostPage = await as(host);
  await hostPage.goto("/profile");
  const hostBanner = hostPage.getByRole("complementary", { name: "Your party is on" });
  await expect(hostBanner).toContainText("Your party is on.");
  await expect(hostBanner.getByRole("button")).toHaveCount(0);
});

test("when check-in opens, going guests get a notification that leads to the party", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, {
    title: `Prompt night ${host.username.slice(-8)}`,
    start_time: hoursFromNow(0.3),
    end_time: hoursFromNow(3),
  });
  await rsvp(guest, party.id);
  expect((await adminClient().rpc("send_arrival_prompts")).error).toBeNull();

  const page = await as(guest);
  await page.goto("/notifications");
  const prompt = page.getByRole("link", { name: new RegExp(`${party.title} starts at .*Tap I'm here when you arrive`) });
  await expect(prompt).toBeVisible();
  await prompt.click();
  await expect(page).toHaveURL(new RegExp(`/events/${party.id}$`));
  await expect(page.getByRole("button", { name: "I'm here" }).first()).toBeVisible();
});
