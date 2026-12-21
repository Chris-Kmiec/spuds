/**
 * The founder's demo-parties switch: show, label as "Example", or hide.
 * The setting is global, so this file changes it and always puts it back;
 * no other test depends on the demo parties.
 */
import { adminClient, createTestParty, createTestUser, expect, test } from "./support/app";

const SMASH = "e0000000-0000-0000-0000-000000000001";
const SEARCH = "/discover?q=Smash%20Ultimate%20Weekly";
const setMode = async (value: "show" | "label" | "hide") => {
  const { error } = await adminClient().from("app_settings").update({ value }).eq("key", "demo_parties");
  if (error) throw new Error(error.message);
};

test.describe.configure({ mode: "serial" });
// One browser size only: two copies flipping the same switch would trip over each other.
test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "mobile", "runs once, on the phone project");
});
test.afterAll(async () => setMode("show"));

test("show, label and hide, as a real member sees them", async ({ as, visitor }) => {
  const page = await as(await createTestUser("member"));
  const card = page.getByRole("link", { name: /Smash Ultimate Weekly/ }).first();

  await setMode("show");
  await page.goto(SEARCH);
  await expect(card).toBeVisible();
  await expect(card).not.toContainText("Example");
  await page.goto(`/events/${SMASH}`);
  await expect(page.getByText("Example party.")).toHaveCount(0);

  // Signed out, it is on the public list too.
  const peek = await visitor();
  await peek.goto("/parties");
  await expect(peek.getByRole("link", { name: /Smash Ultimate Weekly/ }).first()).toBeVisible();

  await setMode("label");
  await page.goto(SEARCH);
  await expect(card).toContainText("Example");
  await page.goto(`/events/${SMASH}`);
  await expect(page.getByRole("note")).toContainText("Example party. It's here to show how Spuds works.");

  await setMode("hide");
  await page.goto(SEARCH);
  await expect(page.getByRole("heading", { name: "0 parties found" })).toBeVisible();
  await expect(card).toHaveCount(0);
  // The link still opens, and says what it is.
  await page.goto(`/events/${SMASH}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Smash Ultimate Weekly");
  await expect(page.getByRole("note")).toContainText("Example party.");
  // Signed out, the link works too, and the public list leaves it out.
  const out = await visitor();
  await out.goto("/parties");
  await expect(out.getByRole("heading", { level: 1, name: "Game nights near Detroit" })).toBeVisible();
  await expect(out.getByRole("link", { name: /Smash Ultimate Weekly/ })).toHaveCount(0);
  await out.goto(`/events/${SMASH}`);
  await expect(out.getByRole("heading", { level: 1 })).toContainText("Smash Ultimate Weekly");
  await expect(out.getByRole("note")).toContainText("Example party.");
});

test("hidden demo parties stay visible to the demo accounts, and real parties are untouched", async ({
  as,
  visitor,
}) => {
  await setMode("hide");
  // A demo account signs in through the form (it has a fixed password).
  const demo = await visitor();
  await demo.goto("/login");
  await demo.getByPlaceholder("Email").fill("petey@demo.getspuds.com");
  await demo.getByPlaceholder("Password").fill("spudspass123");
  await demo.getByRole("button", { name: /Log in/ }).click();
  await demo.waitForURL(/\/discover/);
  await demo.goto(SEARCH);
  await expect(demo.getByRole("link", { name: /Smash Ultimate Weekly/ }).first()).toBeVisible();

  // A real host's party shows for everyone, without a label.
  const host = await createTestUser("host");
  const party = await createTestParty(host);
  const page = await as(await createTestUser("member"));
  await page.goto(`/discover?q=${encodeURIComponent(party.title)}`);
  const card = page.getByRole("link", { name: new RegExp(party.title) }).first();
  await expect(card).toBeVisible();
  await expect(card).not.toContainText("Example");
});
