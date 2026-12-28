import { expect, test, type Page } from "@playwright/test";

/**
 * Read-only smoke tests over the core loop (Discover -> Attend -> Connect ->
 * Return -> Host). Nothing here creates, edits, or cancels data, so it's safe
 * to run against production as a post-deploy check.
 */

const DEMO = { email: "petey@demo.getspuds.com", password: "spudspass123" };
const SMASH = "e0000000-0000-0000-0000-000000000001";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByPlaceholder("Email").fill(DEMO.email);
  await page.getByPlaceholder("Password").fill(DEMO.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/discover", { timeout: 20_000 });
}

test.describe("signed out", () => {
  test("landing page sells the product and offers both sign-in paths", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "people to play with"
    );
    // One big section per value prop, then the main button goes to sign-up.
    for (const title of [
      "Find a game night near you",
      "Know someone before you walk in",
      "Safe by design",
      "Make it a weekly thing",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
    }
    await page.getByRole("link", { name: "Find a game night" }).first().click();
    await expect(page.getByRole("button", { name: /Discord/ })).toBeVisible();
    await expect(page.getByPlaceholder("Email")).toBeVisible();
  });

  test("private pages redirect to login", async ({ page }) => {
    await page.goto("/create");
    await expect(page).toHaveURL(/\/login/);
    // The after-party crew page is for people who were there.
    await page.goto(`/events/${SMASH}/crew`);
    await expect(page).toHaveURL(/\/login/);
  });

  test("a shared party link works without an account", async ({ page }) => {
    // This is how Spuds spreads: a link pasted into Discord or a group chat.
    await page.goto(`/events/${SMASH}`);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Smash Ultimate Weekly"
    );
    const main = page.locator("main");
    await expect(main).toContainText("Hosted by");
    await expect(main).toContainText("New to Spuds?");

    // The public sees the area, never the street.
    await expect(main).toContainText("Detroit, MI");
    await expect(main).toContainText("Exact address shared once you're going");
    await expect(main).not.toContainText("Michigan Ave");

    // Joining goes through sign-up and lands back here, RSVP sheet open.
    const join = page.getByRole("link", { name: /Join this party|Join the waitlist/ });
    await expect(join).toHaveAttribute(
      "href",
      `/signup?next=${encodeURIComponent(`/events/${SMASH}?join=1`)}`
    );
  });

  test("a shared link says who invited you", async ({ page }) => {
    // Petey (potato_petey) hosts the demo Smash party.
    await page.goto(`/events/${SMASH}?from=potato_petey`);
    const main = page.locator("main");
    await expect(main).toContainText("invited you");
    await expect(main).toContainText("is hosting");
    await expect(
      page.locator('meta[property="og:title"]').first()
    ).toHaveAttribute("content", /invited you to Smash Ultimate Weekly/);

    // Signing up to join keeps the inviter.
    const join = page.getByRole("link", { name: /Join this party|Join the waitlist/ });
    await expect(join).toHaveAttribute(
      "href",
      `/signup?next=${encodeURIComponent(`/events/${SMASH}?join=1&from=potato_petey`)}`
    );

    // A made-up name shows nothing.
    await page.goto(`/events/${SMASH}?from=nobody_here_123`);
    await expect(page.locator("main")).not.toContainText("invited you");
  });

  test("a party link unfurls into a rich preview", async ({ page }) => {
    await page.goto(`/events/${SMASH}`);
    const meta = (key: string) =>
      page
        .locator(`meta[property="${key}"], meta[name="${key}"]`)
        .first()
        .getAttribute("content");

    expect(await meta("og:title")).toContain("Smash Ultimate Weekly");
    expect(await meta("og:description")).toMatch(/Detroit, MI.*Hosted by/);
    expect(await meta("og:description")).not.toContain("Michigan Ave");
    expect(await meta("twitter:card")).toBe("summary_large_image");

    // Crawlers fetch the image signed out, so it must not bounce to /login.
    const image = await page.request.get((await meta("og:image"))!);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/png");
    expect((await image.body()).length).toBeGreaterThan(10_000);
  });

  test("editing a party still needs an account", async ({ page }) => {
    await page.goto(`/events/${SMASH}/edit`);
    await expect(page).toHaveURL(/\/login/);
  });

  test("unsubscribe works without a session", async ({ page }) => {
    // Reached from an email link, so it must never bounce to /login.
    await page.goto("/unsubscribe?token=00000000-0000-0000-0000-000000000000");
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("core loop", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("the after-party crew page waits for the party to start", async ({
    page,
  }) => {
    // Demo parties are always in the future (refreshed nightly).
    await page.goto(`/events/${SMASH}/crew`);
    await expect(
      page.getByRole("heading", { name: "Who did you play with?" })
    ).toBeVisible();
    await expect(page.locator("main")).toContainText(
      "This opens once the party starts."
    );
  });

  test("discover shows parties and filters them", async ({
    page,
    isMobile,
  }) => {
    // The list sheet's header counts what's on the map.
    await expect(
      page.getByRole("heading", { level: 1, name: /\d+ part(y|ies)/ })
    ).toBeVisible();

    // Price must not appear while browsing — only on the party page.
    const feed = page.locator("main");
    await expect(feed).not.toContainText("Free");

    // Phones: the filter button in the search box. Wider: the Type menu.
    if (isMobile) {
      await page.getByRole("button", { name: /^Filters/ }).click();
      await page.getByRole("button", { name: "Tabletop games" }).click();
    } else {
      await page.getByRole("button", { name: "Type" }).click();
      await page.getByRole("menuitemradio", { name: "Tabletop games" }).click();
    }
    await page.waitForURL(/type=board_game/);
    await expect(page.locator("main")).toContainText(
      /part(y|ies) (found|in this area)/
    );
  });

  test("party page shows venue-local time with a zone label", async ({
    page,
  }) => {
    await page.goto("/events/e0000000-0000-0000-0000-000000000001");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Smash Ultimate Weekly"
    );
    // Regardless of where the runner is, a Detroit party reads as Detroit time.
    await expect(page.locator("main")).toContainText("6:00 PM");
    await expect(page.locator("main")).toContainText(/E[DS]T/);
    await expect(page.locator("main")).toContainText("Pixel Arcade Bar");
  });

  test("party page carries trust and social proof", async ({ page }) => {
    await page.goto("/events/e0000000-0000-0000-0000-000000000001");
    await expect(page.locator("main")).toContainText("Hosted by");
    await expect(page.locator("main")).toContainText("Who's going");
    await expect(page.locator("main")).toContainText(/reviews?/);
    // Signed in: the exact address, a way to share, and no sign-up pitch.
    await expect(page.locator("main")).toContainText("Michigan Ave, Detroit");
    await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
    await expect(page.locator("main")).not.toContainText("New to Spuds?");
  });

  test("hosts get a ready-to-paste invite for their party", async ({
    page,
  }) => {
    // Petey hosts the demo Smash party.
    await page.goto(`/events/${SMASH}`);
    await page.getByRole("button", { name: "Invite people" }).click();
    await page.waitForURL(`**/events/${SMASH}/share`);
    await expect(
      page.getByRole("heading", { name: "Share your party" })
    ).toBeVisible();

    const invite = page.getByRole("textbox");
    await expect(invite).toHaveValue(/^Hosting Smash Ultimate Weekly/);
    await expect(invite).toHaveValue(
      new RegExp(`/events/${SMASH}\\?from=potato_petey$`)
    );
    await expect(invite).not.toHaveValue(/Michigan Ave/);

    const preview = await page.request.get(`/events/${SMASH}/share/preview`);
    expect(preview.headers()["content-type"]).toBe("image/png");
  });

  test("discover shows the map and the list together", async ({ page }) => {
    await page.goto("/discover");
    // Pins that overlap fold into numbered groups, so look for any pin or
    // group that's showing rather than the first pin.
    await expect(
      page.locator(".spuds-pin:not(.is-clustered) .spuds-marker").first()
    ).toBeVisible({ timeout: 20_000 });
    // Once the map is up, the list follows it.
    await expect(
      page.getByRole("heading", { level: 1, name: /in this area/ })
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('main a[href^="/events/"]').first()).toBeVisible();
  });

  test("messages list opens a party chat", async ({ page }) => {
    await page.goto("/messages");
    await expect(page.getByRole("heading", { name: "Messages" })).toBeVisible();
    await page.locator('a[href^="/messages/"]').first().click();
    await expect(page.getByPlaceholder("Message…")).toBeVisible();
  });

  test("host dashboard shows numbers and plain status words", async ({ page }) => {
    await page.goto("/profile/hosting");
    await expect(page.getByRole("heading", { name: "Host dashboard" })).toBeVisible();
    // Stats either show a value or say that numbers come once guests RSVP.
    await expect(page.locator("main")).toContainText(/Repeat guests|Rating|Your numbers show up/);
    // Raw database statuses never reach the screen.
    await expect(page.locator("main")).not.toContainText("published");
  });

  test("host flow adapts to the party type", async ({ page }) => {
    await page.goto("/create");
    await expect(page.locator("main")).toContainText("Party type");

    // Watch parties ask about content, not games or platforms.
    await page.getByRole("button", { name: "TV and movies" }).click();
    await page.getByLabel("Party title").fill("E2E watch party");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.locator("main")).toContainText("What are we watching?");
    await expect(page.locator("main")).not.toContainText("Platforms");
  });

  test("profile shows gaming identity and reputation", async ({ page }) => {
    await page.goto("/profile");
    await expect(page.locator("main")).toContainText("Gaming identity");
    await expect(page.locator("main")).toContainText("Hosted");
  });

  test("parties and people can be reported or blocked", async ({ page }) => {
    // Opens the forms and backs out: nothing is filed or blocked.
    await page.goto("/events/e0000000-0000-0000-0000-000000000008");
    await page.getByRole("button", { name: "Report this party" }).click();
    const report = page.getByRole("dialog", { name: "Report this party" });
    await expect(report).toContainText("Unsafe party or location");
    await expect(report.getByText("Also block them")).toBeVisible();
    await report.getByRole("button", { name: "Close" }).click();
    await expect(report).toBeHidden();

    await page.goto("/profile/mario_maria");
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("button", { name: "Report" })).toBeVisible();
    await page.getByRole("button", { name: "Block" }).click();
    const confirm = page.getByRole("alertdialog", { name: /Block/ });
    await expect(confirm).toContainText("They won't be told");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
  });

  test("clans list and detail render", async ({ page }) => {
    await page.goto("/clans");
    await expect(
      page.getByRole("heading", { name: "Clans", exact: true })
    ).toBeVisible();
    // Old Communities links still land on Clans.
    await page.goto("/communities/motor-city-smash");
    await expect(page).toHaveURL(/\/clans\/motor-city-smash$/);
    await expect(page.locator("main")).toContainText("Motor City Smash");
    await expect(page.locator("main")).toContainText("members");
  });

  test("notifications inbox loads", async ({ page }) => {
    await page.goto("/notifications");
    await expect(
      page.getByRole("heading", { name: "Notifications" })
    ).toBeVisible();
  });
});

test.describe("mobile layout", () => {
  test.skip(({ isMobile }) => !isMobile, "mobile-only checks");

  test("no page scrolls sideways and inputs don't trigger iOS zoom", async ({
    page,
  }) => {
    await login(page);
    for (const path of ["/discover", "/clans", "/profile", "/create"]) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      );
      expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
    }

    // Anything under 16px makes iOS Safari zoom in and never zoom back out.
    await page.goto("/discover");
    const smallest = await page.evaluate(() =>
      Math.min(
        ...[...document.querySelectorAll("input, textarea, select")].map((el) =>
          parseFloat(getComputedStyle(el).fontSize)
        )
      )
    );
    expect(smallest).toBeGreaterThanOrEqual(16);
  });
});
