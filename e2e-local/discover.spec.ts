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

test("a party featuring one of your games says so when you pick it on the map", async ({ as }) => {
  const host = await createTestUser("host");
  const fan = await createTestUser("fan");
  const other = await createTestUser("other");
  const { error } = await fan.client
    .from("gaming_profiles")
    .upsert({ user_id: fan.id, favorite_games: ["mario kart 8 deluxe", "Halo Infinite"] });
  expect(error).toBeNull();
  // In Detroit, the map's default centre, so it counts as "near you".
  const party = await createTestParty(host, {
    games: ["Catan", "Mario Kart 8 Deluxe"],
    latitude: 42.34,
    longitude: -83.05,
  });

  // The chip over the map picks the party; its card names the shared game.
  const page = await as(fan);
  await page.goto(`/discover?q=${encodeURIComponent(party.title)}`);
  await page.getByRole("button", { name: /Next party near you|near you tonight/ }).click();
  await expect(page.getByText("You play Mario Kart 8 Deluxe")).toBeVisible();

  // Someone who doesn't play it sees the same card without the line.
  const plain = await as(other);
  await plain.goto(`/discover?q=${encodeURIComponent(party.title)}`);
  await plain.getByRole("button", { name: /Next party near you|near you tonight/ }).click();
  await expect(plain.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(plain.getByText(/You play/)).toHaveCount(0);
});
