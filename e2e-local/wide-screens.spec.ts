import { adminClient, createTestParty, createTestUser, expect, rsvp, test } from "./support/app";
import type { Page } from "@playwright/test";

const WIDE = { width: 1440, height: 900 };
/** One pixel short of the wide layouts. */
const NARROW = { width: 1023, height: 800 };

const mainWidth = (page: Page) =>
  page.locator("main").evaluate((el) => el.getBoundingClientRect().width);

async function someoneWithTwoChats() {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Gus Guest" });
  const chats = [];
  for (const title of ["First Party", "Second Party"]) {
    const party = await createTestParty(host, { title });
    await rsvp(guest, party.id);
    const { data } = await adminClient()
      .from("conversations")
      .select("id")
      .eq("event_id", party.id)
      .single();
    chats.push({ id: data!.id as string, title });
  }
  return { host, guest, chats };
}

test("wide: chats and the open chat sit side by side", async ({ as }) => {
  const { host, guest, chats } = await someoneWithTwoChats();
  const [first, second] = chats;
  // Enough messages that the chat has to scroll.
  for (let i = 1; i <= 30; i++) {
    await host.client
      .from("messages")
      .insert({ conversation_id: first.id, sender_id: host.id, content: `note ${i}` });
  }
  const page = await as(guest);
  await page.setViewportSize(WIDE);
  await page.goto("/messages");
  const list = page.getByRole("navigation", { name: "Chats" });
  const pane = page.locator(".chat-pane");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Messages");
  await expect(pane.getByText("Pick a chat")).toBeVisible();

  // Picking one opens it beside the list and moves focus into it.
  await list.getByRole("link", { name: /First Party/ }).click();
  await expect(page).toHaveURL(new RegExp(`/messages/${first.id}$`));
  const title = page.getByRole("heading", { level: 1, name: "First Party" });
  await expect(title).toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(list).toBeVisible();
  await expect(list.getByRole("link", { name: /First Party/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Back to messages" })).toBeHidden();
  // Newest message and the message box are on screen; the page itself is still.
  await expect(pane.getByText("note 30", { exact: true })).toBeInViewport();
  await expect(page.getByPlaceholder("Message…")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);

  // Sending updates the preview in the list without a reload.
  await page.getByPlaceholder("Message…").fill("on my way");
  await page.getByPlaceholder("Message…").press("Enter");
  await expect(list.getByText("Gus: on my way")).toBeVisible();

  // The other chat has its own messages; back returns to the first, complete.
  await list.getByRole("link", { name: /Second Party/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Second Party" })).toBeFocused();
  await expect(pane.getByText(/No messages yet/)).toBeVisible();
  await page.goBack();
  await expect(title).toBeVisible();
  await expect(pane.getByText("on my way")).toBeVisible();

  // A reload restores the same view, and leaves focus alone.
  await page.goto(`/messages/${second.id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Second Party" })).toBeVisible();
  await expect(list).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).not.toBeFocused();
});

test("narrower: one of the list and the chat at a time", async ({ as }) => {
  const { host, guest, chats } = await someoneWithTwoChats();
  const page = await as(guest);
  await page.setViewportSize(NARROW);
  await page.goto("/messages");
  const list = page.getByRole("navigation", { name: "Chats" });
  await expect(page.getByRole("main").getByText("Pick a chat")).toBeHidden();
  await list.getByRole("link", { name: /First Party/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "First Party" })).toBeVisible();
  await expect(list).toBeHidden();

  // Coming back shows what arrived meanwhile.
  await page.getByPlaceholder("Message…").fill("see you there");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator(".chat-pane").getByText("see you there")).toBeVisible();
  await host.client
    .from("messages")
    .insert({ conversation_id: chats[1].id, sender_id: host.id, content: "bring snacks" });
  await page.getByRole("link", { name: "Back to messages" }).click();
  await expect(list.getByText("Gus: see you there")).toBeVisible();
  await expect(list.getByText("Hana: bring snacks")).toBeVisible();
});

test("wide: no chats yet is one message, not an empty split", async ({ as }) => {
  const page = await as(await createTestUser("newcomer"));
  await page.setViewportSize(WIDE);
  await page.goto("/messages");
  await expect(page.getByText("No conversations yet")).toBeVisible();
  await expect(page.getByRole("main").getByText("Pick a chat")).toBeHidden();
  expect(await mainWidth(page)).toBeLessThanOrEqual(576);
});

test("wide: Clans, Host dashboard and Profile use the width; narrower they don't", async ({ as }) => {
  const host = await createTestUser("host");
  await createTestParty(host);
  // createTestUser doesn't fill this in; the screen puts it beside the identity card.
  await adminClient()
    .from("gaming_profiles")
    .upsert({ user_id: host.id, favorite_games: ["Mario Kart 8 Deluxe"] }, { onConflict: "user_id" });
  const page = await as(host);

  for (const path of ["/clans", "/profile/hosting", "/profile"]) {
    await page.setViewportSize(WIDE);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect.poll(() => mainWidth(page), path).toBeGreaterThan(1100);
    await page.setViewportSize(NARROW);
    expect(await mainWidth(page), path).toBeLessThanOrEqual(576);
  }

  // Who you are on the left, games to the right of it.
  await page.setViewportSize(WIDE);
  const name = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  const games = (await page.getByRole("heading", { name: "Gaming identity" }).boundingBox())!;
  expect(games.x).toBeGreaterThan(name.x + name.width);
});

test("wide: a new host sees one column, not a gap where parties would be", async ({ as }) => {
  const page = await as(await createTestUser("newhost"));
  await page.setViewportSize(WIDE);
  await page.goto("/profile/hosting");
  await expect(page.getByText("You haven't hosted yet")).toBeVisible();
  expect(await mainWidth(page)).toBeLessThanOrEqual(576);
});

test("wide: the live-party banner sits above the chats without pushing the message box off", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, {
    start_time: new Date(Date.now() - 30 * 60_000).toISOString(),
  });
  await rsvp(guest, party.id);
  const { data } = await adminClient().from("conversations").select("id").eq("event_id", party.id).single();
  const page = await as(guest);
  await page.setViewportSize(WIDE);
  await page.goto(`/messages/${data!.id}`);
  await expect(page.getByRole("complementary", { name: "Your party is on" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(page.getByPlaceholder("Message…")).toBeInViewport({ ratio: 1 });
});
