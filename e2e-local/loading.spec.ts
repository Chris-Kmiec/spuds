import { createTestUser, expect, test } from "./support/app";

// Each screen shows its own placeholder first, never its parent list's. Hold
// the page back and look at what a tap shows meanwhile.
for (const { from, link, to, label } of [
  { from: "/profile", link: /Host dashboard/, to: "/profile/hosting", label: "Loading host dashboard" },
  { from: "/clans", link: /New clan/, to: "/clans/new", label: "Loading form" },
  { from: "/clans", link: /Motor City Smash/, to: "/clans/motor-city-smash", label: "Loading clan" },
  // From another section: a loading screen in the parent folder would win here.
  {
    from: "/events/e0000000-0000-0000-0000-000000000001",
    link: /Motor City Smash/,
    to: "/clans/motor-city-smash",
    label: "Loading clan",
  },
]) {
  test(`tapping from ${from} to ${to} shows its loading screen at once`, async ({ as }) => {
    const page = await as(await createTestUser("tapper"));

    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/*_rsc=*", async (route) => {
      // Prefetches carry the loading screen itself: let those through.
      if (!route.request().headers()["next-router-prefetch"]) await held;
      await route.continue();
    });

    await page.goto(from);
    const tap = page.getByRole("link", { name: link }).first();
    // The app prepares a screen when its link scrolls into view.
    await tap.scrollIntoViewIfNeeded();
    await page.waitForLoadState("networkidle");
    await tap.click();
    await expect(page.getByRole("status").filter({ hasText: new RegExp(`^${label}…$`) })).toBeAttached();

    release();
    await expect(page).toHaveURL(new RegExp(`${to}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}
