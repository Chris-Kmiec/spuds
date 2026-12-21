/**
 * The public "what's on" page: open to signed-out visitors, limited to the
 * launch area, and never showing more than a party page would.
 */
import { createTestParty, createTestUser, expect, hoursFromNow, test } from "./support/app";

// Soon, so they sort to the top of the list whatever else is in the database.
const DETROIT = { latitude: 42.36, longitude: -83.07, start_time: hoursFromNow(1), end_time: hoursFromNow(3) };

test("a signed-out visitor sees nearby public parties, without addresses, and can open one", async ({
  visitor,
}) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const id = host.username.slice(-8);
  const near = await createTestParty(host, {
    ...DETROIT,
    title: `Near night ${id}`,
    location_name: "Corner Cafe",
    address: "9 Private Rd, Detroit, MI",
  });
  const far = await createTestParty(host, { title: `Far night ${id}` }); // Chicago, by default
  const secret = await createTestParty(host, { ...DETROIT, title: `Secret night ${id}`, visibility: "invite" });
  const cancelled = await createTestParty(host, { ...DETROIT, title: `Cancelled night ${id}`, status: "cancelled" });

  const page = await visitor();
  await page.goto("/parties");
  await expect(page.getByRole("heading", { level: 1, name: "Game nights near Detroit" })).toBeVisible();
  await expect(page.getByText(/parties coming up/)).toBeVisible();

  const card = page.getByRole("link", { name: new RegExp(near.title) });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Corner Cafe");
  for (const hidden of [far, secret, cancelled]) {
    await expect(page.getByText(hidden.title)).toHaveCount(0);
  }
  // No street address anywhere on the page or in its source.
  expect(await page.content()).not.toContain("9 Private Rd");

  // The way in, and the way to a party.
  await expect(page.getByRole("link", { name: "Join Spuds" })).toHaveAttribute("href", "/signup?next=/discover");
  await card.click();
  await expect(page).toHaveURL(new RegExp(`/events/${near.id}$`));
  await expect(page.getByRole("heading", { name: near.title })).toBeVisible();
  await expect(page.getByText("9 Private Rd")).toHaveCount(0);
});

test("it is linked from the landing page and listed for search engines", async ({ visitor }) => {
  const page = await visitor();
  await page.goto("/");
  await page.getByRole("link", { name: "Or see what's on near Detroit first" }).click();
  await expect(page).toHaveURL(/\/parties$/);
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("https://getspuds.com/parties");
  const robots = await (await page.request.get("/robots.txt")).text();
  expect(robots).toMatch(/Allow: \/parties/);
});

test("a signed-in member sees the same list inside the app", async ({ as }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host, { ...DETROIT, title: `Member night ${host.username.slice(-8)}` });
  const page = await as(await createTestUser("member"));
  await page.goto("/parties");
  await expect(page.getByRole("link", { name: new RegExp(party.title) })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join Spuds" })).toHaveCount(0);
});
