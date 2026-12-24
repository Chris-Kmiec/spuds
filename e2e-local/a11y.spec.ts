/**
 * Accessibility: an automated check (axe, WCAG 2.1 A and AA) of every main
 * screen, in light and dark mode, on both viewports. It catches missing
 * labels and names, low contrast, bad roles and the like. It can't judge
 * whether the wording makes sense or the focus order feels right; those
 * were checked by hand (see HANDOFF.md).
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  hoursFromNow,
  rsvp,
  test,
  type TestUser,
} from "./support/app";

async function check(page: Page, label: string) {
  // Wait for late-loading pieces (the map) so the page is measured as a
  // person sees it, and for colours to settle rather than halfway through a fade.
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.addStyleTag({
    content: "*,*::before,*::after{transition:none!important;animation:none!important}",
  });
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const problems = results.violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    where: v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")} :: ${n.html.slice(0, 110)}`),
    count: v.nodes.length,
  }));
  expect.soft(problems, `${label}\n${JSON.stringify(problems, null, 1)}`).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test("pages a logged-out visitor sees", async ({ visitor }) => {
      const host = await createTestUser("host", { displayName: "Hana Host" });
      const party = await createTestParty(host);
      const page = await visitor();
      for (const path of [
        "/",
        "/login",
        "/signup",
        `/events/${party.id}`,
        "/events/00000000-0000-4000-8000-000000000000",
        "/terms",
        "/privacy",
        "/safety",
        "/guidelines",
        "/goodbye",
        "/parties",
        // the sign-in page an invite link shows a signed-out visitor
        `/events/00000000-0000-4000-8000-000000000000?invite=${"a".repeat(32)}`,
      ]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await check(page, `${scheme} ${path}`);
      }
    });

    test("onboarding", async ({ as }) => {
      const user = await createTestUser("new", { onboarded: false });
      const page = await as(user);
      await page.goto("/onboarding");
      await expect(page.getByRole("heading", { name: "What do you play?" })).toBeVisible();
      await check(page, `${scheme} onboarding step 1`);
      await page.getByRole("button", { name: "Mario Kart 8 Deluxe" }).click();
      await check(page, `${scheme} onboarding with a chip selected`);
    });

    test("the main signed-in screens", async ({ as }) => {
      const host = await createTestUser("host", { displayName: "Hana Host" });
      const guest = await createTestUser("guest", { displayName: "Gus Guest" });
      const party = await createTestParty(host, { join_mode: "approval" });
      await rsvp(guest, party.id, { message: "Hello" });
      const open = await createTestParty(host);
      const page = await as(guest);
      for (const path of [
        "/discover",
        `/events/${party.id}`,
        `/events/${open.id}`,
        "/clans",
        "/messages",
        "/notifications",
        "/profile",
        `/profile/${host.username}`,
        "/create",
      ]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await check(page, `${scheme} ${path}`);
      }
      // The RSVP sheet, open.
      await page.goto(`/events/${open.id}`);
      await page.getByRole("button", { name: /Join this party/ }).click();
      await check(page, `${scheme} RSVP sheet`);
      // The report dialog (close the sheet first: on a phone it covers the
      // bottom of the page, as a sheet should).
      await page.getByRole("button", { name: "Back" }).click();
      await page.getByRole("button", { name: "Report this party" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check(page, `${scheme} report dialog`);
    });

    test("a host with a star rating, on a party card and their profile", async ({ as }) => {
      // The rating only shows once a host has a review, so set one up: it is
      // easy to miss otherwise (it was, until CI happened to list a rated host first).
      const host = await createTestUser("host", { displayName: "Hana Host" });
      const guest = await createTestUser("guest", { displayName: "Gus Guest" });
      const past = await createTestParty(host);
      await rsvp(guest, past.id);
      await adminClient()
        .from("events")
        .update({ start_time: hoursFromNow(-5), end_time: hoursFromNow(-2) })
        .eq("id", past.id);
      const { error } = await guest.client
        .from("reviews")
        .insert({ reviewer_id: guest.id, reviewed_user_id: host.id, event_id: past.id, rating: 5 });
      expect(error).toBeNull();
      const upcoming = await createTestParty(host);
      const page = await as(guest);
      await page.goto(`/discover?q=${encodeURIComponent(upcoming.title)}`);
      const card = page.getByRole("link", { name: new RegExp(upcoming.title) }).first();
      await expect(card).toContainText("5.0");
      await check(page, `${scheme} party card with a rating`);
      await page.goto(`/profile/${host.username}`);
      await expect(page.getByText("5.0").first()).toBeVisible();
      await check(page, `${scheme} profile with a rating`);
    });

    test("live mode: who's here, before and after checking in", async ({ as }) => {
      const host = await createTestUser("host", { displayName: "Hana Host" });
      const guest = await createTestUser("guest", { displayName: "Gus Guest" });
      const early = await createTestUser("early", { displayName: "Edie Early" });
      await early.client.from("profiles").update({ bio: "Here for the snacks and the long games." }).eq("id", early.id);
      const party = await createTestParty(host, { start_time: hoursFromNow(-0.2), end_time: hoursFromNow(2) });
      await rsvp(guest, party.id);
      await rsvp(early, party.id);
      await early.client.rpc("check_in_myself", { p_event: party.id });
      const page = await as(guest);
      await page.goto(`/events/${party.id}`);
      await expect(page.getByRole("button", { name: "I'm here" })).toBeVisible();
      await check(page, `${scheme} live mode, not checked in`);
      // The banner that offers the same thing on every other screen.
      await page.goto("/notifications");
      await expect(page.getByRole("complementary", { name: "Your party is on" })).toBeVisible();
      await check(page, `${scheme} live party banner`);
      await page.goto(`/events/${party.id}`);
      await page.getByRole("button", { name: "I'm here" }).click();
      await expect(page.getByText("You're here", { exact: true })).toBeVisible();
      await check(page, `${scheme} live mode, checked in`);
      const hostPage = await as(host);
      await hostPage.goto(`/events/${party.id}`);
      await expect(hostPage.getByRole("link", { name: "Fix the list" })).toBeVisible();
      await check(hostPage, `${scheme} live mode, host`);
    });

    test("hosting screens, chat and the review form", async ({ as }) => {
      const host = await createTestUser("host", { displayName: "Hana Host" });
      const guest = await createTestUser("guest", { displayName: "Gus Guest" });
      const asking = await createTestUser("asking");
      const party = await createTestParty(host, { join_mode: "approval" });
      await rsvp(asking, party.id, { message: "Can I come?" });
      const live = await createTestParty(host, { start_time: hoursFromNow(-0.5), end_time: hoursFromNow(2) });
      await rsvp(guest, live.id);
      const past = await createTestParty(host);
      await rsvp(guest, past.id);
      await adminClient().from("events").update({ start_time: hoursFromNow(-5), end_time: hoursFromNow(-2) }).eq("id", past.id);
      const { data: chat } = await adminClient().from("conversations").select("id").eq("event_id", live.id).single();
      await host.client.from("messages").insert({ conversation_id: chat!.id, sender_id: host.id, content: "See you soon" });

      const hostPage = await as(host);
      for (const path of ["/profile/hosting", `/profile/hosting/${party.id}`, `/profile/hosting/${live.id}`, `/events/${party.id}/edit`, `/events/${party.id}/share`, `/messages/${chat!.id}`]) {
        await hostPage.goto(path);
        await hostPage.waitForLoadState("networkidle");
        await check(hostPage, `${scheme} host ${path}`);
      }
      const guestPage = await as(guest as TestUser);
      for (const path of [`/events/${past.id}`, `/events/${live.id}/crew`]) {
        await guestPage.goto(path);
        await guestPage.waitForLoadState("networkidle");
        await check(guestPage, `${scheme} guest ${path}`);
      }
    });
  });
}

test("dialogs work from the keyboard: focus goes in, stays in, and comes back", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const party = await createTestParty(host);
  const page = await as(await createTestUser("guest"));
  await page.goto(`/events/${party.id}`);

  const trigger = page.getByRole("button", { name: "Report this party" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  expect(await inside()).toBe(true);
  // Tab a long way: focus never leaves the dialog.
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    expect(await inside()).toBe(true);
  }
  await page.keyboard.press("Shift+Tab");
  expect(await inside()).toBe(true);
  // Escape closes it and puts focus back where it was.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // The block confirmation, the same way.
  await page.goto(`/profile/${host.username}`);
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Block" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toBeVisible();
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="alertdialog"]'))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
});

test("a review can be left with the keyboard alone", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest");
  const past = await createTestParty(host);
  await rsvp(guest, past.id);
  await adminClient().from("events").update({ start_time: hoursFromNow(-5), end_time: hoursFromNow(-2) }).eq("id", past.id);
  const page = await as(guest);
  await page.goto(`/events/${past.id}`);
  const four = page.getByRole("radio", { name: "4 stars" });
  await four.focus();
  await page.keyboard.press("Enter");
  await expect(four).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Submit review" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Thanks — your review helps/)).toBeVisible();
  const { data } = await adminClient().from("reviews").select("rating").eq("event_id", past.id);
  expect(data).toEqual([{ rating: 4 }]);
});
