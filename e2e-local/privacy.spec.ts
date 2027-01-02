/** Who gets to see whom, and what Spuds keeps about where a member is. */
import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  hoursFromNow,
  rsvp,
  test,
} from "./support/app";

test("a signed-out visitor never receives guests' names, not even in the page's code", async ({ as, visitor }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Zelda Quillfeather" });
  const party = await createTestParty(host);
  await rsvp(guest, party.id);

  const response = await (await visitor()).goto(`/events/${party.id}`);
  const html = await response!.text();
  expect(html).toContain("Hana Host"); // the host is public on purpose
  expect(html).not.toContain("Quillfeather");
  expect(html).not.toContain(guest.username);

  // A signed-in member still gets the name.
  const page = await as(await createTestUser("member"));
  await page.goto(`/events/${party.id}`);
  await expect(page.getByRole("link", { name: /Zelda/ }).first()).toBeVisible();
});

test("people on either side of a block don't meet in clans, crews, the inbox or an invite", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const alex = await createTestUser("alex", { displayName: "Alexandria Able" });
  const blake = await createTestUser("blake", { displayName: "Blakely Baker" });
  const cleo = await createTestUser("cleo", { displayName: "Cleopatra Cole" });
  const admin = adminClient();

  const slug = `clan-${host.username.slice(-8)}`;
  const { data: clan } = await host.client
    .from("communities")
    .insert({ name: `Clan ${slug}`, slug, creator_id: host.id, games: ["Catan"] })
    .select("id").single();
  for (const u of [alex, blake, cleo])
    await u.client.from("community_members").insert({ community_id: clan!.id, user_id: u.id });

  const party = await createTestParty(host);
  for (const u of [alex, blake, cleo]) await rsvp(u, party.id);
  const { data: chat } = await admin.from("conversations").select("id").eq("event_id", party.id).single();
  await cleo.client.from("messages").insert({ conversation_id: chat!.id, sender_id: cleo.id, content: "bringing chips" });
  await blake.client.from("messages").insert({ conversation_id: chat!.id, sender_id: blake.id, content: "secret from blake" });
  await admin.from("events").update({ start_time: hoursFromNow(-1), end_time: hoursFromNow(2) }).eq("id", party.id);
  const next = await createTestParty(host);
  await alex.client.from("blocks").insert({ blocker_id: alex.id, blocked_id: blake.id });

  for (const [viewer, hidden] of [[alex, "Blakely"], [blake, "Alexandria"]] as const) {
    const page = await as(viewer);
    await page.goto(`/clans/${slug}`);
    await expect(page.getByRole("link", { name: /Cleopatra/ })).toBeVisible();
    await expect(page.getByText(hidden)).toHaveCount(0);
    await page.goto(`/events/${party.id}/crew`);
    await expect(page.getByText(/Cleopatra/).first()).toBeVisible();
    await expect(page.getByText(hidden)).toHaveCount(0);
  }

  const page = await as(alex);
  await page.goto("/messages");
  await expect(page.getByText(/bringing chips/)).toBeVisible();
  await expect(page.getByText(/secret from blake|Blakely/)).toHaveCount(0);
  await page.goto(`/events/${next.id}?from=${blake.username}`);
  await expect(page.getByText(next.title).first()).toBeVisible();
  await expect(page.getByText(/invited you/)).toHaveCount(0);
  // The same link still says who shared it when nobody is blocked.
  await page.goto(`/events/${next.id}?from=${cleo.username}`);
  await expect(page.getByText("Cleopatra Cole invited you")).toBeVisible();
});

test("a block that fails is never reported as done", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);
  const page = await as(guest);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: "Report this party" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Unsafe party or location").check();
  await dialog.getByLabel("Also block them").check();

  // Let the report through, then drop the connection for the block.
  let posts = 0;
  await page.route(`**/events/${party.id}**`, (route) =>
    route.request().method() === "POST" && ++posts === 2 ? route.abort() : route.continue(),
  );
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByRole("alert")).toContainText("We couldn't block them");
  await expect(dialog.getByText(/You've also blocked them/)).toHaveCount(0);
  const blocks = async () =>
    (await adminClient().from("blocks").select("blocked_id").eq("blocker_id", guest.id)).data;
  expect(await blocks()).toEqual([]);

  await dialog.getByRole("button", { name: "Try blocking again" }).click();
  await expect(dialog.getByText(/You've also blocked them/)).toBeVisible();
  expect(await blocks()).toEqual([{ blocked_id: host.id }]);
  const { data: reports } = await adminClient().from("reports").select("id").eq("reporter_id", guest.id);
  expect(reports).toHaveLength(1);
});

test("Use my location in onboarding keeps a rough point, not where you're standing", async ({ as }) => {
  const user = await createTestUser("newbie", { onboarded: false });
  const page = await as(user);
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 42.331429, longitude: -83.045753 });
  await page.goto("/onboarding");
  // Four steps of chips (games, platforms, styles, availability), then where you are.
  for (let i = 0; i < 4; i++) {
    await page.locator("button[aria-pressed]").first().click();
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByRole("button", { name: "Location captured" })).toBeVisible();
  await page.getByRole("button", { name: "Show me parties" }).click();
  await page.waitForURL(/\/discover/);
  const { data } = await user.client.from("profile_private").select("latitude, longitude").eq("user_id", user.id).single();
  expect(data).toEqual({ latitude: 42.33, longitude: -83.05 });
});
