import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  rsvp,
  rsvpStatus,
  shown,
  test,
} from "./support/app";

test("blocking someone cuts every tie, both ways", async ({ as }) => {
  const alex = await createTestUser("alex", { displayName: "Alex Able" });
  const blake = await createTestUser("blake", { displayName: "Blake Baker" });
  const alexParty = await createTestParty(alex, { title: `Alex party ${alex.username.slice(-6)}` });
  const blakeParty = await createTestParty(blake, { title: `Blake party ${blake.username.slice(-6)}` });
  // Before the block: Blake is going to Alex's party and they follow each other.
  await rsvp(blake, alexParty.id);
  await blake.client.from("follows").insert({ follower_id: blake.id, following_id: alex.id });
  await alex.client.from("follows").insert({ follower_id: alex.id, following_id: blake.id });

  // Alex blocks Blake from Blake's profile.
  const alexPage = await as(alex);
  await alexPage.goto(`/profile/${blake.username}`);
  await alexPage.getByRole("button", { name: "More" }).click();
  await alexPage.getByRole("button", { name: "Block" }).click();
  await expect(alexPage.getByRole("heading", { name: "Block Blake Baker?" })).toBeVisible();
  await alexPage.getByRole("alertdialog").getByRole("button", { name: "Block" }).click();
  await expect(alexPage.getByText("You blocked Blake Baker.")).toBeVisible();
  await expect(alexPage.getByRole("button", { name: "Follow" })).toHaveCount(0);
  await expect(alexPage.getByRole("button", { name: "Message" })).toHaveCount(0);

  const admin = adminClient();
  const { data: blocks } = await admin
    .from("blocks")
    .select("blocker_id, blocked_id")
    .eq("blocker_id", alex.id);
  expect(blocks).toEqual([{ blocker_id: alex.id, blocked_id: blake.id }]);
  // Follows are dropped both ways, and Blake is off Alex's guest list.
  const { data: follows } = await admin
    .from("follows")
    .select("follower_id")
    .in("follower_id", [alex.id, blake.id])
    .in("following_id", [alex.id, blake.id]);
  expect(follows).toEqual([]);
  expect(await rsvpStatus(blake.id, alexParty.id)).toBe("cancelled");

  // Blake's side: can't join Alex's party, in the app or around it.
  const blakePage = await as(blake);
  await blakePage.goto(`/events/${alexParty.id}`);
  await expect(shown(blakePage, "You can't join this party.")).toBeVisible();
  await expect(blakePage.getByRole("button", { name: /Join this party/ })).toHaveCount(0);
  const { error: rsvpError } = await blake.client
    .from("event_attendees")
    .update({ status: "going" })
    .eq("event_id", alexParty.id)
    .eq("user_id", blake.id);
  expect(rsvpError).not.toBeNull();
  // ...and Alex can't join Blake's.
  expect((await rsvp(alex, blakeParty.id)).error).not.toBeNull();

  // Neither can follow or message the other.
  await blakePage.goto(`/profile/${alex.username}`);
  await expect(blakePage.getByText("You can't follow or message this person.")).toBeVisible();
  for (const [from, to] of [
    [blake, alex],
    [alex, blake],
  ]) {
    const { error } = await from.client
      .from("follows")
      .insert({ follower_id: from.id, following_id: to.id });
    expect(error, `${from.username} following ${to.username}`).not.toBeNull();
  }

  // Each other's parties disappear from Discover.
  await blakePage.goto(`/discover?q=${encodeURIComponent(alexParty.title)}`);
  await expect(blakePage.getByText(alexParty.title)).toHaveCount(0);
  await blakePage.goto(`/discover?q=${encodeURIComponent(blakeParty.title)}`);
  await expect(blakePage.getByText(blakeParty.title).first()).toBeVisible();
  await alexPage.goto(`/discover?q=${encodeURIComponent(blakeParty.title)}`);
  await expect(alexPage.getByText(blakeParty.title)).toHaveCount(0);

  // Blake is never told, and can't see that a block exists.
  const { data: visible } = await blake.client.from("blocks").select("blocker_id");
  expect(visible).toEqual([]);
  const { data: inbox } = await blake.client.from("notifications").select("type, body");
  expect((inbox ?? []).filter((n) => /block/i.test(n.body) || n.type.includes("block"))).toEqual([]);

  // Unblocking brings the buttons back.
  await alexPage.goto(`/profile/${blake.username}`);
  await alexPage.getByRole("button", { name: "More" }).click();
  await alexPage.getByRole("button", { name: "Unblock" }).click();
  await expect(alexPage.getByRole("button", { name: "Follow" })).toBeVisible();
  await expect(alexPage.getByRole("button", { name: "Message" })).toBeVisible();
});

test("a blocked person can't message: existing DMs stop, new ones can't start", async ({ as }) => {
  const alex = await createTestUser("alex");
  const blake = await createTestUser("blake", { displayName: "Blake Baker" });

  // A DM that exists before the block.
  const alexPage = await as(alex);
  await alexPage.goto(`/profile/${blake.username}`);
  await alexPage.getByRole("button", { name: "Message" }).click();
  await alexPage.waitForURL(/\/messages\/[0-9a-f-]+/);
  const conversationId = alexPage.url().split("/").pop()!;
  await alexPage.getByPlaceholder("Message…").fill("hello before");
  await alexPage.getByRole("button", { name: "Send" }).click();
  await expect(alexPage.locator(".chat-pane").getByText("hello before")).toBeVisible();

  await alex.client.from("blocks").insert({ blocker_id: alex.id, blocked_id: blake.id });

  // Blake tries to reply in the old conversation.
  const blakePage = await as(blake);
  await blakePage.goto(`/messages/${conversationId}`);
  await blakePage.getByPlaceholder("Message…").fill("can you see this?");
  await blakePage.getByRole("button", { name: "Send" }).click();
  await expect(blakePage.getByText("You can't message this person.")).toBeVisible();
  // The draft is handed back, not lost.
  await expect(blakePage.getByPlaceholder("Message…")).toHaveValue("can you see this?");
  const { data: sent } = await adminClient()
    .from("messages")
    .select("content")
    .eq("conversation_id", conversationId);
  expect(sent).toEqual([{ content: "hello before" }]);
});

test("report a party: saved for review, with the option to block the host", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);

  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: "Report this party" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Report this party" })).toBeVisible();
  // A reason is required.
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Pick a reason.");
  await dialog.getByLabel("Unsafe party or location").check();
  await dialog.getByLabel(/Anything else/).fill("Address looks like an empty lot.");
  await dialog.getByLabel("Also block them").check();
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByRole("heading", { name: "Thanks for telling us" })).toBeVisible();
  await expect(dialog.getByText(/You've also blocked them/)).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const admin = adminClient();
  const { data: reports } = await admin
    .from("reports")
    .select("reporter_id, reported_user_id, event_id, reason, details, status")
    .eq("event_id", party.id);
  expect(reports).toEqual([
    {
      reporter_id: guest.id,
      reported_user_id: host.id,
      event_id: party.id,
      reason: "unsafe",
      details: "Address looks like an empty lot.",
      status: "open",
    },
  ]);
  const { data: blocks } = await admin.from("blocks").select("blocked_id").eq("blocker_id", guest.id);
  expect(blocks).toEqual([{ blocked_id: host.id }]);

  // Reports are write-only: not the reporter, not the host, nobody reads them back.
  for (const who of [guest, host]) {
    const { data } = await who.client.from("reports").select("id");
    expect(data ?? []).toEqual([]);
  }
  // The host isn't told.
  const { data: inbox } = await host.client.from("notifications").select("type");
  expect(inbox).toEqual([]);
});

test("report a person from their profile", async ({ as }) => {
  const reporter = await createTestUser("reporter");
  const target = await createTestUser("target", { displayName: "Terry Target" });

  const page = await as(reporter);
  await page.goto(`/profile/${target.username}`);
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Report" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Report Terry Target" })).toBeVisible();
  await dialog.getByLabel("Harassment or threats").check();
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByRole("heading", { name: "Thanks for telling us" })).toBeVisible();

  const { data: reports } = await adminClient()
    .from("reports")
    .select("reporter_id, reported_user_id, event_id, reason")
    .eq("reported_user_id", target.id);
  expect(reports).toEqual([
    { reporter_id: reporter.id, reported_user_id: target.id, event_id: null, reason: "harassment" },
  ]);
  // Not blocked unless asked.
  const { data: blocks } = await adminClient().from("blocks").select("blocked_id").eq("blocker_id", reporter.id);
  expect(blocks).toEqual([]);
});

test("a logged-out visitor who taps Report is asked to log in first", async ({ visitor }) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host);
  const page = await visitor();
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: "Report this party" }).click();
  await page.waitForURL(/\/login\?next=/);
});
