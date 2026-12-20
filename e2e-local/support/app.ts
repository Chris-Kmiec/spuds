/**
 * Playwright fixtures for the write-path suite.
 *
 * `as(user)` opens a browser window already signed in as that user, so a
 * test can act as a host and a guest side by side. People and parties come
 * from tests/support/supabase.ts and are unique per test.
 */
import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import {
  adminClient,
  anonClient,
  createTestParty,
  createTestUser,
  rsvp,
  testUrl,
  type TestUser,
} from "../../tests/support/supabase";

export { expect, adminClient, anonClient, createTestParty, createTestUser, rsvp };
export type { TestUser };

type Fixtures = {
  /** A page signed in as the given user (its own browser window). */
  as: (user: TestUser) => Promise<Page>;
  /** A logged-out page in its own window. */
  visitor: () => Promise<Page>;
};

/** The auth cookies the app itself would set after logging in. */
async function sessionCookies(user: TestUser) {
  const jar = new Map<string, string>();
  const client = createServerClient(testUrl(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies: { name: string; value: string }[]) =>
        cookies.forEach((c) => jar.set(c.name, c.value)),
    },
  });
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (error) throw new Error(`sign in as ${user.username}: ${error.message}`);
  return [...jar].filter(([, value]) => value).map(([name, value]) => ({ name, value }));
}

/**
 * The app is server-rendered, so a button is on screen a moment before
 * React has wired up its click handler. A person never notices; a script
 * clicking within milliseconds does, and the click does nothing. This makes
 * click/fill/check/press wait until the element is live (React tags every
 * node it has taken over), which keeps the suite free of timing flakes.
 */
function waitForLiveElements(page: Page) {
  const proto = Object.getPrototypeOf(page.locator("body")) as Record<string, unknown>;
  if (proto.__spudsPatched) return;
  proto.__spudsPatched = true;
  for (const method of ["click", "fill", "check", "press"]) {
    const original = proto[method] as (...args: unknown[]) => Promise<unknown>;
    proto[method] = async function (this: import("@playwright/test").Locator, ...args: unknown[]) {
      await this.evaluate(
        (el) =>
          new Promise<void>((resolve) => {
            const started = Date.now();
            (function check() {
              const live = Object.keys(el).some((k) => k.startsWith("__reactFiber$"));
              if (live || Date.now() - started > 8000) resolve();
              else setTimeout(check, 20);
            })();
          }),
      ).catch(() => undefined); // gone or ambiguous: let the real call report it
      return original.apply(this, args);
    };
  }
}

export const test = base.extend<Fixtures>({
  as: async ({ browser, baseURL }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (user) => {
      const context = await browser.newContext();
      contexts.push(context);
      await context.addCookies(
        (await sessionCookies(user)).map((c) => ({ ...c, url: baseURL! })),
      );
      const page = await context.newPage();
      waitForLiveElements(page);
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
  visitor: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async () => {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      waitForLiveElements(page);
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});

/** Phones show the bottom tab bar; from 768px up the top bar replaces it. */
export function isPhone(page: Page) {
  return (page.viewportSize()?.width ?? 0) < 768;
}

/**
 * The party page renders its key facts twice (under the title on phones,
 * in the booking box on wide screens) and hides one with CSS. This picks
 * whichever copy is actually on screen.
 */
export function shown(page: Page, text: string | RegExp) {
  return page.getByText(text).filter({ visible: true }).first();
}

/** A date input value N days from now, in the test timezone. */
export function dateIn(days: number) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Detroit" }).format(d);
}

/** ISO time relative to now, for parties that already started or ended. */
export function hoursFromNow(hours: number) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

/** Reads the newest notifications for a user, as that user. */
export async function notificationsFor(user: TestUser, partyId?: string) {
  let q = user.client
    .from("notifications")
    .select("type, body, link, actor_id, event_id")
    .order("created_at", { ascending: true });
  if (partyId) q = q.eq("event_id", partyId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** The status of someone's RSVP, read with the service role. */
export async function rsvpStatus(userId: string, partyId: string) {
  const { data } = await adminClient()
    .from("event_attendees")
    .select("status")
    .eq("event_id", partyId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.status ?? null;
}
