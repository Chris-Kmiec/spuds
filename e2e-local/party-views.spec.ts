import {
  adminClient,
  createTestParty,
  createTestUser,
  expect,
  test,
  type TestUser,
} from "./support/app";

/**
 * Host analytics: opening a party page counts one view. The tracker skips
 * automated browsers (`navigator.webdriver`), which is right for the rest of
 * this suite, so these tests pose as a person to see the count move.
 */
function viewsOf(partyId: string) {
  return async () => {
    const { count, error } = await adminClient()
      .from("party_views")
      .select("*", { count: "exact", head: true })
      .eq("event_id", partyId);
    if (error) throw new Error(error.message);
    return count;
  };
}

async function hostSees(host: TestUser, partyId: string) {
  const { data, error } = await host.client.rpc("host_party_views");
  if (error) throw new Error(error.message);
  return (data as { event_id: string; viewers: number }[]).find((r) => r.event_id === partyId)
    ?.viewers;
}

test("a guest opening a party counts as one view, however many times they look", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);

  const page = await as(guest);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
  });
  await page.goto(`/events/${party.id}`);
  await expect.poll(viewsOf(party.id)).toBe(1);

  await page.reload();
  await expect(page.getByRole("heading", { name: party.title })).toBeVisible();
  // Still one: the same person twice is one viewer.
  expect(await viewsOf(party.id)()).toBe(1);
  expect(await hostSees(host, party.id)).toBe(1);
});

test("the host's own visits and automated browsers don't count", async ({ as }) => {
  const host = await createTestUser("host");
  const guest = await createTestUser("guest");
  const party = await createTestParty(host);

  const hostPage = await as(host);
  await hostPage.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
  });
  await hostPage.goto(`/events/${party.id}`);
  await expect(hostPage.getByRole("heading", { name: party.title })).toBeVisible();

  // A guest in an automated browser (webdriver left as is).
  const robot = await as(guest);
  await robot.goto(`/events/${party.id}`);
  await expect(robot.getByRole("heading", { name: party.title })).toBeVisible();

  await robot.waitForTimeout(500);
  expect(await viewsOf(party.id)()).toBe(0);
});
