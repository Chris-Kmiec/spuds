import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  notificationsFor,
  rsvp,
  test,
} from "./support/app";
import type { Page } from "@playwright/test";

/** The open chat. The list beside it repeats the latest message. */
const chat = (page: Page) => page.locator(".chat-pane");

test("party chat: host and guest talk live; outsiders can't get in", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Gus Guest" });
  const stranger = await createTestUser("stranger");
  const party = await createTestParty(host);
  await rsvp(guest, party.id);
  const { data: conv } = await adminClient()
    .from("conversations")
    .select("id")
    .eq("event_id", party.id)
    .single();

  // The guest gets to the chat from the party page.
  const guestPage = await as(guest);
  await guestPage.goto(`/events/${party.id}`);
  await guestPage.getByRole("link", { name: /Open party chat/ }).click();
  await guestPage.waitForURL(new RegExp(`/messages/${conv!.id}`));
  await expect(guestPage.getByRole("heading", { name: party.title })).toBeVisible();
  await expect(guestPage.getByText(/No messages yet/)).toBeVisible();

  const hostPage = await as(host);
  await hostPage.goto(`/messages/${conv!.id}`);
  await expect(hostPage.getByText(/No messages yet/)).toBeVisible();

  // Guest sends with the button; it appears for the host without a reload.
  await guestPage.getByPlaceholder("Message…").fill("Should I bring a controller?");
  await guestPage.getByRole("button", { name: "Send" }).click();
  await expect(chat(guestPage).getByText("Should I bring a controller?")).toBeVisible();
  await expect(guestPage.getByPlaceholder("Message…")).toHaveValue("");
  await expect(chat(hostPage).getByText("Should I bring a controller?")).toBeVisible();
  await expect(chat(hostPage).locator("p", { hasText: "Gus Guest" })).toBeVisible();

  // Host replies with Enter; the guest sees it live.
  await hostPage.getByPlaceholder("Message…").fill("We have spares!");
  await hostPage.getByPlaceholder("Message…").press("Enter");
  await expect(chat(guestPage).getByText("We have spares!")).toBeVisible();

  // The chat is in both inboxes.
  await guestPage.goto("/messages");
  await expect(guestPage.getByText(party.title).first()).toBeVisible();

  // Someone who isn't going can't open it or read it.
  const strangerPage = await as(stranger);
  await strangerPage.goto(`/messages/${conv!.id}`);
  await expect(strangerPage.getByText("Should I bring a controller?")).toHaveCount(0);
  await expect(strangerPage.getByPlaceholder("Message…")).toHaveCount(0);
});

test("a chat with more than 200 messages opens at the newest one", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);
  await rsvp(guest, party.id);
  const { data: conv } = await adminClient()
    .from("conversations")
    .select("id")
    .eq("event_id", party.id)
    .single();
  const start = Date.now() - 3 * 60 * 60_000;
  const { error } = await adminClient()
    .from("messages")
    .insert(
      Array.from({ length: 205 }, (_, i) => ({
        conversation_id: conv!.id,
        sender_id: host.id,
        content: `note ${i + 1}.`,
        created_at: new Date(start + i * 1000).toISOString(),
      })),
    );
  expect(error).toBeNull();

  const page = await as(guest);
  await page.goto(`/messages/${conv!.id}`);
  const notes = chat(page).getByText(/^note \d+\.$/);
  await expect(chat(page).getByText("note 205.", { exact: true })).toBeInViewport();
  // The latest 200, oldest of them first.
  await expect(notes).toHaveCount(200);
  await expect(notes.first()).toHaveText("note 6.");
  await expect(notes.last()).toHaveText("note 205.");

  // Two in a row land below everything else, in the order they were sent.
  for (const text of ["note 206.", "note 207."]) {
    await page.getByPlaceholder("Message…").fill(text);
    await page.getByPlaceholder("Message…").press("Enter");
    await expect(notes.last()).toHaveText(text);
    await expect(notes.last()).toBeInViewport();
  }
  await page.reload();
  await expect(notes.last()).toHaveText("note 207.");
  await expect(notes.last()).toBeInViewport();
});

test("direct messages: start from a profile, reuse the same conversation", async ({ as }) => {
  const ana = await createTestUser("ana", { displayName: "Ana Sender" });
  const ben = await createTestUser("ben", { displayName: "Ben Receiver" });

  const anaPage = await as(ana);
  await anaPage.goto(`/profile/${ben.username}`);
  await anaPage.getByRole("button", { name: "Message" }).click();
  await anaPage.waitForURL(/\/messages\/[0-9a-f-]+/);
  const url = anaPage.url();
  await expect(anaPage.getByRole("heading", { name: "Ben Receiver" })).toBeVisible();
  await anaPage.getByPlaceholder("Message…").fill("Good games last night!");
  await anaPage.getByPlaceholder("Message…").press("Enter");
  await expect(chat(anaPage).getByText("Good games last night!")).toBeVisible();

  // Ben finds it in his inbox and replies.
  const benPage = await as(ben);
  await benPage.goto("/messages");
  await benPage.getByText("Ana Sender").first().click();
  await benPage.waitForURL(url);
  await expect(chat(benPage).getByText("Good games last night!")).toBeVisible();
  await benPage.getByPlaceholder("Message…").fill("Rematch Friday?");
  await benPage.getByRole("button", { name: "Send" }).click();
  await expect(chat(anaPage).getByText("Rematch Friday?")).toBeVisible();

  // Messaging again from the profile lands in the same conversation, either way round.
  await benPage.goto(`/profile/${ana.username}`);
  await benPage.getByRole("button", { name: "Message" }).click();
  await benPage.waitForURL(url);
  const { data: convs } = await adminClient()
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", ana.id);
  expect(convs).toHaveLength(1);
});

test("follow and unfollow from a profile; the person followed is told once", async ({ as }) => {
  const fan = await createTestUser("fan", { displayName: "Fran Fan" });
  const star = await createTestUser("star", { displayName: "Sky Star" });

  const page = await as(fan);
  await page.goto(`/profile/${star.username}`);
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();

  const inbox = await notificationsFor(star);
  expect(inbox).toHaveLength(1);
  expect(inbox[0]).toMatchObject({ type: "new_follow", actor_id: fan.id });
  expect(inbox[0].body).toContain("Fran Fan");

  // The bell on Sky's side shows it, and opening the inbox clears it.
  const starPage = await as(star);
  await starPage.goto("/discover");
  await expect(
    starPage.getByRole("link", { name: "Notifications, 1 unread" }).filter({ visible: true }).first(),
  ).toBeVisible();
  await starPage.goto("/notifications");
  await expect(starPage.getByText(inbox[0].body)).toBeVisible();
  await expect
    .poll(async () => {
      const { data } = await star.client.from("notifications").select("read");
      return (data ?? []).every((n) => n.read);
    })
    .toBe(true);

  await page.getByRole("button", { name: "Following" }).click();
  await expect(page.getByRole("button", { name: "Follow", exact: true })).toBeVisible();
  const { data: follows } = await adminClient()
    .from("follows")
    .select("follower_id")
    .eq("following_id", star.id);
  expect(follows).toEqual([]);
});

test("the bell counts up live when something happens", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);

  const hostPage = await as(host);
  // The bell listens over a websocket (a page can hold two bells, one hidden
  // by CSS). Wait until every bell that asked to listen has been confirmed,
  // so the RSVP below doesn't slip in before the page is listening.
  // They join one after another, so also wait for things to go quiet.
  let asked = 0;
  let confirmed = 0;
  let lastChange = Date.now();
  hostPage.on("websocket", (ws) => {
    ws.on("framesent", (frame) => {
      if (String(frame.payload).includes('"phx_join"')) {
        asked += 1;
        lastChange = Date.now();
      }
    });
    ws.on("framereceived", (frame) => {
      if (String(frame.payload).includes("Subscribed to PostgreSQL")) {
        confirmed += 1;
        lastChange = Date.now();
      }
    });
  });
  // Discover is where phones show the bell (wider screens have it everywhere).
  await hostPage.goto("/discover");
  const bell = (name: string) =>
    hostPage.getByRole("link", { name, exact: true }).filter({ visible: true }).first();
  await expect(bell("Notifications")).toBeVisible();
  await expect
    .poll(() => asked > 0 && confirmed === asked && Date.now() - lastChange > 800)
    .toBe(true);
  await rsvp(guest, party.id);
  await expect(bell("Notifications, 1 unread")).toBeVisible();
});

test("inbox previews: each chat shows its own latest message, even next to a busy one", async ({
  as,
}) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Gus Guest" });
  const quiet = await createTestParty(host, { title: `Quiet night ${host.username.slice(-8)}` });
  const busy = await createTestParty(host, { title: `Busy night ${host.username.slice(-8)}` });
  await rsvp(guest, quiet.id);
  await rsvp(guest, busy.id);
  const chatOf = async (partyId: string) => {
    const { data } = await adminClient()
      .from("conversations")
      .select("id")
      .eq("event_id", partyId)
      .single();
    return data!.id as string;
  };
  const quietChat = await chatOf(quiet.id);
  const busyChat = await chatOf(busy.id);

  // One message in the quiet chat, then a flood of newer ones in the busy chat.
  await guest.client
    .from("messages")
    .insert({ conversation_id: quietChat, sender_id: guest.id, content: "Bring snacks?" });
  const base = Date.now() + 60_000;
  const { error } = await adminClient()
    .from("messages")
    .insert(
      Array.from({ length: 120 }, (_, i) => ({
        conversation_id: busyChat,
        sender_id: host.id,
        content: `Busy message ${i + 1}`,
        created_at: new Date(base + i * 1000).toISOString(),
      })),
    );
  expect(error).toBeNull();

  const page = await as(guest);
  await page.goto("/messages");
  const card = (title: string) => page.locator("a", { hasText: title });
  // The busiest chat is first, with its newest message.
  await expect(page.locator("a[href^='/messages/']").first()).toContainText(busy.title);
  await expect(card(busy.title)).toContainText("Hana: Busy message 120");
  // The quiet chat keeps its own preview rather than going blank.
  await expect(card(quiet.title)).toContainText("Gus: Bring snacks?");
});
