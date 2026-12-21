/**
 * The home-screen install prompt: offered on phones at the right moments,
 * never once installed, and quiet after "Not now".
 */
import type { Page } from "@playwright/test";
import { createTestParty, createTestUser, expect, test } from "./support/app";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

/** Makes the page believe it is Safari on an iPhone. */
async function pretendIphone(page: Page, { installed = false } = {}) {
  await page.addInitScript(
    ([ua, standalone]) => {
      Object.defineProperty(navigator, "userAgent", { get: () => ua });
      Object.defineProperty(navigator, "standalone", { get: () => standalone });
    },
    [IPHONE, installed] as const,
  );
}

/** Fires the event Chrome on Android sends when a site can be installed. */
async function offerInstall(page: Page, outcome: "accepted" | "dismissed") {
  await page.evaluate((result) => {
    const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
    event.prompt = () => {
      (window as unknown as { __prompted: number }).__prompted =
        ((window as unknown as { __prompted?: number }).__prompted ?? 0) + 1;
      return Promise.resolve();
    };
    event.userChoice = Promise.resolve({ outcome: result });
    window.dispatchEvent(event);
  }, outcome);
}

const card = (page: Page) => page.getByRole("region", { name: "Put Spuds on your home screen" });

test("Android: the prompt appears when the browser offers one, and installs on tap", async ({ as }, info) => {
  test.skip(info.project.name !== "mobile");
  const page = await as(await createTestUser("member"));
  await page.goto("/profile");
  await expect(page.getByRole("link", { name: /Host dashboard/ })).toBeVisible();
  // Nothing until the browser says the site can be installed.
  await expect(card(page)).toHaveCount(0);

  // The browser announces it once, on whatever page is open (here Discover),
  // well before the person reaches a screen that asks.
  await page.goto("/discover");
  await offerInstall(page, "accepted");
  await expect(card(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Profile" }).first().click();
  await expect(page.getByRole("link", { name: /Host dashboard/ })).toBeVisible();
  await expect(card(page)).toBeVisible();
  await card(page).getByRole("button", { name: "Add to home screen" }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
});

test("Android: saying no to the browser's prompt counts as Not now", async ({ as }, info) => {
  test.skip(info.project.name !== "mobile");
  const page = await as(await createTestUser("member"));
  await page.goto("/profile");
  await offerInstall(page, "dismissed");
  await card(page).getByRole("button", { name: "Add to home screen" }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await offerInstall(page, "accepted");
  await expect(page.getByRole("link", { name: /Host dashboard/ })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("iPhone: shows the two taps, and Not now is remembered", async ({ as }) => {
  const page = await as(await createTestUser("member"));
  await pretendIphone(page);
  await page.goto("/profile");
  await expect(card(page)).toBeVisible();
  await expect(card(page).getByText("Share", { exact: true })).toBeVisible();
  await expect(card(page).getByText("Add to Home Screen")).toBeVisible();
  await expect(card(page).getByRole("button", { name: "Add to home screen" })).toHaveCount(0);

  await card(page).getByRole("button", { name: "Not now" }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link", { name: /Host dashboard/ })).toBeVisible();
  await expect(card(page)).toHaveCount(0);

  // Three months on, it may ask once more.
  await page.evaluate(() =>
    localStorage.setItem("spuds-install-dismissed", String(Date.now() - 91 * 86_400_000)),
  );
  await page.reload();
  await expect(card(page)).toBeVisible();
});

test("iPhone: never shown when Spuds is already on the home screen", async ({ as }) => {
  const page = await as(await createTestUser("member"));
  await pretendIphone(page, { installed: true });
  await page.goto("/profile");
  await expect(page.getByRole("link", { name: /Host dashboard/ })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("it is offered right after RSVPing, but not on later visits to the share page", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host);
  const page = await as(await createTestUser("guest"));
  await pretendIphone(page);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: /Join this party/ }).click();
  await page.getByRole("button", { name: "Confirm RSVP" }).click();
  await expect(page.getByRole("heading", { name: "You're in!" })).toBeVisible();
  await expect(card(page)).toBeVisible();

  await page.goto(`/events/${party.id}/share`);
  await expect(page.getByRole("heading", { name: "Invite your friends" })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("a laptop is never asked, even when its browser could install Spuds", async ({ as }, info) => {
  test.skip(info.project.name !== "desktop");
  const page = await as(await createTestUser("member"));
  await page.goto("/profile");
  await expect(page.getByRole("link", { name: /Host dashboard/ })).toBeVisible();
  await offerInstall(page, "accepted");
  await page.waitForTimeout(300);
  await expect(card(page)).toHaveCount(0);
});
