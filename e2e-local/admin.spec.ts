/**
 * The founder's numbers page: invisible to everyone but admins, and the
 * demo switch on it works.
 */
import { adminClient, createTestParty, createTestUser, expect, rsvp, test } from "./support/app";

const makeAdmin = async (userId: string) => {
  const { error } = await adminClient().from("app_admins").insert({ user_id: userId });
  if (error) throw new Error(error.message);
};

test("a member can't find or open the numbers page", async ({ as, visitor }) => {
  const page = await as(await createTestUser("member"));
  await page.goto("/profile");
  await expect(page.getByRole("link", { name: /Host dashboard/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Numbers/ })).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Numbers" })).toHaveCount(0);
  await expect(page.getByText(/Week by week|Signups/)).toHaveCount(0);

  const out = await visitor();
  await out.goto("/admin");
  await expect(out).toHaveURL(/\/login/);
});

test("an admin sees this week's numbers and whose links bring people", async ({ as }) => {
  const boss = await createTestUser("boss");
  await makeAdmin(boss.id);
  const inviterName = `Inviter ${boss.username.slice(-8)}`;
  const host = await createTestUser("host", { displayName: inviterName });
  const party = await createTestParty(host);
  // Five people join through this host's link: enough to top the list
  // whatever earlier runs left behind.
  const guests = await Promise.all(["g1", "g2", "g3", "g4", "g5"].map((n) => createTestUser(n)));
  for (const g of guests) {
    await g.client.rpc("record_signup_source", { p_event: party.id, p_from: host.username });
  }
  await rsvp(guests[0], party.id);

  const page = await as(boss);
  await page.goto("/profile");
  await page.getByRole("link", { name: /Numbers/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Numbers" })).toBeVisible();

  const thisWeek = page.locator("div", { has: page.getByRole("heading", { name: /^This week/ }) }).last();
  const value = async (label: string) =>
    Number(await thisWeek.locator("div", { has: page.getByText(label, { exact: true }) }).last().locator("dd").innerText());
  expect(await value("Signups")).toBeGreaterThanOrEqual(3);
  expect(await value("Signups from an invite")).toBeGreaterThanOrEqual(1);
  expect(await value("Parties posted")).toBeGreaterThanOrEqual(1);
  expect(await value("RSVPs")).toBeGreaterThanOrEqual(1);
  await expect(page.getByRole("heading", { name: /^Week of/ })).toHaveCount(7);

  const inviters = page.locator("section", { has: page.getByRole("heading", { name: "Whose links bring people" }) });
  await expect(inviters.getByRole("listitem").filter({ hasText: inviterName })).toContainText("5 members");
});

test("an admin flips the demo switch from the page", async ({ as }, info) => {
  test.skip(info.project.name !== "mobile", "the switch is global: run once");
  const boss = await createTestUser("boss");
  await makeAdmin(boss.id);
  const page = await as(boss);
  const mode = async () =>
    (await adminClient().from("app_settings").select("value").eq("key", "demo_parties").single()).data!.value;
  try {
    await page.goto("/admin");
    const label = page.getByRole("button", { name: "Label as Example" });
    await label.click();
    await expect(label).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/They appear with an .Example. label/)).toBeVisible();
    await expect.poll(mode).toBe("label");

    await page.getByRole("button", { name: "Hide", exact: true }).click();
    await expect.poll(mode).toBe("hide");
    // Still chosen after a reload.
    await page.reload();
    await expect(page.getByRole("button", { name: "Hide", exact: true })).toHaveAttribute("aria-pressed", "true");
  } finally {
    await adminClient().from("app_settings").update({ value: "show" }).eq("key", "demo_parties");
  }
});
