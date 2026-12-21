/**
 * The legal and safety pages: public, marked as drafts, free of internal
 * notes, and linked from the places people look for them.
 */
import { adminClient, createTestParty, createTestUser, expect, test } from "./support/app";

const PAGES = [
  { path: "/terms", heading: "Spuds Terms of Service", has: "Meeting in person" },
  { path: "/privacy", heading: "Spuds Privacy Policy", has: "Who sees what" },
  { path: "/safety", heading: "Staying safe on Spuds", has: "Tips for hosts" },
  { path: "/guidelines", heading: "Spuds Community Guidelines", has: "How we handle reports" },
];

test("each page is open to everyone, marked as a draft, and shows no internal notes", async ({ visitor }) => {
  const page = await visitor();
  for (const p of PAGES) {
    await page.goto(p.path);
    await expect(page.getByRole("heading", { level: 1, name: p.heading })).toBeVisible();
    await expect(page.getByRole("note")).toContainText("Draft. This page is being reviewed by a lawyer");
    await expect(page.getByText("Last updated December 21, 2026")).toBeVisible();
    await expect(page.getByRole("heading", { name: p.has })).toBeVisible();
    const text = await page.locator("main").innerText();
    expect(text, p.path).not.toMatch(/LAWYER|BUILD NOTE|CONTACT EMAIL\]|\[CONFIRM|DRAFT FOR LEGAL REVIEW/);
    expect(text, p.path).not.toContain("`");
    // Drafts stay out of search engines.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
});

test("the pages link to each other, and the safety page's anchor works", async ({ visitor }) => {
  const page = await visitor();
  await page.goto("/terms");
  await page.getByRole("main").getByRole("link", { name: "Community Guidelines" }).first().click();
  await expect(page).toHaveURL(/\/guidelines$/);
  await page.getByRole("navigation", { name: "Legal and safety" }).getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Spuds Privacy Policy" })).toBeVisible();
  await page.goto("/safety#tips-for-hosts");
  await expect(page.locator("#tips-for-hosts")).toBeInViewport();
});

test("they are linked from the landing page, a party page, the profile and the host wizard", async ({
  as,
  visitor,
}) => {
  const host = await createTestUser("host");
  const party = await createTestParty(host);

  const out = await visitor();
  await out.goto("/");
  const footer = out.getByRole("navigation", { name: "Legal and safety" });
  await expect(footer.getByRole("link")).toHaveText(["Terms", "Privacy", "Safety", "Community guidelines"]);
  await footer.getByRole("link", { name: "Terms" }).click();
  await expect(out).toHaveURL(/\/terms$/);

  await out.goto(`/events/${party.id}`);
  await out.getByRole("link", { name: "Safety tips" }).click();
  await expect(out.getByRole("heading", { level: 1, name: "Staying safe on Spuds" })).toBeVisible();

  const page = await as(host);
  await page.goto("/profile");
  await expect(page.getByRole("navigation", { name: "Legal and safety" }).getByRole("link", { name: "Safety" })).toBeVisible();
  await page.goto(`/events/${party.id}`);
  await expect(page.getByRole("link", { name: "Safety tips" })).toBeVisible();

  await page.goto("/create");
  await page.getByLabel("Party title").fill("A party");
  await page.getByRole("button", { name: "Video games", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Mario Kart 8 Deluxe", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Read our safety tips for hosts" })).toHaveAttribute(
    "href",
    "/safety#tips-for-hosts",
  );
});

// The agreement ships switched off. `NEXT_PUBLIC_SIGNUP_AGREEMENT=on` at build
// time switches it on; the test after this one runs only against such a build.
const AGREEMENT_ON = process.env.NEXT_PUBLIC_SIGNUP_AGREEMENT === "on";

test("signup doesn't ask for agreement yet (the wording isn't approved)", async ({ visitor }) => {
  test.skip(AGREEMENT_ON, "this build has the agreement switched on");
  const page = await visitor();
  await page.goto("/signup");
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Terms" })).toHaveCount(0);
  await expect(page.getByText(/agree to the/)).toHaveCount(0);
});

test("with the agreement switched on: signup needs the box ticked, and the answer is recorded", async ({
  visitor,
}) => {
  test.skip(!AGREEMENT_ON, "needs a build with NEXT_PUBLIC_SIGNUP_AGREEMENT=on");
  const page = await visitor();
  const name = `agree_${Math.random().toString(36).slice(2, 10)}`;
  await page.goto("/signup");
  await expect(page.getByText(/By continuing with Discord you confirm you're 18 or\s+older/)).toBeVisible();
  const box = page.getByRole("checkbox", { name: /I'm 18 or older and agree to the Terms and Privacy Policy/ });
  await expect(box).toBeVisible();
  await expect(page.getByRole("link", { name: "Terms" }).first()).toHaveAttribute("href", "/terms");

  await page.getByPlaceholder(/Username/).fill(name);
  await page.getByPlaceholder("Email").fill(`${name}@example.test`);
  await page.getByPlaceholder(/Password/).fill("spuds-test-pass-123");

  // Unticked: the browser stops the form. Get past the browser, and the
  // server refuses too.
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/signup/);
  await box.evaluate((el) => el.removeAttribute("required"));
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(/Please confirm you're 18 or older and agree/)).toBeVisible();
  expect((await adminClient().from("profiles").select("id").eq("username", name)).data).toEqual([]);

  // Ticked: the account is made and the agreement saved with its version.
  await page.getByPlaceholder(/Password/).fill("spuds-test-pass-123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/onboarding/);
  const { data: profile } = await adminClient().from("profiles").select("id").eq("username", name).single();
  const { data: saved } = await adminClient()
    .from("profile_private")
    .select("accepted_terms_at, accepted_terms_version")
    .eq("user_id", profile!.id)
    .single();
  expect(saved!.accepted_terms_version).toBe("2026-12-21");
  expect(Date.now() - new Date(saved!.accepted_terms_at).getTime()).toBeLessThan(120_000);
});
