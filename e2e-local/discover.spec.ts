import { createTestParty, createTestUser, expect, shown, test } from "./support/app";

test("a new party can be found on Discover and opened from its card", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest");
  const title = `Findable night ${host.username.slice(-8)}`;
  const party = await createTestParty(host, { title });

  const page = await as(guest);
  await page.goto(`/discover?q=${encodeURIComponent(title)}`);
  const card = page.getByRole("link", { name: new RegExp(title) }).filter({ visible: true }).first();
  await expect(card).toBeVisible();
  await card.click();
  await page.waitForURL(new RegExp(`/events/${party.id}`));
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(shown(page, /Join this party/)).toBeVisible();
});

test("drafts and cancelled parties never show on Discover", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const tag = host.username.slice(-8);
  await createTestParty(host, { title: `Draft ${tag}`, status: "draft" });
  await createTestParty(host, { title: `Cancelled ${tag}`, status: "cancelled" });
  await createTestParty(host, { title: `Live ${tag}` });

  const page = await as(guest);
  await page.goto(`/discover?q=${tag}`);
  await expect(page.getByText(`Live ${tag}`).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(`Draft ${tag}`)).toHaveCount(0);
  await expect(page.getByText(`Cancelled ${tag}`)).toHaveCount(0);
});

test("searching with punctuation doesn't break Discover", async ({ as }) => {
  const host = await createTestUser("host");
  const tag = host.username.slice(-8);
  await createTestParty(host, { title: `Catan anyone ${tag}` });
  const page = await as(await createTestUser("guest"));
  for (const q of [`Catan, anyone ${tag}`, `(Catan) anyone ${tag}`, `Catan%anyone*${tag}`]) {
    await page.goto(`/discover?q=${encodeURIComponent(q)}`);
    await expect(page.getByText(`Catan anyone ${tag}`).filter({ visible: true }).first()).toBeVisible();
  }
  // Text that tries to rewrite the filter is just text: nothing matches.
  await page.goto(`/discover?q=${encodeURIComponent("x),status.eq.draft,(title.ilike.")}`);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByText(`Catan anyone ${tag}`)).toHaveCount(0);
});
