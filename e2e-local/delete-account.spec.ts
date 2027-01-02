/**
 * Deleting your own account from the profile screen: the confirmation, what
 * disappears (photos included), who is told, and that you're signed out.
 */
import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  notificationsFor,
  PNG,
  rsvp,
  test,
} from "./support/app";

test("a host deletes their account: confirmation, photos, guests told, signed out", async ({ as }) => {
  const host = await createTestUser("leaver", { displayName: "Lee Leaver" });
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { title: "Lee's last night" });
  await rsvp(guest, party.id);
  for (const bucket of ["avatars", "event-images"]) {
    const up = await host.client.storage.from(bucket).upload(`${host.id}/photo.png`, PNG, { contentType: "image/png" });
    expect(up.error).toBeNull();
  }

  const page = await as(host);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByRole("button", { name: "Delete account" }).click();

  const dialog = page.getByRole("alertdialog", { name: "Delete your account?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Their guests are\s+told they're cancelled/)).toBeVisible();
  const confirm = dialog.getByRole("button", { name: "Delete account" });
  await expect(confirm).toBeDisabled();

  // Backing out changes nothing.
  await dialog.getByRole("button", { name: "Keep my account" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Delete account" }).click();

  // The wrong name keeps the button off; the right one (any case, with @) arms it.
  const field = dialog.getByLabel(/Type your username/);
  await field.fill("someone_else");
  await expect(confirm).toBeDisabled();
  await field.fill(`@${host.username.toUpperCase()}`);
  await expect(confirm).toBeEnabled();
  await confirm.click();

  await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
  await expect(page).toHaveURL(/\/goodbye$/);

  // The photos are gone.
  const admin = adminClient();
  for (const bucket of ["avatars", "event-images"]) {
    expect((await admin.storage.from(bucket).list(host.id)).data, bucket).toEqual([]);
  }

  // The guest is told.
  const notices = await notificationsFor(guest);
  expect(notices.map((n) => n.body)).toContainEqual(expect.stringMatching(/^Lee Leaver cancelled Lee's last night/));

  // Signed out, and the old login no longer works.
  await page.goto("/discover");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel(/^Email/).fill(host.email);
  await page.getByLabel(/^Password/).fill(host.password);
  await page.getByRole("button", { name: /Log in/ }).click();
  await expect(page.getByText(/Invalid login credentials/)).toBeVisible();
});

test("the guest of a deleted host sees the notice in their notifications", async ({ as }) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { title: "Catan evening" });
  await rsvp(guest, party.id);
  expect((await host.client.rpc("delete_my_account", { p_username: host.username })).error).toBeNull();

  const page = await as(guest);
  await page.goto("/notifications");
  await expect(page.getByText(/Hana Host cancelled Catan evening/)).toBeVisible();
  await page.goto(`/events/${party.id}`);
  await expect(page.getByRole("heading", { name: "This party isn't available" })).toBeVisible();
});
