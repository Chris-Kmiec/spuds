import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { adminClient, createTestParty, createTestUser, expect, shown, test } from "./support/app";

async function completeOnboarding(page: import("@playwright/test").Page) {
  await expect(page.getByRole("heading", { name: "What do you play?" })).toBeVisible();
  await page.getByRole("button", { name: "Mario Kart 8 Deluxe" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Switch", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Casual", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Weeknights" }).click();
  await page.getByRole("button", { name: "Make friends" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByPlaceholder(/Neighborhood or city/).fill("Ferndale, MI");
  await page.getByRole("button", { name: "Show me parties" }).click();
}

/** Ticks the Terms box when signup shows one (it is switched off for now). */
async function agreeIfAsked(page: Page) {
  const box = page.getByRole("checkbox", { name: /agree to the/ });
  if (await box.count()) await box.check();
}

test("sign up, finish onboarding and land on Discover", async ({ visitor }) => {
  const page = await visitor();
  const username = `t_new_${randomUUID().slice(0, 8)}`;

  await page.goto("/signup");
  await page.getByPlaceholder(/Username/).fill(username);
  await page.getByPlaceholder("Email").fill(`${username}@test.getspuds.com`);
  await page.getByPlaceholder(/Password/).fill("spuds-test-pass-123");
  await agreeIfAsked(page);
  await page.getByRole("button", { name: "Create account" }).click();

  await page.waitForURL(/\/onboarding/);
  // Can't skip ahead with nothing picked.
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await completeOnboarding(page);

  await page.waitForURL(/\/discover/);
  await expect(page.getByRole("link", { name: /Discover/ }).first()).toBeVisible();

  // What onboarding saved.
  const admin = adminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, onboarded, location")
    .eq("username", username)
    .single();
  expect(profile).toMatchObject({ onboarded: true, location: "Ferndale, MI" });
  const { data: gaming } = await admin
    .from("gaming_profiles")
    .select("favorite_games, platforms, play_styles, availability, goals")
    .eq("user_id", profile!.id)
    .single();
  expect(gaming).toEqual({
    favorite_games: ["Mario Kart 8 Deluxe"],
    platforms: ["Switch"],
    play_styles: ["Casual"],
    availability: ["Weeknights"],
    goals: ["Make friends"],
  });
});

test("a shared party link survives sign-up: back on the party with the RSVP sheet open", async ({
  visitor,
}) => {
  const host = await createTestUser("host", { displayName: "Harper Host" });
  const party = await createTestParty(host);
  const page = await visitor();
  const username = `t_inv_${randomUUID().slice(0, 8)}`;

  await page.goto(`/events/${party.id}?from=${host.username}`);
  await expect(page.getByRole("heading", { name: party.title })).toBeVisible();
  await expect(page.getByText("Harper Host invited you")).toBeVisible();
  // Logged out: no street address anywhere.
  await expect(page.getByText("123 Test St")).toHaveCount(0);

  await page.getByRole("button", { name: /Join this party/ }).click();
  await page.waitForURL(/\/signup\?next=/);
  await page.getByPlaceholder(/Username/).fill(username);
  await page.getByPlaceholder("Email").fill(`${username}@test.getspuds.com`);
  await page.getByPlaceholder(/Password/).fill("spuds-test-pass-123");
  await agreeIfAsked(page);
  await page.getByRole("button", { name: "Create account" }).click();

  await page.waitForURL(/\/onboarding\?next=/);
  await completeOnboarding(page);

  await page.waitForURL(new RegExp(`/events/${party.id}\\?join=1`));
  await expect(page.getByText("Bringing anyone?")).toBeVisible();
  await page.getByRole("button", { name: "Confirm RSVP" }).click();
  await page.waitForURL(/\/share\?rsvp=1/);
  await expect(shown(page, /You're in/)).toBeVisible();

  // Who brought them, and to which party, is remembered.
  const { data: me } = await adminClient().from("profiles").select("id").eq("username", username).single();
  const { data: source } = await adminClient()
    .from("signup_sources")
    .select("invited_by, first_event_id")
    .eq("user_id", me!.id)
    .single();
  expect(source).toEqual({ invited_by: host.id, first_event_id: party.id });
});

test("logging in with a wrong password shows an error; the right one works", async ({
  visitor,
}) => {
  const user = await createTestUser("login");
  const page = await visitor();
  await page.goto("/login");
  await page.getByPlaceholder("Email").fill(user.email);
  await page.getByPlaceholder("Password").fill("definitely-wrong");
  await page.getByRole("button", { name: /Log in/ }).click();
  await expect(page.getByText(/Invalid login credentials/)).toBeVisible();
  // The email is still there; only the password needs retyping.
  await expect(page.getByPlaceholder("Email")).toHaveValue(user.email);

  await page.getByPlaceholder("Password").fill(user.password);
  await page.getByRole("button", { name: /Log in/ }).click();
  await page.waitForURL(/\/discover/);
});

test("private pages send a logged-out visitor to log in, then back", async ({ visitor }) => {
  const user = await createTestUser("gate");
  const page = await visitor();
  await page.goto("/notifications");
  await page.waitForURL(/\/login\?next=%2Fnotifications/);
  await page.getByPlaceholder("Email").fill(user.email);
  await page.getByPlaceholder("Password").fill(user.password);
  await page.getByRole("button", { name: /Log in/ }).click();
  await page.waitForURL(/\/notifications/);
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
});

test("a sign-up error keeps what was typed", async ({ visitor }) => {
  const page = await visitor();
  const email = `t_bad_${randomUUID().slice(0, 8)}@test.getspuds.com`;
  await page.goto("/signup");
  await page.getByPlaceholder(/Username/).fill("has space");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Password/).fill("spuds-test-pass-123");
  await agreeIfAsked(page);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText(/Username must be 3–24 characters/)).toBeVisible();
  await expect(page.getByPlaceholder("Email")).toHaveValue(email);
  await expect(page.getByPlaceholder(/Username/)).toHaveValue("has space");
});

test("a taken username doesn't block sign-up: the newcomer gets a free one", async ({
  visitor,
}) => {
  const existing = await createTestUser("taken");
  const page = await visitor();
  const email = `t_dupe_${randomUUID().slice(0, 8)}@test.getspuds.com`;
  await page.goto("/signup");
  await page.getByPlaceholder(/Username/).fill(existing.username);
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Password/).fill("spuds-test-pass-123");
  await agreeIfAsked(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/onboarding/);

  const admin = adminClient();
  const { data: users } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const created = users.users.find((u) => u.email === email);
  const { data: profile } = await admin
    .from("profiles")
    .select("username")
    .eq("id", created!.id)
    .single();
  expect(profile!.username).not.toBe(existing.username);
  expect(profile!.username.startsWith(existing.username.slice(0, 10))).toBe(true);
});
