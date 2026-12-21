/**
 * Invite-only parties: hidden everywhere, reachable only through the host's
 * link by someone signed in, and only the host can invite.
 */
import type { Page } from "@playwright/test";
import {
  adminClient,
  createTestParty,
  createTestUser,
  dateIn,
  expect,
  shown,
  test,
  type TestUser,
} from "./support/app";

async function inviteLink(host: TestUser, partyId: string) {
  const { data } = await host.client.from("event_invites").select("code").eq("event_id", partyId).single();
  return `/events/${partyId}?from=${host.username}&invite=${data!.code}`;
}

const notAvailable = (page: Page) => page.getByRole("heading", { name: "This party isn't available" });

test("host makes an invite-only party; it is hidden, and the invite link lets a guest in", async ({
  as,
  visitor,
}) => {
  const host = await createTestUser("host", { displayName: "Hana Host" });
  const guest = await createTestUser("guest", { displayName: "Gus Guest" });
  const stranger = await createTestUser("stranger");
  const title = `Secret night ${host.username.slice(-8)}`;

  // The host picks "Invite-only" in the wizard.
  const hostPage = await as(host);
  await hostPage.goto("/create");
  await hostPage.getByLabel("Party title").fill(title);
  await hostPage.getByRole("button", { name: "Video games", exact: true }).click();
  await hostPage.getByRole("button", { name: "Continue" }).click();
  await hostPage.getByRole("button", { name: "Mario Kart 8 Deluxe", exact: true }).click();
  await hostPage.getByRole("button", { name: "Continue" }).click();
  await hostPage.getByLabel("Date").fill(dateIn(3));
  await hostPage.getByLabel("Start").fill("19:30");
  await hostPage.getByLabel("Venue name").fill("Hana's place");
  await hostPage.getByLabel(/Street address and city/).fill("5 Quiet Ct, Ferndale, MI");
  await hostPage.getByRole("button", { name: "Invite-only" }).click();
  await expect(hostPage.getByText(/Hidden from Discover and the map/)).toBeVisible();
  await hostPage.getByRole("button", { name: "Continue" }).click();
  await hostPage.getByRole("button", { name: "Continue" }).click();
  await expect(shown(hostPage, /Invite-only/)).toBeVisible();
  await hostPage.getByRole("button", { name: "Publish party" }).click();
  await hostPage.waitForURL(/\/events\/[0-9a-f-]+\/share\?new=1/);
  const id = /events\/([0-9a-f-]+)\/share/.exec(hostPage.url())![1];

  // The share screen explains it and hands over a link carrying the code.
  await expect(hostPage.getByText(/This party is invite-only. Only people who open your link/)).toBeVisible();
  await expect(hostPage.getByText(/the preview only says/)).toBeVisible();
  const invite = await hostPage.getByLabel("Your invite").inputValue();
  const link = /https?:\/\/\S+/.exec(invite)![0];
  expect(link).toMatch(new RegExp(`/events/${id}\\?from=${host.username}&invite=[a-f0-9]{32}$`));
  const path = new URL(link).pathname + new URL(link).search;

  // Hidden: not on Discover, and its plain address leads nowhere.
  const strangerPage = await as(stranger);
  await strangerPage.goto(`/discover?q=${encodeURIComponent(title)}`);
  await expect(strangerPage.getByRole("heading", { name: "0 parties found" })).toBeVisible();
  await strangerPage.goto(`/events/${id}`);
  await expect(notAvailable(strangerPage)).toBeVisible();
  await expect(strangerPage.getByText(title)).toHaveCount(0);
  // A made-up code is no better.
  await strangerPage.goto(`/events/${id}?invite=${"0".repeat(32)}`);
  await expect(notAvailable(strangerPage)).toBeVisible();

  // Signed out: the plain address shows nothing; the link asks them to sign
  // in and gives nothing away, in the page or its preview.
  const out = await visitor();
  await out.goto(`/events/${id}`);
  await expect(notAvailable(out)).toBeVisible();
  await out.goto(path);
  await expect(out.getByRole("heading", { name: "You're invited to a private party" })).toBeVisible();
  await expect(out).toHaveTitle(/Private party on Spuds/);
  expect(await out.content()).not.toContain(title);
  expect(await out.content()).not.toContain("Hana's place");

  // They log in and come straight back to the party.
  await out.getByRole("link", { name: "I already have an account" }).click();
  await out.getByPlaceholder("Email").fill(guest.email);
  await out.getByPlaceholder("Password").fill(guest.password);
  await out.getByRole("button", { name: /Log in/ }).click();
  await expect(out.getByRole("heading", { name: title })).toBeVisible();
  await expect(shown(out, "Invite-only")).toBeVisible();
  await expect(out.getByText("5 Quiet Ct")).toHaveCount(0);

  // They join. No invite of their own to pass on.
  await out.getByRole("button", { name: /Join this party/ }).click();
  await out.getByRole("button", { name: "Confirm RSVP" }).click();
  await expect(out.getByRole("heading", { name: "You're in!" })).toBeVisible();
  await expect(out.getByText(/only Hana Host can invite people/)).toBeVisible();
  await expect(out.getByLabel("Your invite")).toHaveCount(0);
  await expect(out.getByRole("button", { name: "Copy link" })).toHaveCount(0);
  await expect(out.getByRole("group", { name: "Add to your calendar" })).toBeVisible();

  await out.goto(`/events/${id}`);
  await expect(shown(out, "5 Quiet Ct, Ferndale, MI")).toBeVisible();
  await expect(out.getByRole("button", { name: /Invite friends/ })).toHaveCount(0);
  await expect(out.getByRole("button", { name: "Share" })).toHaveCount(0);
  // The share screen itself is closed to them.
  await out.goto(`/events/${id}/share`);
  await expect(out).toHaveURL(new RegExp(`/events/${id}$`));

  // The host sees who joined; the stranger still sees nothing, and the
  // party is still off Discover for the guest too.
  await hostPage.goto(`/profile/hosting/${id}`);
  await expect(hostPage.getByText("Gus Guest").first()).toBeVisible();
  await strangerPage.goto(`/events/${id}`);
  await expect(notAvailable(strangerPage)).toBeVisible();
  await out.goto(`/discover?q=${encodeURIComponent(title)}`);
  await expect(out.getByRole("heading", { name: "0 parties found" })).toBeVisible();

  const { data } = await adminClient().from("events").select("visibility").eq("id", id).single();
  expect(data!.visibility).toBe("invite");
});

test("the host can reset the link: the old one stops working, the new one works", async ({ as }) => {
  const host = await createTestUser("host");
  const early = await createTestUser("early");
  const late = await createTestUser("late");
  const party = await createTestParty(host, { visibility: "invite" });
  const oldLink = await inviteLink(host, party.id);

  const earlyPage = await as(early);
  await earlyPage.goto(oldLink);
  await expect(earlyPage.getByRole("heading", { name: party.title })).toBeVisible();

  const hostPage = await as(host);
  await hostPage.goto(`/events/${party.id}/share`);
  await hostPage.getByRole("button", { name: "Link gone too far? Get a new one" }).click();
  await hostPage.getByRole("button", { name: "Reset link" }).click();
  await expect(hostPage.getByText("New link ready above. The old one no longer works.")).toBeVisible();
  const newLink = await inviteLink(host, party.id);
  expect(newLink).not.toBe(oldLink);
  await expect(hostPage.getByLabel("Your invite")).toHaveValue(new RegExp(newLink.split("invite=")[1]));

  const latePage = await as(late);
  await latePage.goto(oldLink);
  await expect(notAvailable(latePage)).toBeVisible();
  await latePage.goto(newLink);
  await expect(latePage.getByRole("heading", { name: party.title })).toBeVisible();
  // Whoever opened the old link in time keeps their place.
  await earlyPage.goto(`/events/${party.id}`);
  await expect(earlyPage.getByRole("heading", { name: party.title })).toBeVisible();
});

test("an existing party can be switched to invite-only, and works with Request to join", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host, { join_mode: "approval" });

  const guestPage = await as(guest);
  await guestPage.goto(`/events/${party.id}`);
  await expect(guestPage.getByRole("heading", { name: party.title })).toBeVisible();

  const hostPage = await as(host);
  await hostPage.goto(`/events/${party.id}/edit`);
  await hostPage.getByRole("button", { name: "Invite-only" }).click();
  await hostPage.getByRole("button", { name: "Save changes" }).click();
  await expect(hostPage).toHaveURL(new RegExp(`/events/${party.id}$`));
  await expect(shown(hostPage, "Invite-only")).toBeVisible();

  // Gone for someone who had only looked at it.
  await guestPage.goto(`/events/${party.id}`);
  await expect(notAvailable(guestPage)).toBeVisible();

  // With the link they can ask to join; approval still applies.
  await guestPage.goto(await inviteLink(host, party.id));
  await guestPage.getByRole("button", { name: "Request to join" }).click();
  await guestPage.getByRole("button", { name: "Send request" }).click();
  await expect(shown(guestPage, /Request sent/)).toBeVisible();
});
